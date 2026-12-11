import { EntitySwingSource, system, world } from "@minecraft/server";
import { DATA } from "./data.js";
import { getConfig, indicatorMode } from "./config.js";
import { cooldownTicks, heldWeapon } from "./weapons.js";

// Java attack cooldown. Every left-click swing (hit or miss) and every hotbar change starts
// the cooldown again. The charge of a hit is (ticks since then + 0.5) / cooldown, at most 1.
// Weapons without a cooldown (the mace) always hit with full charge.
//
// The swing event of a click can arrive one tick before the hit itself. A swing that is
// at most one tick old therefore does not count for the hit that follows it.
//
// Attribute swapping (Java 1.21, switchable with /jp:attributeswap): a hit in the same
// tick as a hotbar change (or one tick later) still uses the weapon held before the change,
// with its charge and its damage. Switched off, the hit uses the new item and the change
// has already started the cooldown again.

const SWAP_WINDOW = 1; // ticks
const states = new Map(); // player id -> state

function stateOf(player) {
  let state = states.get(player.id);
  if (!state) {
    state = {
      reset: -Infinity, previous: -Infinity, cause: "none", attackTick: -Infinity, charge: 1, weapon: undefined,
      seen: undefined, seenTick: -Infinity, beforeSeen: undefined, shown: -1, sentAt: 0,
    };
    states.set(player.id, state);
  }
  return state;
}

function restart(state, now, cause) {
  state.previous = state.reset;
  state.reset = now;
  state.cause = cause;
}

function chargeSince(start, now, weapon) {
  if (weapon.noCooldown) return 1;
  return Math.max(0, Math.min(1, (now - start + 0.5) / cooldownTicks(weapon)));
}

/** Remembers which weapon the player held in this tick (to notice a swap before its event). */
function noteHeld(state, weapon, now) {
  if (state.seen && state.seen.key === weapon.key) return;
  state.beforeSeen = state.seen;
  state.seen = weapon;
  state.seenTick = now;
}

/** The weapon held just before a hotbar change in the last tick, if there was one. */
function swappedFrom(state, held, now) {
  if (state.seen && state.seen.key !== held.key) return state.seen; // changed after the last check
  if (state.beforeSeen && now - state.seenTick <= SWAP_WINDOW) return state.beforeSeen;
  return undefined;
}

/**
 * Charge (0..1) and weapon of the hit the player lands in this tick, and restart of the cooldown.
 * Several calls for the same hit (damage and sweep) get the same result.
 */
export function hitInfo(player) {
  const now = system.currentTick;
  const state = stateOf(player);
  if (state.attackTick === now) return { charge: state.charge, weapon: state.weapon };

  const held = heldWeapon(player);
  const swap = getConfig().attributeSwap ? swappedFrom(state, held, now) : undefined;
  const weapon = swap ?? held;
  const recent = now - state.reset <= SWAP_WINDOW;
  const skipReset = recent && (state.cause === "swing" || (swap && state.cause === "switch"));
  const start = skipReset ? state.previous : state.reset;

  state.charge = getConfig().cooldown ? chargeSince(start, now, weapon) : 1;
  state.weapon = weapon;
  state.attackTick = now;
  restart(state, now, "hit");
  noteHeld(state, held, now);
  return { charge: state.charge, weapon };
}

/** Charge the player has right now (for the indicator). */
export function currentCharge(player, weapon) {
  return chargeSince(stateOf(player).reset, system.currentTick, weapon);
}

function showIndicator(player, state, charge) {
  const mode = indicatorMode(player);
  if (mode === "off") return;
  const { prefix, frames } = DATA.indicator;
  const now = system.currentTick;
  if (charge >= 1) {
    if (state.shown >= 0 && mode === "actionbar") player.onScreenDisplay.setActionBar("§r");
    state.shown = -1; // the crosshair title simply runs out
    return;
  }
  const frame = Math.min(frames - 1, Math.floor(charge * frames));
  if (frame === state.shown && now - state.sentAt < 2) return;
  state.shown = frame;
  state.sentAt = now;
  if (mode === "crosshair") {
    player.onScreenDisplay.setTitle(`${prefix}§${frame}`, { fadeInDuration: 0, stayDuration: 4, fadeOutDuration: 0 });
  } else {
    const filled = Math.round(charge * 10);
    player.onScreenDisplay.setActionBar(`§7⚔ §f${"▮".repeat(filled)}§8${"▮".repeat(10 - filled)}`);
  }
}

export function setupCooldown() {
  world.afterEvents.playerSwingStart.subscribe(({ player, swingSource }) => {
    if (swingSource !== EntitySwingSource.Attack || !player?.isValid) return;
    const state = stateOf(player);
    if (system.currentTick - state.attackTick <= 1) return; // the swing of a hit that was already counted
    restart(state, system.currentTick, "swing");
  });

  // Java: changing the held item starts the cooldown again.
  world.afterEvents.playerHotbarSelectedSlotChange.subscribe(({ player }) => {
    if (!player?.isValid) return;
    const state = stateOf(player);
    if (state.attackTick === system.currentTick) return; // the hit of this tick already restarted it
    restart(state, system.currentTick, "switch");
  });

  world.afterEvents.playerLeave.subscribe(({ playerId }) => states.delete(playerId));

  // Every tick: remember the held weapon (for attribute swapping) and show the attack indicator.
  system.runInterval(() => {
    const now = system.currentTick;
    const showing = getConfig().cooldown;
    for (const player of world.getAllPlayers()) {
      if (!player) continue;
      try {
        const state = stateOf(player);
        const weapon = heldWeapon(player);
        noteHeld(state, weapon, now);
        if (!showing || (state.shown < 0 && now - state.reset > 100)) continue;
        showIndicator(player, state, currentCharge(player, weapon));
      } catch {
        // Player is dead or still loading; the next tick catches up.
      }
    }
  }, 1);
}

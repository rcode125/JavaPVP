import { EntitySwingSource, system, world } from "@minecraft/server";
import { DATA } from "./data.js";
import { getConfig, indicatorMode } from "./config.js";
import { cooldownTicks, heldWeapon } from "./weapons.js";

// Java attack cooldown. Every left-click swing (hit or miss) and every hotbar change starts
// the cooldown again. The charge of a hit is (ticks since then + 0.5) / cooldown, at most 1.
//
// The swing event of a click can arrive one tick before the hit itself. A swing that is
// at most one tick old therefore does not count for the hit that follows it.

const states = new Map(); // player id -> state

function stateOf(player) {
  let state = states.get(player.id);
  if (!state) {
    state = { reset: -Infinity, previous: -Infinity, bySwing: false, attackTick: -Infinity, charge: 1, shown: -1, sentAt: 0 };
    states.set(player.id, state);
  }
  return state;
}

function restart(state, now, bySwing) {
  state.previous = state.reset;
  state.reset = now;
  state.bySwing = bySwing;
}

function chargeSince(start, now, weapon) {
  return Math.max(0, Math.min(1, (now - start + 0.5) / cooldownTicks(weapon)));
}

/**
 * Charge (0..1) of the hit the player lands in this tick, and restart of the cooldown.
 * Several calls for the same hit (damage and sweep) get the same value.
 */
export function chargeForHit(player, weapon) {
  const now = system.currentTick;
  const state = stateOf(player);
  if (state.attackTick === now) return state.charge;
  const start = state.bySwing && now - state.reset <= 1 ? state.previous : state.reset;
  state.charge = chargeSince(start, now, weapon);
  state.attackTick = now;
  restart(state, now, false);
  return state.charge;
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
    restart(state, system.currentTick, true);
  });

  // Java: changing the held item starts the cooldown again.
  world.afterEvents.playerHotbarSelectedSlotChange.subscribe(({ player }) => {
    if (player?.isValid) restart(stateOf(player), system.currentTick, false);
  });

  world.afterEvents.playerLeave.subscribe(({ playerId }) => states.delete(playerId));

  // Attack indicator under the crosshair (or in the action bar).
  system.runInterval(() => {
    if (!getConfig().cooldown) return;
    for (const player of world.getAllPlayers()) {
      if (!player) continue;
      const state = states.get(player.id);
      if (!state || (state.shown < 0 && system.currentTick - state.reset > 100)) continue;
      try {
        showIndicator(player, state, currentCharge(player, heldWeapon(player)));
      } catch {
        // Player is dead or still loading; the next tick catches up.
      }
    }
  }, 1);
}

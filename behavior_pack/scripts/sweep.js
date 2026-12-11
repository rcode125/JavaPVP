import { EntityDamageCause, world } from "@minecraft/server";
import { DATA } from "./data.js";
import { getConfig } from "./config.js";
import { chargeForHit } from "./cooldown.js";
import { markSweepHit } from "./damage.js";
import { heldWeapon } from "./weapons.js";

// Java sweeping attack: a fully charged sword hit while standing on the ground and not
// sprinting also hits every other living entity next to the target (1 block around it,
// at most 3 blocks from the attacker) for 1 damage and pushes it away.

const IGNORED_TYPES = new Set([
  "minecraft:item", "minecraft:xp_orb", "minecraft:arrow", "minecraft:armor_stand", "minecraft:painting",
  "minecraft:leash_knot", "minecraft:npc", "minecraft:ender_crystal", "minecraft:lightning_bolt",
]);
const BOX_HORIZONTAL = 1.6; // target hitbox grown by 1 block (+ half widths)
const BOX_BELOW = 1.5;
const BOX_ABOVE = 1.75;
const ATTACKER_REACH = 3;
const KNOCKBACK = 0.4;

function isSweepTarget(player, target, entity) {
  if (!entity?.isValid || entity.id === player.id || entity.id === target.id) return false;
  if (IGNORED_TYPES.has(entity.typeId) || !entity.getComponent("minecraft:health")) return false;
  if (entity.typeId === "minecraft:player") {
    if (!world.gameRules.pvp) return false;
    const mode = entity.getGameMode?.();
    if (mode === "Creative" || mode === "Spectator") return false;
  }
  if (entity.getComponent("minecraft:tameable")?.tamedToPlayerId === player.id) return false;
  const dx = entity.location.x - target.location.x;
  const dy = entity.location.y - target.location.y;
  const dz = entity.location.z - target.location.z;
  if (Math.abs(dx) > BOX_HORIZONTAL || Math.abs(dz) > BOX_HORIZONTAL || dy < -BOX_BELOW || dy > BOX_ABOVE) return false;
  const a = player.location;
  const b = entity.location;
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 < ATTACKER_REACH ** 2;
}

/** True if this hit is a sweep (the same rules as Java). */
export function canSweep(player, weapon, charge) {
  return weapon.sweep && charge > 0.9 && player.isOnGround && !player.isSprinting;
}

function sweep(player, target) {
  const view = player.getViewDirection();
  const length = Math.hypot(view.x, view.z) || 1;
  const push = { x: (view.x / length) * KNOCKBACK, z: (view.z / length) * KNOCKBACK };
  const damage = getConfig().sweepDamage;

  for (const entity of player.dimension.getEntities({ location: target.location, maxDistance: 4 })) {
    if (!isSweepTarget(player, target, entity)) continue;
    try {
      entity.applyKnockback(push, 0.3);
    } catch {
      // Some entities cannot be pushed.
    }
    if (damage > 0) {
      markSweepHit(entity);
      entity.applyDamage(damage, { cause: EntityDamageCause.entityAttack, damagingEntity: player });
    }
  }

  const at = {
    x: player.location.x + push.x * 2.5,
    y: player.location.y + 1.0,
    z: player.location.z + push.z * 2.5,
  };
  try {
    player.dimension.spawnParticle(DATA.sweepParticle, at);
    player.dimension.playSound("game.player.attack.strong", at, { pitch: 1.3, volume: 0.8 });
  } catch {
    // Unloaded chunk: no effect, the hit still counts.
  }
}

export function setupSweep() {
  world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: player, hitEntity: target }) => {
    if (player?.typeId !== "minecraft:player" || !player.isValid || !target?.isValid) return;
    const config = getConfig();
    if (!config.sweep) return;
    const weapon = heldWeapon(player);
    if (!weapon.sweep) return;
    const charge = config.cooldown ? chargeForHit(player, weapon) : 1;
    if (!canSweep(player, weapon, charge)) return;
    try {
      sweep(player, target);
    } catch (error) {
      console.warn(`[JavaPVP] Schwungangriff fehlgeschlagen: ${error}`);
    }
  });
}

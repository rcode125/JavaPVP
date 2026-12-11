import { EntityDamageCause, system, world } from "@minecraft/server";
import { getConfig } from "./config.js";
import { hitInfo } from "./cooldown.js";
import { heldWeapon, javaDamageOffset } from "./weapons.js";

// Changes the damage of every melee hit by a player:
//   ((Bedrock damage without crit) + (Java - Bedrock weapon damage)) * (0.2 + 0.8 * charge²)
// and a crit (x1.5) only counts if the charge is above 0.9, as in Java. With attribute swapping
// the Java damage and the charge come from the weapon held before the hotbar change.

const CRIT = 1.5;
const sweepHits = new Map(); // entity id -> tick: damage that sweep.js applies itself

/** Marks the next damage of this entity as sweep damage, so it is not changed again. */
export function markSweepHit(entity) {
  sweepHits.set(entity.id, system.currentTick);
}

/** Bedrock gives a crit for every hit while falling; Java also needs a charged attack. */
function isFallingCrit(player) {
  try {
    return !player.isOnGround && !player.isInWater && !player.isClimbing && !player.isGliding
      && player.getVelocity().y < 0;
  } catch {
    return false;
  }
}

export function damageMultiplier(charge) {
  return 0.2 + 0.8 * charge * charge;
}

export function setupDamage() {
  world.beforeEvents.entityHurt.subscribe((event) => {
    const source = event.damageSource;
    const player = source?.damagingEntity;
    if (player?.typeId !== "minecraft:player" || source.damagingProjectile) return;
    if (source.cause !== EntityDamageCause.entityAttack) return;

    const marked = sweepHits.get(event.hurtEntity?.id);
    if (marked !== undefined) {
      sweepHits.delete(event.hurtEntity.id);
      if (system.currentTick - marked <= 1) return;
    }

    const config = getConfig();
    if (!config.cooldown && !config.javaDamage) return;
    const { charge, weapon } = hitInfo(player);
    const crit = isFallingCrit(player);

    let damage = crit ? event.damage / CRIT : event.damage;
    if (config.javaDamage) damage += javaDamageOffset(weapon, heldWeapon(player));
    damage *= config.cooldown ? damageMultiplier(charge) : 1;
    if (crit && (!config.javaCrits || charge > 0.9)) damage *= CRIT;
    event.damage = Math.max(0, damage);
  });

  system.runInterval(() => {
    for (const [id, tick] of sweepHits) if (system.currentTick - tick > 20) sweepHits.delete(id);
  }, 200);
}

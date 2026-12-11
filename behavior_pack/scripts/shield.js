import { EntityDamageCause, EquipmentSlot, system, world } from "@minecraft/server";
import { getConfig } from "./config.js";
import { damageMultiplier } from "./damage.js";
import { hitInfo } from "./cooldown.js";
import { heldWeapon } from "./weapons.js";

// How the shield is raised (/jp:shield):
//   sneak      - Bedrock as usual: sneaking raises the shield.
//   rightclick - Java: right-click raises it; sneaking no longer blocks.
//   both       - both ways work.
//
// Measured on a Bedrock Dedicated Server 1.26.30: a hit blocked by sneaking never reaches
// entityHurt (only entityHitEntity), and applyDamage with cause "entityAttack" is blocked
// as well; only cause "override" gets through. In "rightclick" mode a hit that the vanilla
// sneak block swallowed is therefore applied again with "override", with the armour reduction
// worked out here (override ignores armour).
//
// A held right-click cannot be seen by scripts, only the click itself (itemUse). A click
// raises the shield for RAISE_TICKS; every further click (or repeat while held) extends it.

const SHIELD = "minecraft:shield";
const RAISE_TICKS = 20;
const DISABLE_TICKS = 100; // an axe disables the shield for 5 s, as in Java
const INVULNERABLE_TICKS = 10;
export const SHIELD_MODES = ["sneak", "rightclick", "both"];

const raisedUntil = new Map(); // player id -> tick
const disabledUntil = new Map(); // player id -> tick
const hurtAt = new Map(); // entity id -> last tick it took damage

const ARMOR = {
  leather: [1, 3, 2, 1], chainmail: [2, 5, 4, 1], iron: [2, 6, 5, 2], golden: [2, 5, 3, 1],
  copper: [2, 4, 3, 1], diamond: [3, 8, 6, 3], netherite: [3, 8, 6, 3],
};
const ARMOR_SLOTS = [
  [EquipmentSlot.Head, "helmet", 0], [EquipmentSlot.Chest, "chestplate", 1],
  [EquipmentSlot.Legs, "leggings", 2], [EquipmentSlot.Feet, "boots", 3],
];
const TOUGHNESS = { diamond: 2, netherite: 3 };

function holdsShield(player) {
  const equippable = player.getComponent("minecraft:equippable");
  return equippable?.getEquipment(EquipmentSlot.Mainhand)?.typeId === SHIELD
    || equippable?.getEquipment(EquipmentSlot.Offhand)?.typeId === SHIELD;
}

/** True if `from` is in front of the player (a shield only blocks from the front). */
function isInFront(player, from) {
  const view = player.getViewDirection();
  const dx = from.x - player.location.x;
  const dz = from.z - player.location.z;
  return view.x * dx + view.z * dz > 0;
}

function isDisabled(player) {
  return system.currentTick < (disabledUntil.get(player.id) ?? 0);
}

function isRaisedByClick(player) {
  return system.currentTick <= (raisedUntil.get(player.id) ?? -1) && !isDisabled(player);
}

/** Armour points and toughness the player wears (vanilla values). */
function armorOf(player) {
  const equippable = player.getComponent("minecraft:equippable");
  let points = 0;
  let toughness = 0;
  for (const [slot, piece, index] of ARMOR_SLOTS) {
    const typeId = equippable?.getEquipment(slot)?.typeId ?? "";
    if (typeId === "minecraft:turtle_helmet") points += 2;
    const match = /^minecraft:([a-z]+)_([a-z]+)$/.exec(typeId);
    if (!match || match[2] !== piece || !ARMOR[match[1]]) continue;
    points += ARMOR[match[1]][index];
    toughness += TOUGHNESS[match[1]] ?? 0;
  }
  return { points, toughness };
}

function afterArmor(damage, { points, toughness }) {
  const reduction = Math.min(20, Math.max(points / 5, points - damage / (2 + toughness / 4)));
  return damage * (1 - reduction / 25);
}

/** Damage a melee hit of the attacker would have done (weapon, charge, strength, crit). */
function meleeDamage(attacker) {
  const config = getConfig();
  const { charge, weapon } = hitInfo(attacker);
  const held = heldWeapon(attacker);
  let damage = config.javaDamage ? (weapon.java ?? held.bedrock ?? 1) : (held.bedrock ?? weapon.java ?? 1);
  const strength = attacker.getEffect?.("strength");
  if (strength) damage += 3 * (strength.amplifier + 1);
  const weakness = attacker.getEffect?.("weakness");
  if (weakness) damage -= 4;
  damage = Math.max(0, damage) * (config.cooldown ? damageMultiplier(charge) : 1);
  const falling = !attacker.isOnGround && attacker.getVelocity().y < 0;
  if (falling && (!config.javaCrits || charge > 0.9)) damage *= 1.5;
  return damage;
}

function blockFeedback(player, attacker) {
  player.dimension.playSound("item.shield.block", player.location);
  if (!attacker?.isValid) return;
  const dx = attacker.location.x - player.location.x;
  const dz = attacker.location.z - player.location.z;
  const length = Math.hypot(dx, dz) || 1;
  try {
    attacker.applyKnockback({ x: (dx / length) * 0.5, z: (dz / length) * 0.5 }, 0.1);
  } catch {
    // Some entities cannot be pushed.
  }
  if (attacker.typeId === "minecraft:player" && heldWeapon(attacker).key?.endsWith("_axe")) {
    disabledUntil.set(player.id, system.currentTick + DISABLE_TICKS);
    raisedUntil.delete(player.id);
    player.onScreenDisplay.setActionBar("§cDein Schild ist 5 s lang ausgeschaltet!");
    player.dimension.playSound("random.break", player.location);
  }
}

export function setupShield() {
  // Right-click with a shield raises it (rightclick / both).
  world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
    if (itemStack?.typeId !== SHIELD || source?.typeId !== "minecraft:player") return;
    if (getConfig().shieldMode === "sneak" || isDisabled(source)) return;
    raisedUntil.set(source.id, system.currentTick + RAISE_TICKS);
  });

  // A raised shield (right-click) blocks melee hits and projectiles from the front.
  world.beforeEvents.entityHurt.subscribe((event) => {
    const player = event.hurtEntity;
    if (player?.typeId !== "minecraft:player") return;
    const source = event.damageSource;
    const from = source?.damagingProjectile ?? source?.damagingEntity;
    const blockable = source?.cause === EntityDamageCause.entityAttack || source?.cause === EntityDamageCause.projectile;
    if (blockable && from?.isValid && getConfig().shieldMode !== "sneak" && isRaisedByClick(player)
      && holdsShield(player) && isInFront(player, from.location)) {
      event.cancel = true;
      const attacker = source.damagingEntity;
      system.run(() => {
        if (player.isValid) blockFeedback(player, attacker);
      });
      return;
    }
    hurtAt.set(player.id, system.currentTick);
  });

  // rightclick mode: undo the vanilla sneak block.
  world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: attacker, hitEntity: player }) => {
    if (player?.typeId !== "minecraft:player" || !player.isValid || !attacker?.isValid) return;
    if (getConfig().shieldMode !== "rightclick") return;
    const now = system.currentTick;
    if (now - (hurtAt.get(player.id) ?? -Infinity) < INVULNERABLE_TICKS) return; // hurt now or still invulnerable
    if (!player.isSneaking || !holdsShield(player) || isRaisedByClick(player)) return;
    if (!isInFront(player, attacker.location)) return;
    if (attacker.typeId !== "minecraft:player") return; // mob damage is not known to scripts
    const mode = player.getGameMode?.();
    if (mode === "Creative" || mode === "Spectator" || !world.gameRules.pvp) return;

    const damage = afterArmor(meleeDamage(attacker), armorOf(player));
    if (damage <= 0) return;
    hurtAt.set(player.id, now);
    player.applyDamage(damage, { cause: EntityDamageCause.override, damagingEntity: attacker });
    const dx = player.location.x - attacker.location.x;
    const dz = player.location.z - attacker.location.z;
    const length = Math.hypot(dx, dz) || 1;
    try {
      player.applyKnockback({ x: (dx / length) * 0.4, z: (dz / length) * 0.4 }, 0.36);
    } catch {
      // Knockback is only a bonus.
    }
  });

  world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    raisedUntil.delete(playerId);
    disabledUntil.delete(playerId);
    hurtAt.delete(playerId);
  });
}

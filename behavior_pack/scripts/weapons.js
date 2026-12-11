import { EquipmentSlot } from "@minecraft/server";
import { DATA } from "./data.js";
import { getConfig } from "./config.js";

// Item type id -> weapon key, e.g. "minecraft:diamond_sword" -> "diamond_sword".
const BY_ITEM = new Map(Object.entries(DATA.weapons).map(([key, weapon]) => [weapon.item, key]));

const FIST = { key: undefined, name: "Faust", speed: DATA.fistSpeed, java: 1, bedrock: 1, sweep: false, noCooldown: false };

/** Weapon data for an item type id; empty hand and unknown items count as a fist (as in Java). */
export function weaponFor(typeId) {
  const key = BY_ITEM.get(typeId);
  if (!key) return FIST;
  const weapon = DATA.weapons[key];
  return { key, ...weapon, speed: getConfig().speeds[key] ?? weapon.speed };
}

export function heldItem(player) {
  try {
    return player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
  } catch {
    return undefined;
  }
}

export function heldWeapon(player) {
  return weaponFor(heldItem(player)?.typeId);
}

/** Ticks until the weapon is fully recharged (Java: 20 / attack speed). */
export function cooldownTicks(weapon) {
  return 20 / weapon.speed;
}

/**
 * Extra damage per hit to reach the Java value of `weapon`; Bedrock computed the damage of
 * `held` (a different item after an attribute swap). 0 if a value is unknown.
 */
export function javaDamageOffset(weapon, held = weapon) {
  if (typeof weapon.java !== "number" || typeof held.bedrock !== "number") return 0;
  return weapon.java - held.bedrock;
}

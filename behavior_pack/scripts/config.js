import { world } from "@minecraft/server";
import { DATA } from "./data.js";

const CONFIG_KEY = "jp:config";
const INDICATOR_KEY = "jp:indicator";
export const INDICATOR_MODES = ["crosshair", "actionbar", "off"];
export const WEAPON_KEYS = Object.keys(DATA.weapons);

let cache;

function defaults() {
  return { version: DATA.version, ...DATA.defaults, speeds: {} };
}

/** Current admin configuration, stored in the world so it survives restarts. */
export function getConfig() {
  if (cache) return cache;
  cache = defaults();
  try {
    const raw = world.getDynamicProperty(CONFIG_KEY);
    if (typeof raw === "string") {
      const saved = JSON.parse(raw);
      for (const key of Object.keys(DATA.defaults)) {
        if (typeof saved[key] === typeof DATA.defaults[key]) cache[key] = saved[key];
      }
      if (!Object.keys(DATA.shieldModes).includes(cache.shieldMode)) cache.shieldMode = DATA.defaults.shieldMode;
      // Speed overrides only stay if the weapon table is the same as when they were set.
      if (saved.version === DATA.version && saved.speeds && typeof saved.speeds === "object") {
        for (const [key, speed] of Object.entries(saved.speeds)) {
          if (WEAPON_KEYS.includes(key) && typeof speed === "number" && speed > 0) cache.speeds[key] = speed;
        }
      }
    }
  } catch (error) {
    console.warn(`[JavaPVP] Konfiguration beschädigt, Standard wird genutzt: ${error}`);
  }
  return cache;
}

export function saveConfig() {
  world.setDynamicProperty(CONFIG_KEY, JSON.stringify(getConfig()));
}

export function setOption(key, value) {
  getConfig()[key] = value;
  saveConfig();
}

export function setSpeed(weaponKey, speed) {
  const config = getConfig();
  if (speed === undefined) delete config.speeds[weaponKey];
  else config.speeds[weaponKey] = speed;
  saveConfig();
}

export function resetConfig() {
  cache = defaults();
  saveConfig();
}

/** Attack indicator chosen by the player ("crosshair", "actionbar" or "off"). */
export function indicatorMode(player) {
  const mode = player.getDynamicProperty(INDICATOR_KEY);
  return INDICATOR_MODES.includes(mode) ? mode : "crosshair";
}

export function setIndicatorMode(player, mode) {
  player.setDynamicProperty(INDICATOR_KEY, mode);
}

export const onOff = (value) => (value ? "§aan§r" : "§caus§r");

import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, system } from "@minecraft/server";
import { DATA } from "./data.js";
import {
  INDICATOR_MODES, WEAPON_KEYS, getConfig, indicatorMode, onOff, resetConfig, setIndicatorMode, setOption, setSpeed,
} from "./config.js";
import { cooldownTicks, weaponFor } from "./weapons.js";
import { SHIELD_MODES } from "./shield.js";

const WEAPON_ENUM = "jp:weapon";
const INDICATOR_ENUM = "jp:indicatormode";
const SHIELD_ENUM = "jp:shieldmode";

const ok = (message) => ({ status: CustomCommandStatus.Success, message });
const fail = (message) => ({ status: CustomCommandStatus.Failure, message });
const ADMIN = CommandPermissionLevel.GameDirectors;
const EVERYONE = CommandPermissionLevel.Any;

// Command callbacks may not change the world directly, so changes run one tick later.
function later(action) {
  system.run(() => {
    try {
      action();
    } catch (error) {
      console.warn(`[JavaPVP] Befehl fehlgeschlagen: ${error}`);
    }
  });
}

function seconds(ticks) {
  return `${(ticks / 20).toFixed(2).replace(".", ",")} s`;
}

function toggle(name, key, label) {
  return {
    name,
    description: `Schaltet ${label} an oder aus`,
    permission: ADMIN,
    mandatoryParameters: [{ name: "an", type: CustomCommandParamType.Boolean }],
    run(_origin, value) {
      later(() => setOption(key, value));
      return ok(`${label}: ${onOff(value)}`);
    },
  };
}

const COMMANDS = [
  {
    name: "jp:list",
    description: "Zeigt die JavaPVP-Einstellungen und alle Waffen",
    permission: EVERYONE,
    run(_origin) {
      const config = getConfig();
      const lines = [
        `§6JavaPVP§r – Abklingzeit ${onOff(config.cooldown)}, Schwungangriff ${onOff(config.sweep)}, `
          + `Java-Schaden ${onOff(config.javaDamage)}, Java-Krits ${onOff(config.javaCrits)}, Schwung-Schaden §e${config.sweepDamage}§r, `
          + `Attribute-Swap ${onOff(config.attributeSwap)}, Schild: §e${DATA.shieldModes[config.shieldMode] ?? config.shieldMode}§r`,
      ];
      for (const key of WEAPON_KEYS) {
        const weapon = weaponFor(DATA.weapons[key].item);
        const changed = config.speeds[key] !== undefined ? " §d(geändert)§r" : "";
        const timing = weapon.noCooldown ? "keine Abklingzeit" : `${weapon.speed}/s = ${seconds(cooldownTicks(weapon))}`;
        lines.push(`§e${key}§r: ${timing}${changed}${weapon.sweep ? " §bSchwung§r" : ""}`);
      }
      lines.push(`§7Faust/andere Items: ${DATA.fistSpeed}/s = ${seconds(20 / DATA.fistSpeed)}`);
      return ok(lines.join("\n"));
    },
  },
  toggle("jp:cooldown", "cooldown", "Angriffs-Abklingzeit"),
  toggle("jp:sweep", "sweep", "Schwungangriff"),
  toggle("jp:javadamage", "javaDamage", "Java-Schaden"),
  toggle("jp:crits", "javaCrits", "Java-Krits (nur aufgeladen)"),
  toggle("jp:attributeswap", "attributeSwap", "Attribute-Swap"),
  {
    name: "jp:shield",
    description: "Wie das Schild hochgeht: sneak (Bedrock), rightclick (Java) oder both",
    permission: ADMIN,
    mandatoryParameters: [{ name: SHIELD_ENUM, type: CustomCommandParamType.Enum }],
    run(_origin, mode) {
      if (!SHIELD_MODES.includes(mode)) return fail(`Möglich: ${SHIELD_MODES.join(", ")}`);
      later(() => setOption("shieldMode", mode));
      return ok(`Schild: ${DATA.shieldModes[mode]}`);
    },
  },
  {
    name: "jp:sweepdamage",
    description: "Setzt den Schaden des Schwungangriffs (Java: 1)",
    permission: ADMIN,
    mandatoryParameters: [{ name: "schaden", type: CustomCommandParamType.Float }],
    run(_origin, damage) {
      if (!(damage >= 0 && damage <= 100)) return fail("Schaden muss zwischen 0 und 100 liegen.");
      later(() => setOption("sweepDamage", damage));
      return ok(`Schwung-Schaden: ${damage}`);
    },
  },
  {
    name: "jp:speed",
    description: "Setzt die Angriffe pro Sekunde einer Waffe (ohne Wert: Java-Standard)",
    permission: ADMIN,
    mandatoryParameters: [{ name: WEAPON_ENUM, type: CustomCommandParamType.Enum }],
    optionalParameters: [{ name: "angriffe_pro_sekunde", type: CustomCommandParamType.Float }],
    run(_origin, key, speed) {
      if (!WEAPON_KEYS.includes(key)) return fail(`Unbekannte Waffe. Möglich: ${WEAPON_KEYS.join(", ")}`);
      if (speed === undefined) {
        later(() => setSpeed(key, undefined));
        return ok(`${DATA.weapons[key].name}: wieder Java-Standard (${DATA.weapons[key].speed}/s).`);
      }
      if (!(speed >= 0.1 && speed <= 20)) return fail("Wert muss zwischen 0,1 und 20 liegen.");
      later(() => setSpeed(key, speed));
      return ok(`${DATA.weapons[key].name}: ${speed} Angriffe pro Sekunde (${seconds(20 / speed)}).`);
    },
  },
  {
    name: "jp:indicator",
    description: "Wählt deine Angriffsanzeige: crosshair, actionbar oder off",
    permission: EVERYONE,
    mandatoryParameters: [{ name: INDICATOR_ENUM, type: CustomCommandParamType.Enum }],
    run(origin, mode) {
      const player = origin.sourceEntity;
      if (player?.typeId !== "minecraft:player") return fail("Nur Spieler haben eine Angriffsanzeige.");
      if (!INDICATOR_MODES.includes(mode)) return fail(`Möglich: ${INDICATOR_MODES.join(", ")}`);
      later(() => setIndicatorMode(player, mode));
      return ok(`Angriffsanzeige: ${mode} (vorher ${indicatorMode(player)})`);
    },
  },
  {
    name: "jp:reset",
    description: "Stellt alle JavaPVP-Einstellungen auf Standard zurück",
    permission: ADMIN,
    run(_origin) {
      later(() => resetConfig());
      return ok("JavaPVP-Einstellungen werden zurückgesetzt.");
    },
  },
];

/** Registers all /jp: commands. Returns how many worked; failures are logged one by one. */
export function registerCommands(registry) {
  registry.registerEnum(WEAPON_ENUM, WEAPON_KEYS);
  registry.registerEnum(INDICATOR_ENUM, INDICATOR_MODES);
  registry.registerEnum(SHIELD_ENUM, SHIELD_MODES);
  let registered = 0;
  for (const command of COMMANDS) {
    try {
      registerOne(registry, command);
      registered++;
    } catch (error) {
      console.error(`[JavaPVP] Befehl /${command.name} konnte nicht registriert werden: ${error}`);
    }
  }
  return registered;
}

function registerOne(registry, command) {
  registry.registerCommand(
    {
      name: command.name,
      description: command.description,
      permissionLevel: command.permission,
      cheatsRequired: false,
      mandatoryParameters: command.mandatoryParameters,
      optionalParameters: command.optionalParameters,
    },
    (origin, ...args) => {
      try {
        return command.run(origin, ...args);
      } catch (error) {
        return fail(`Fehler: ${error}`);
      }
    },
  );
}

import { system } from "@minecraft/server";
import { registerCommands } from "./commands.js";
import { setupCooldown } from "./cooldown.js";
import { setupDamage } from "./damage.js";
import { setupSweep } from "./sweep.js";
import { setupShield } from "./shield.js";
import { WEAPON_KEYS } from "./config.js";

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
  const commands = registerCommands(customCommandRegistry);
  console.log(`[JavaPVP] geladen: ${WEAPON_KEYS.length} Waffen und ${commands} Befehle registriert`);
});

setupCooldown();
setupDamage();
setupSweep();
setupShield();

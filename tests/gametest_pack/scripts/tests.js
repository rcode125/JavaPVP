// GameTests for JavaPVP for Bedrock. They treat the add-on as a black box: a simulated
// player hits mobs and the tests only look at the damage the mobs take.
//
// Tests run in parallel and the settings are world-wide, so only one test changes them,
// and only to values the other tests do not depend on.
import { GameMode, ItemStack, system, world } from "@minecraft/server";
import { registerAsync } from "@minecraft/server-gametest";

const TAG = "javapvp";
const ARENA = "javapvp:arena";
// In GameTest coordinates the arena floor (structure layer 0) is at y = 1; creatures stand on y = 2.
const FLOOR = 1;

const lastDamage = new Map(); // entity id -> damage of its last hurt event

world.afterEvents.entityHurt.subscribe(({ hurtEntity, damage, damageSource }) => {
  if (!hurtEntity?.isValid) return;
  lastDamage.set(hurtEntity.id, damage);
  console.warn(`[JP-TEST] ${hurtEntity.typeId} nimmt ${damage.toFixed(2)} Schaden durch ${damageSource.cause}`);
});

function test(name, maxTicks, body) {
  registerAsync("jp", name, body).structureName(ARENA).maxTicks(maxTicks).tag(TAG).padding(8);
}

function command(gameTest, text) {
  gameTest.getDimension().runCommand(text);
}

function spawnPlayer(gameTest, x, z, name, item) {
  const player = gameTest.spawnSimulatedPlayer({ x, y: FLOOR + 1, z }, name, GameMode.Survival);
  player.setItem(new ItemStack(item, 1), 0, true);
  return player;
}

function health(entity) {
  return entity.getComponent("minecraft:health").currentValue;
}

const lastHitTick = new Map(); // player id -> tick of its last hit (tests run in parallel)

/** Waits until `ticks` ticks have passed since the last hit. */
async function sinceLastHit(gameTest, player, ticks) {
  while (system.currentTick - (lastHitTick.get(player.id) ?? 0) < ticks) await gameTest.idle(1);
}

/** Hits the target and returns the damage it took (0 if none within a few ticks). */
async function hit(gameTest, player, target) {
  lastDamage.delete(target.id);
  lastHitTick.set(player.id, system.currentTick);
  player.lookAtEntity(target);
  player.attackEntity(target);
  for (let tick = 0; tick < 4 && !lastDamage.has(target.id); tick++) await gameTest.idle(1);
  return lastDamage.get(target.id) ?? 0;
}

function near(value, expected, tolerance = 0.3) {
  return Math.abs(value - expected) <= tolerance;
}

// ---------------------------------------------------------------- cooldown + Java damage

test("axe_full_hit_java_damage_weak_hit_less", 400, async (gameTest) => {
  const player = spawnPlayer(gameTest, 3, 3, "jp_axe", "minecraft:diamond_axe");
  const golem = gameTest.spawnWithoutBehaviors("minecraft:iron_golem", { x: 3, y: FLOOR + 1, z: 5 });
  await gameTest.idle(40); // fully charged (diamond axe: 20 ticks)

  const full = await hit(gameTest, player, golem);
  gameTest.assert(near(full, 9), `Voller Axt-Schlag machte ${full.toFixed(2)} statt 9 (Java-Diamantaxt)`);

  // 11 ticks later (after Bedrock's 10 invulnerable ticks): charge 0.575 -> 0.2 + 0.8 * 0.33 = 46 %.
  await sinceLastHit(gameTest, player, 11);
  const weak = await hit(gameTest, player, golem);
  gameTest.assert(weak > 0, "Schwacher Schlag machte gar keinen Schaden");
  gameTest.assert(weak < full * 0.6, `Schwacher Schlag machte ${weak.toFixed(2)} – zu viel für eine halbe Aufladung`);

  // Without the cooldown, a quick second hit does full damage again.
  command(gameTest, "jp:cooldown false");
  await gameTest.idle(40);
  await hit(gameTest, player, golem);
  await sinceLastHit(gameTest, player, 11);
  const noCooldown = await hit(gameTest, player, golem);
  command(gameTest, "jp:cooldown true");
  gameTest.assert(near(noCooldown, 9), `Ohne Abklingzeit machte der schnelle Schlag ${noCooldown.toFixed(2)} statt 9`);
  gameTest.succeed();
});

test("sword_hit_has_java_damage", 200, async (gameTest) => {
  const player = spawnPlayer(gameTest, 3, 3, "jp_sword", "minecraft:diamond_sword");
  const golem = gameTest.spawnWithoutBehaviors("minecraft:iron_golem", { x: 3, y: FLOOR + 1, z: 5 });
  await gameTest.idle(30);
  const full = await hit(gameTest, player, golem);
  gameTest.assert(near(full, 7), `Voller Schwert-Schlag machte ${full.toFixed(2)} statt 7 (Java-Diamantschwert)`);
  gameTest.succeed();
});

// ---------------------------------------------------------------- sweep

test("sword_sweep_hits_neighbour_axe_does_not", 300, async (gameTest) => {
  const player = spawnPlayer(gameTest, 5, 3, "jp_sweep", "minecraft:diamond_sword");
  const target = gameTest.spawnWithoutBehaviors("minecraft:cow", { x: 5, y: FLOOR + 1, z: 5 });
  const neighbour = gameTest.spawnWithoutBehaviors("minecraft:cow", { x: 6, y: FLOOR + 1, z: 5 });
  const far = gameTest.spawnWithoutBehaviors("minecraft:cow", { x: 10, y: FLOOR + 1, z: 10 });
  await gameTest.idle(30);
  const before = health(neighbour);

  await hit(gameTest, player, target);
  await gameTest.idle(5);
  gameTest.assert(near(before - health(neighbour), 1, 0.05), `Schwung machte ${before - health(neighbour)} statt 1 Schaden am Nachbarn`);
  gameTest.assert(health(far) === 10, "Weit entfernte Kuh wurde getroffen");

  // An axe never sweeps.
  player.setItem(new ItemStack("minecraft:diamond_axe", 1), 0, true);
  await gameTest.idle(40);
  const neighbourBefore = health(neighbour);
  await hit(gameTest, player, target);
  await gameTest.idle(5);
  gameTest.assert(health(neighbour) === neighbourBefore, "Axt hat einen Schwungangriff ausgelöst");
  gameTest.succeed();
});

// ---------------------------------------------------------------- smoke test of the shipped pack

registerAsync("jp", "smoke_shipped_addon_loads", async (gameTest) => {
  const result = gameTest.getDimension().runCommand("jp:list");
  gameTest.assert(result.successCount > 0, "/jp:list hat nicht funktioniert");
  gameTest.succeed();
})
  .structureName(ARENA)
  .maxTicks(100)
  .tag("smoke");

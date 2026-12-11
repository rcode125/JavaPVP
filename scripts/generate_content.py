#!/usr/bin/env python3
"""Single source for JavaPVP for Bedrock: the weapon table and all generated files.

Writes behavior_pack/scripts/data.js, the attack indicator (HUD + textures), the sweep
particle, the language files and WAFFEN.md. Run scripts/build_addon.py to also validate
and package the add-on.
"""

import json
import math
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BP_DIR = ROOT / "behavior_pack"
RP_DIR = ROOT / "resource_pack"

NAMESPACE = "javapvp"
CONFIG_VERSION = 1  # bump when the weapon table changes; old world settings are then reset

# ---------------------------------------------------------------- weapons
#
# Java Edition 1.21 values. "speed" = attacks per second (cooldown = 20 / speed ticks),
# "java" = Java attack damage, "bedrock" = Bedrock attack damage of the same item.
# With Java damage on, the add-on adds (java - bedrock) to every hit with this item.
# bedrock = None: the Bedrock value is not known for sure, the damage stays as it is.

TIERS = ["wooden", "stone", "copper", "iron", "golden", "diamond", "netherite"]
TIER_NAMES = {
    "wooden": "Holz", "stone": "Stein", "copper": "Kupfer", "iron": "Eisen",
    "golden": "Gold", "diamond": "Diamant", "netherite": "Netherit",
}

# kind: (German name, sweep?, {tier: (speed, java, bedrock)})
KINDS = {
    "sword": ("Schwert", True, {
        "wooden": (1.6, 4, 5), "stone": (1.6, 5, 6), "copper": (1.6, 5, None), "iron": (1.6, 6, 7),
        "golden": (1.6, 4, 5), "diamond": (1.6, 7, 8), "netherite": (1.6, 8, 9),
    }),
    "axe": ("Axt", False, {
        "wooden": (0.8, 7, 4), "stone": (0.8, 9, 5), "copper": (0.8, 9, None), "iron": (0.9, 9, 6),
        "golden": (1.0, 7, 4), "diamond": (1.0, 9, 7), "netherite": (1.0, 10, 8),
    }),
    "pickaxe": ("Spitzhacke", False, {
        "wooden": (1.2, 2, 3), "stone": (1.2, 3, 4), "copper": (1.2, 3, None), "iron": (1.2, 4, 5),
        "golden": (1.2, 2, 3), "diamond": (1.2, 5, 6), "netherite": (1.2, 6, 7),
    }),
    "shovel": ("Schaufel", False, {
        "wooden": (1.0, 2.5, 2), "stone": (1.0, 3.5, 3), "copper": (1.0, 3.5, None), "iron": (1.0, 4.5, 4),
        "golden": (1.0, 2.5, 2), "diamond": (1.0, 5.5, 5), "netherite": (1.0, 6.5, 6),
    }),
    "hoe": ("Hacke", False, {
        "wooden": (1.0, 1, 2), "stone": (2.0, 1, 3), "copper": (2.0, 1, None), "iron": (3.0, 1, 4),
        "golden": (1.0, 1, 2), "diamond": (4.0, 1, 5), "netherite": (4.0, 1, 6),
    }),
}

SPECIAL = {
    # item: (German name, speed, java, bedrock, sweep)
    "trident": ("Dreizack", 1.1, 9, 9, False),
    "mace": ("Streitkolben", 0.6, 6, None, False),
}

NO_COOLDOWN = {"mace"}  # always hits with full charge (wish of the server owner)

FIST_SPEED = 4.0  # empty hand and every other item: 4 attacks per second, as in Java


def weapon_table():
    """Ordered list of weapons: key, item id, name, speed, java, bedrock, sweep."""
    rows = []
    for kind, (kind_name, sweep, tiers) in KINDS.items():
        for tier in TIERS:
            speed, java, bedrock = tiers[tier]
            key = f"{tier}_{kind}"
            rows.append({
                "key": key, "item": f"minecraft:{key}", "name": f"{TIER_NAMES[tier]}{kind_name.lower()}",
                "speed": speed, "java": java, "bedrock": bedrock, "sweep": sweep, "noCooldown": key in NO_COOLDOWN,
            })
    for key, (name, speed, java, bedrock, sweep) in SPECIAL.items():
        rows.append({"key": key, "item": f"minecraft:{key}", "name": name, "speed": speed,
                     "java": java, "bedrock": bedrock, "sweep": sweep, "noCooldown": key in NO_COOLDOWN})
    return rows


DEFAULTS = {
    "cooldown": True,    # Java attack cooldown (weak hits while recharging)
    "sweep": True,       # sweeping attack with swords
    "javaDamage": True,  # Java damage values per weapon
    "javaCrits": True,   # critical hits only with an almost full cooldown
    "sweepDamage": 1,    # damage of a sweep to every other target (Java without Sweeping Edge: 1)
    "attributeSwap": False,  # Java 1.21 attribute swapping (hit right after a hotbar change uses the old weapon)
    "shieldMode": "sneak",   # sneak (Bedrock) / rightclick (Java) / both
}

SHIELD_MODES = {"sneak": "Schleichen (Bedrock)", "rightclick": "Rechtsklick (Java)", "both": "beides"}

# ---------------------------------------------------------------- attack indicator (HUD)
#
# The script shows the indicator by setting an invisible title made only of format codes:
# INDICATOR_PREFIX + "§<frame>". The HUD shows the matching picture under the crosshair
# and hides such titles (and the CraftedEffects crosshair title) instead of printing them.

INDICATOR_PREFIX = "§j§p"
INDICATOR_FRAMES = 8  # 0 = just attacked ... 7 = almost ready; nothing is shown when ready
CRAFTEDEFFECTS_TITLE = "§c§e§r"  # keeps CraftedEffects working when both add-ons are active
INDICATOR_TEXTURE = "textures/ui/javapvp_indicator_{}"
INDICATOR_SIZE = (16, 4)

SWEEP_PARTICLE = f"{NAMESPACE}:sweep_attack"
SWEEP_TEXTURE = "textures/particle/javapvp_sweep"


def frame_code(frame):
    return INDICATOR_PREFIX + f"§{frame}"


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def png_bytes(pixels):
    height, width = len(pixels), len(pixels[0])
    raw = b"".join(b"\x00" + b"".join(bytes(px) for px in row) for row in pixels)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def indicator_texture(frame):
    """Java-style bar: dark frame, white filling for the part that has recharged."""
    width, height = INDICATOR_SIZE
    filled = round((frame + 1) / (INDICATOR_FRAMES + 1) * (width - 2))
    border, empty, fill = (20, 20, 20, 200), (90, 90, 90, 160), (235, 235, 235, 255)
    pixels = []
    for y in range(height):
        row = []
        for x in range(width):
            if x in (0, width - 1) or y in (0, height - 1):
                row.append(border)
            else:
                row.append(fill if x - 1 < filled else empty)
        pixels.append(row)
    return png_bytes(pixels)


def sweep_texture():
    """A white crescent, like the Java sweep particle."""
    size = 32
    pixels = []
    for y in range(size):
        row = []
        for x in range(size):
            dx, dy = x - 15.5, y - 24
            radius = math.hypot(dx, dy)
            inner = math.hypot(dx, (y - 27) * 1.15)
            if radius <= 15 and inner > 14 and y < 26:
                alpha = int(255 * min(1.0, (15 - radius) / 3 + 0.35))
                row.append((255, 255, 255, max(0, min(255, alpha))))
            else:
                row.append((0, 0, 0, 0))
        pixels.append(row)
    return png_bytes(pixels)


def hud_screen():
    hide_titles = (
        f"((#hud_title_text_string - '{INDICATOR_PREFIX}') = #hud_title_text_string)"
        f" and (not (#hud_title_text_string = '{CRAFTEDEFFECTS_TITLE}'))"
    )
    frames = {}
    controls = []
    for frame in range(INDICATOR_FRAMES):
        name = f"javapvp_indicator_{frame}"
        controls.append({f"{name}@hud.{name}": {}})
        frames[name] = {
            "type": "image",
            "texture": INDICATOR_TEXTURE.format(frame),
            "size": [16, 4],
            "offset": [0, 12],
            "layer": 61,
            "anchor_from": "center",
            "anchor_to": "center",
            "bindings": [
                {"binding_name": "#hud_title_text_string"},
                {
                    "binding_type": "view",
                    "source_property_name": f"(#hud_title_text_string = '{frame_code(frame)}')",
                    "target_property_name": "#visible",
                },
            ],
        }
    return {
        "namespace": "hud",
        "hud_title_text": {
            "bindings": [
                {"binding_name": "#hud_title_text_string"},
                {"binding_type": "view", "source_property_name": f"({hide_titles})", "target_property_name": "#visible"},
            ],
        },
        "root_panel": {
            "modifications": [{"array_name": "controls", "operation": "insert_back", "value": controls}],
        },
        **frames,
    }


def sweep_particle():
    return {
        "format_version": "1.26.10",
        "particle_effect": {
            "description": {
                "identifier": SWEEP_PARTICLE,
                "basic_render_parameters": {"material": "particles_blend", "texture": SWEEP_TEXTURE},
            },
            "components": {
                "minecraft:emitter_lifetime_once": {},
                "minecraft:emitter_rate_instant": {"num_particles": 1},
                "minecraft:emitter_shape_point": {},
                "minecraft:particle_lifetime_expression": {"max_lifetime": 0.25},
                "minecraft:particle_appearance_billboard": {
                    "size": ["1.0 + variable.particle_age * 2", "1.0 + variable.particle_age * 2"],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 32, "texture_height": 32, "uv": [0, 0], "uv_size": [32, 32]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [1, 1, 1, "1 - variable.particle_age / variable.particle_lifetime"],
                },
            },
        },
    }


LANG = {
    "en_US": {
        "pack.name": "JavaPVP for Bedrock",
        "pack.description": "Java attack cooldown, sweeping and Java damage values for Bedrock",
    },
    "de_DE": {
        "pack.name": "JavaPVP for Bedrock",
        "pack.description": "Java-Angriffs-Abklingzeit, Schwungangriff und Java-Schadenswerte für Bedrock",
    },
}


def generate_packs():
    write_json(RP_DIR / "ui" / "hud_screen.json", hud_screen())
    for frame in range(INDICATOR_FRAMES):
        path = RP_DIR / (INDICATOR_TEXTURE.format(frame) + ".png")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(indicator_texture(frame))
    write_json(RP_DIR / "particles" / "sweep_attack.json", sweep_particle())
    (RP_DIR / (SWEEP_TEXTURE + ".png")).parent.mkdir(parents=True, exist_ok=True)
    (RP_DIR / (SWEEP_TEXTURE + ".png")).write_bytes(sweep_texture())
    write_json(RP_DIR / "texts" / "languages.json", list(LANG))
    for language, entries in LANG.items():
        text = "## Generated by scripts/generate_content.py\n" + "".join(f"{k}={v}\n" for k, v in entries.items())
        (RP_DIR / "texts" / f"{language}.lang").write_text(text, encoding="utf-8")


def generate_script_data():
    weapons = {}
    for row in weapon_table():
        weapons[row["key"]] = {k: row[k] for k in ("item", "name", "speed", "java", "bedrock", "sweep", "noCooldown")}
    data = {
        "version": CONFIG_VERSION,
        "fistSpeed": FIST_SPEED,
        "defaults": DEFAULTS,
        "indicator": {"prefix": INDICATOR_PREFIX, "frames": INDICATOR_FRAMES},
        "sweepParticle": SWEEP_PARTICLE,
        "shieldModes": SHIELD_MODES,
        "weapons": weapons,
    }
    body = json.dumps(data, indent=2, ensure_ascii=False)
    text = (
        "// Generated by scripts/generate_content.py - do not edit by hand.\n"
        f"export const DATA = {body};\n"
    )
    (BP_DIR / "scripts" / "data.js").write_text(text, encoding="utf-8")


def number(value):
    if value is None:
        return "–"
    return f"{value:g}".replace(".", ",")


def generate_guide():
    lines = [
        "# JavaPVP for Bedrock – Waffen",
        "",
        "_Diese Datei wird von `scripts/generate_content.py` erzeugt._",
        "",
        "Abklingzeit = 20 / Angriffe pro Sekunde (in Ticks). Ein Schlag macht",
        "`Schaden × (0,2 + 0,8 × Aufladung²)`; die Aufladung ist `(Ticks seit dem letzten Schlag + 0,5) / Abklingzeit`, höchstens 1.",
        "Mit *Java-Schaden* wird zu jedem Treffer die Differenz zwischen Java- und Bedrock-Wert addiert.",
        "",
        "| Waffe | ID für `/jp:speed` | Angriffe/s | Abklingzeit | Java-Schaden | Bedrock-Schaden | Schwungangriff |",
        "|---|---|---|---|---|---|---|",
    ]
    for row in weapon_table():
        cooldown = 20 / row["speed"]
        timing = "keine" if row["noCooldown"] else f"{number(round(cooldown / 20, 2))} s ({number(round(cooldown, 1))} Ticks)"
        lines.append(
            f"| {row['name']} | `{row['key']}` | {number(row['speed'])} | {timing} | {number(row['java'])} | {number(row['bedrock'])} | "
            f"{'ja' if row['sweep'] else '–'} |"
        )
    lines += [
        f"| Faust und alle anderen Items | – | {number(FIST_SPEED)} | 0,25 s (5 Ticks) | – | – | – |",
        "",
        "Der Streitkolben hat **keine Abklingzeit**: Er trifft immer mit voller Kraft.",
        "",
        "„–“ beim Bedrock-Schaden: Der Wert ist nicht sicher bekannt, deshalb bleibt der Bedrock-Schaden",
        "dieser Waffe unverändert – Abklingzeit und Schwungangriff gelten trotzdem.",
        "",
        "## Standard-Einstellungen",
        "",
        "| Einstellung | Standard | Befehl |",
        "|---|---|---|",
        f"| Abklingzeit | {'an' if DEFAULTS['cooldown'] else 'aus'} | `/jp:cooldown true/false` |",
        f"| Schwungangriff | {'an' if DEFAULTS['sweep'] else 'aus'} | `/jp:sweep true/false` |",
        f"| Java-Schaden | {'an' if DEFAULTS['javaDamage'] else 'aus'} | `/jp:javadamage true/false` |",
        f"| Java-Krits | {'an' if DEFAULTS['javaCrits'] else 'aus'} | `/jp:crits true/false` |",
        f"| Schwung-Schaden | {number(DEFAULTS['sweepDamage'])} | `/jp:sweepdamage <zahl>` |",
        f"| Attribute-Swap | {'an' if DEFAULTS['attributeSwap'] else 'aus'} | `/jp:attributeswap true/false` |",
        f"| Schild | {SHIELD_MODES[DEFAULTS['shieldMode']]} | `/jp:shield sneak/rightclick/both` |",
        "",
    ]
    (ROOT / "WAFFEN.md").write_text("\n".join(lines), encoding="utf-8")


def main():
    generate_packs()
    generate_script_data()
    generate_guide()
    print(f"Generated {len(weapon_table())} weapons, {INDICATOR_FRAMES} indicator frames, sweep particle")


if __name__ == "__main__":
    main()

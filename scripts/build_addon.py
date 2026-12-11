#!/usr/bin/env python3
"""Generate, validate and package the JavaPVP for Bedrock add-on."""

import json
import shutil
import subprocess
import sys
import uuid
import zipfile
from io import BytesIO
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import generate_content as content  # noqa: E402

ROOT = content.ROOT
BP_DIR = content.BP_DIR
RP_DIR = content.RP_DIR
BUILD_DIR = ROOT / "build"
ADDON_NAME = "JavaPVP"
SCRIPT_API = "2.8.0"  # stable Script API shipped with Bedrock 26.3 (2.9.0 is only beta there)
MIN_ENGINE = [1, 26, 30]  # Bedrock 26.3 = engine 1.26.30


def load_json(path):
    with path.open(encoding="utf-8") as stream:
        return json.load(stream)


def fail(message):
    raise ValueError(message)


def validate_manifests():
    bp = load_json(BP_DIR / "manifest.json")
    rp = load_json(RP_DIR / "manifest.json")
    version = bp["header"]["version"]
    if rp["header"]["version"] != version:
        fail("Behavior and Resource Pack must have the same version")
    for pack in (bp, rp):
        if pack["header"]["min_engine_version"] != MIN_ENGINE:
            fail(f"Both packs must use min_engine_version {MIN_ENGINE}")
        if "v" + ".".join(map(str, version)) not in pack["header"]["name"]:
            fail("Pack name must contain the current version")

    all_uuids = [bp["header"]["uuid"], rp["header"]["uuid"]]
    all_uuids += [m["uuid"] for m in bp["modules"] + rp["modules"]]
    for value in all_uuids:
        uuid.UUID(value)
    if len(set(all_uuids)) != len(all_uuids):
        fail("Pack header and module UUIDs must all be unique")

    deps = bp["dependencies"]
    if not any(d.get("uuid") == rp["header"]["uuid"] and d.get("version") == version for d in deps):
        fail("Behavior Pack must depend on the Resource Pack with the same version")
    if not any(d.get("module_name") == "@minecraft/server" and d.get("version") == SCRIPT_API for d in deps):
        fail(f"Behavior Pack must use @minecraft/server {SCRIPT_API}")
    scripts = [m for m in bp["modules"] if m["type"] == "script"]
    if len(scripts) != 1 or scripts[0].get("entry") != "scripts/main.js":
        fail("Script module must point to scripts/main.js")
    return version


def validate_content():
    rows = content.weapon_table()
    keys = [row["key"] for row in rows]
    if len(set(keys)) != len(keys):
        fail("Weapon keys must be unique")
    for row in rows:
        if not 0 < row["speed"] <= 20:
            fail(f"{row['key']}: attack speed {row['speed']} out of range")
        if not row["item"].startswith("minecraft:"):
            fail(f"{row['key']}: item must be a vanilla item")

    hud = load_json(RP_DIR / "ui" / "hud_screen.json")
    for frame in range(content.INDICATOR_FRAMES):
        name = f"javapvp_indicator_{frame}"
        if name not in hud:
            fail(f"hud_screen.json: {name} missing")
        if not (RP_DIR / (hud[name]["texture"] + ".png")).is_file():
            fail(f"{name}: texture file missing")

    particle = load_json(RP_DIR / "particles" / "sweep_attack.json")["particle_effect"]["description"]
    if particle["identifier"] != content.SWEEP_PARTICLE:
        fail("Sweep particle has the wrong identifier")
    if not (RP_DIR / (particle["basic_render_parameters"]["texture"] + ".png")).is_file():
        fail("Sweep particle texture missing")

    for language in load_json(RP_DIR / "texts" / "languages.json"):
        if not (RP_DIR / "texts" / f"{language}.lang").is_file():
            fail(f"{language}.lang missing")

    data_js = (BP_DIR / "scripts" / "data.js").read_text(encoding="utf-8")
    if f'"version": {content.CONFIG_VERSION},' not in data_js or data_js.count('"speed":') != len(rows):
        fail("scripts/data.js is out of date - run scripts/generate_content.py")


def validate_scripts():
    node = shutil.which("node")
    if not node:
        print("Note: Node.js not found, skipping JavaScript syntax check")
        return
    for script in sorted((BP_DIR / "scripts").glob("*.js")):
        result = subprocess.run([node, "--check", str(script)], capture_output=True, text=True)
        if result.returncode != 0:
            fail(f"{script.name} has a syntax error:\n{result.stderr}")


def pack_directory(folder):
    buffer = BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as pack:
        for path in sorted(folder.rglob("*")):
            parts = path.relative_to(folder).parts  # only look inside the pack, not at the checkout location
            if path.is_file() and not any(part.startswith(".") or part == "node_modules" for part in parts):
                pack.write(path, path.relative_to(folder).as_posix())
    return buffer.getvalue()


def build():
    content.main()
    version = validate_manifests()
    validate_content()
    validate_scripts()

    BUILD_DIR.mkdir(exist_ok=True)
    for old in BUILD_DIR.glob("*.mcaddon"):
        old.unlink()
    output = BUILD_DIR / f"{ADDON_NAME}-{'.'.join(map(str, version))}.mcaddon"
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as addon:
        addon.writestr(f"{ADDON_NAME}_BP.mcpack", pack_directory(BP_DIR))
        addon.writestr(f"{ADDON_NAME}_RP.mcpack", pack_directory(RP_DIR))
    print(f"Created {output}")
    print(f"Size: {output.stat().st_size} bytes")


if __name__ == "__main__":
    build()

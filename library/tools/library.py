#!/usr/bin/env python3
"""Check, render and index the widgets.

  library.py check [id ...]     validate, load with stand-in services, fail on any warning
  library.py render [id ...]    check, then write preview.png
  library.py index              write index.json
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WIDGETS = ROOT / "widgets"
SANDBOX = ROOT.parent / "mcp/src/quick_ricer_mcp/sandbox.py"
IMPORT = re.compile(r"^\s*import\s+(Quickshell[\w.]*)", re.M)
ARGV = re.compile(r"(?:execDetached\s*\(\s*|command\s*:\s*)(?:\{\s*command\s*:\s*)?\[(.*?)\]", re.S)
RUNS = re.compile(r"\bexecDetached\s*\(|\bProcess\s*\{|\bstartDetached\s*\(")
STRING = re.compile(r"\"((?:[^\"\\]|\\.)*)\"|'((?:[^'\\]|\\.)*)'")


def strip_comments(code):
    return re.sub(r"(\"(?:[^\"\\\n]|\\.)*\")|//[^\n]*|/\*.*?\*/", lambda m: m[1] or "", code, flags=re.S)


def scan(folder):
    """Modules imported, commands found, and command calls that could not be read."""
    modules, commands, calls, read = set(), set(), 0, 0
    for path in sorted(folder.rglob("*.qml")):
        code = strip_comments(path.read_text())
        modules |= set(IMPORT.findall(code))
        calls += len(RUNS.findall(code))
        for args in ARGV.findall(code):
            read += 1
            commands.add(" ".join(a or b for a, b in STRING.findall(args)))
    return modules, commands, max(0, calls - read)


def validate(folder):
    import jsonschema

    schema = json.loads((ROOT / "schema/widget.schema.json").read_text())
    try:
        data = json.loads((folder / "widget.json").read_text())
    except (OSError, ValueError) as error:
        return None, [f"widget.json: {error}"]
    errors = [f"widget.json: {'.'.join(map(str, e.path)) or 'file'}: {e.message}" for e in jsonschema.Draft202012Validator(schema).iter_errors(data)]
    if errors:
        return data, errors
    if data["id"] != folder.name:
        errors.append(f"id is {data['id']!r} but the folder is {folder.name!r}")
    if not (folder / data["entry"]).is_file():
        errors.append(f"entry file {data['entry']} is missing")
    modules, commands, unread = scan(folder)
    for label, found, declared in (("module", modules, set(data["modules"])), ("command", commands, set(data["commands"]))):
        errors += [f"undeclared {label}: {x}" for x in sorted(found - declared)]
        if label == "module" or not unread:
            errors += [f"declared {label} is never used: {x}" for x in sorted(declared - found)]
    if unread and not data["commands"]:
        errors.append("runs a command built at runtime: list what it can run under commands")
    return data, errors


NOTHING = {"hasBattery": False, "hasSpeakers": False, "hasPlayer": False, "hasWifi": False, "hasBluetooth": False, "hasWorkspaces": False, "trayIcons": False, "notifications": 0}


def paint(code, palette):
    """The widget in its own colors, which is how the library shows it."""
    for name, color in zip(("ground", "ink", "accent"), palette):
        code = re.sub(rf'^(    property color {name}: ")#[0-9A-Fa-f]+"', rf'\g<1>{color}"', code, count=1, flags=re.M)
    return code


def hurry(code):
    """Widgets that show a history would be nearly empty in a picture, so they measure faster for it."""
    return re.sub(r"^(    property int every: )\d+", r"\g<1>40", code, count=1, flags=re.M)


def run(folder, data, empty=False, out=""):
    """Loads one widget with stand-in services and returns what Qt complains about."""
    files = {p.relative_to(folder).as_posix(): paint(p.read_text(), data.get("palette", [])) for p in folder.rglob("*.qml")}
    if out:
        files = {path: hurry(code) for path, code in files.items()}
    with tempfile.TemporaryDirectory() as pictures:
        request = {
            "files": files,
            "entry": data["entry"],
            "hardware": NOTHING if empty else {"volume": 62},
            "transparent": True,
            "out": pictures,
            "settle": 2500 if out and any("property int every:" in code for code in files.values()) else 450,
        }
        try:
            done = subprocess.run([sys.executable, str(SANDBOX)], input=json.dumps(request), capture_output=True, text=True, timeout=60)
            answer = json.loads(done.stdout.splitlines()[-1])
        except subprocess.TimeoutExpired:
            return ["did not finish loading in 60 seconds"]
        except (IndexError, ValueError):
            return [f"crashed while loading: {done.stderr.strip()[-300:]}"]
        if "error" in answer:
            return [answer["error"]]
        problems = [f"{p['file']}:{p['line']}: {p['message']}" for p in answer["problems"] if not (empty and "implicitWidth" in p["message"])] + answer["console"]
        if not answer["loaded"] and not problems:
            problems = ["did not load"]
        if not problems and out:
            shutil.copy(answer["pictures"][0]["path"], out)
        return [("with no hardware: " if empty else "") + p for p in problems]


def look(folder, what):
    data, errors = validate(folder)
    if not errors and what != "index":
        errors = run(folder, data, out=str(folder / "preview.png") if what == "render" else "") + run(folder, data, empty=True)
    if not errors and what != "render" and not (folder / "preview.png").is_file():
        errors = ["preview.png is missing: run library.py render " + folder.name]
    return data, errors


def main(argv):
    if not argv or argv[0] not in ("check", "render", "index"):
        sys.exit(__doc__)
    folders = [WIDGETS / name for name in argv[1:]] or sorted(p for p in WIDGETS.iterdir() if p.is_dir())
    failed, index = False, []
    # Each widget mostly waits for Qt to settle, so several can go at once.
    with ThreadPoolExecutor(min(8, os.cpu_count() or 1)) as pool:
        results = list(pool.map(lambda folder: look(folder, argv[0]), folders))
    for folder, (data, errors) in zip(folders, results):
        print(("FAIL " if errors else "ok   ") + folder.name, *errors, sep="\n     " if errors else "")
        failed |= bool(errors)
        if not errors:
            index.append({**{k: v for k, v in data.items() if k != "$schema"}, "path": f"widgets/{folder.name}"})
    if argv[0] == "index" and not failed:
        (ROOT / "index.json").write_text(json.dumps({"version": 1, "widgets": index}, indent=2) + "\n")
    sys.exit(failed)


if __name__ == "__main__":
    main(sys.argv[1:])

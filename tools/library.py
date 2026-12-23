#!/usr/bin/env python3
"""Check, render and index the widgets.

  library.py check [id ...]     validate, load with fake services, fail on any warning
  library.py render [id ...]    check, then write preview.png
  library.py index              write index.json
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WIDGETS = ROOT / "widgets"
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


def load(folder, entry, empty, out):
    """Child process: load one widget with fake services and print what Qt complains about."""
    from PySide6.QtCore import QEventLoop, QPointF, QTimer, QUrl, qInstallMessageHandler
    from PySide6.QtGui import QColor, QFont, QGuiApplication
    from PySide6.QtQml import QQmlComponent
    from PySide6.QtQuick import QQuickItem, QQuickView

    problems = []
    app = QGuiApplication([])
    app.setFont(QFont("Inter"))
    qInstallMessageHandler(lambda kind, context, text: problems.append(text))
    view = QQuickView()
    view.engine().addImportPath(str(ROOT / "fakes"))
    if empty:
        fake = QQmlComponent(view.engine(), QUrl.fromLocalFile(str(ROOT / "fakes/NoHardware.qml")))
        holder = fake.create()
        problems += [e.toString() for e in fake.errors()]
    component = QQmlComponent(view.engine(), QUrl.fromLocalFile(str(folder / entry)))
    item = component.create()
    problems += [e.toString() for e in component.errors()]
    if isinstance(item, QQuickItem):
        margin = 28
        item.setParentItem(view.contentItem())
        item.setPosition(QPointF(margin, margin))
        width, height = item.implicitWidth(), item.implicitHeight()
        if not empty and (width < 1 or height < 1):
            problems.append("the root item has no implicitWidth or implicitHeight")
        view.setColor(QColor("#5D7F80"))
        view.resize(int(width + 2 * margin), int(height + 2 * margin))
        view.show()
        loop = QEventLoop()
        QTimer.singleShot(500, loop.quit)
        loop.exec()
        if out:
            view.grabWindow().save(out)
    elif item is not None:
        problems.append("the root must be a visual item, not a window")
    print(json.dumps(problems))
    sys.stdout.flush()
    os._exit(0)


def run(folder, entry, empty=False, out=""):
    env = {**os.environ, "QT_QPA_PLATFORM": "offscreen", "QT_QUICK_BACKEND": "software", "QT_SCALE_FACTOR": "2", "LC_ALL": "C.UTF-8"}
    try:
        done = subprocess.run([sys.executable, __file__, "_load", str(folder), entry, "1" if empty else "", out], env=env, capture_output=True, text=True, timeout=30)
        problems = json.loads(done.stdout.splitlines()[-1])
    except subprocess.TimeoutExpired:
        problems = ["did not finish loading in 30 seconds"]
    except (IndexError, ValueError):
        problems = [f"crashed while loading: {done.stderr.strip()[-300:]}"]
    return [("with no hardware: " if empty else "") + p.replace(f"file://{ROOT}/", "") for p in problems]


def main(argv):
    if argv[:1] == ["_load"]:
        load(Path(argv[1]), argv[2], bool(argv[3]), argv[4])
    if not argv or argv[0] not in ("check", "render", "index"):
        sys.exit(__doc__)
    folders = [WIDGETS / name for name in argv[1:]] or sorted(p for p in WIDGETS.iterdir() if p.is_dir())
    failed, index = False, []
    for folder in folders:
        data, errors = validate(folder)
        if not errors and argv[0] != "index":
            errors = run(folder, data["entry"], out=str(folder / "preview.png") if argv[0] == "render" else "") + run(folder, data["entry"], empty=True)
        if not errors and argv[0] != "render" and not (folder / "preview.png").is_file():
            errors = ["preview.png is missing: run library.py render " + folder.name]
        print(("FAIL " if errors else "ok   ") + folder.name, *errors, sep="\n     " if errors else "")
        failed |= bool(errors)
        if not errors:
            index.append({**{k: v for k, v in data.items() if k != "$schema"}, "path": f"widgets/{folder.name}"})
    if argv[0] == "index" and not failed:
        (ROOT / "index.json").write_text(json.dumps({"version": 1, "widgets": index}, indent=2) + "\n")
    sys.exit(failed)


if __name__ == "__main__":
    main(sys.argv[1:])

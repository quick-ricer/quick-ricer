"""Loads QML in Qt with stand-ins for Quickshell, and reports what happened.

Runs as its own process, once per request: a crash or an endless loop in the QML
under test can't take the server down. Request on stdin, answer on stdout, both JSON.
"""

from __future__ import annotations

import base64
import json
import os
import re
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
RUNTIME = next(p for p in (HERE / "runtime", HERE.parents[2] / "runtime") if p.is_dir())
HOST = "Host.qml"


# ---- reading QML

def scan(text: str) -> list[dict]:
    """Every object in a file, with where its braces open and close."""
    found, stack, mark, i = [], [], 0, 0
    while i < len(text):
        c = text[i]
        if text.startswith("//", i):
            stop = text.find("\n", i)
            i = len(text) if stop < 0 else stop
            continue
        if text.startswith("/*", i):
            stop = text.find("*/", i + 2)
            i = mark = len(text) if stop < 0 else stop + 2
            continue
        if c in "\"'`":
            i += 1
            while i < len(text) and text[i] != c and (c == "`" or text[i] != "\n"):
                i += 2 if text[i] == "\\" else 1
        elif c == "{":
            head = re.search(r"([A-Z][\w.]*)(?:\s+on\s+[\w.]+)?\s*$", text[mark:i])
            in_code = bool(stack) and stack[-1] is None
            node = None
            if head and not in_code:
                node = {"type": head[1], "open": i + 1, "end": len(text), "depth": len(stack)}
                found.append(node)
            stack.append(node)
            mark = i + 1
        elif c == "}":
            if stack and (node := stack.pop()):
                node["end"] = i
            mark = i + 1
        elif c in ";\n":
            mark = i + 1
        i += 1
    return found


def for_preview(text: str) -> str:
    """Rewrites what plain Qt can't express, keeping line numbers.

    PanelWindow's `anchors` becomes `edges`, because QML can't redefine `anchors`.
    """
    if "PanelWindow" in text:
        nodes = scan(text)

        def swap(match: re.Match) -> str:
            at = match.start()
            if not re.search(r"(^|[{};\n])\s*$", text[max(0, at - 200):at]):
                return match[0]
            around = [n for n in nodes if n["open"] <= at < n["end"]]
            return "edges" if around and max(around, key=lambda n: n["depth"])["type"] == "PanelWindow" else match[0]

        text = re.sub(r"\banchors(?=\s*[.{])", swap, text)
    return re.sub(r"^(\s*)(WlrLayershell\.\w+\s*:.*)$", r"\1//\2", text, flags=re.M)


def is_singleton(text: str) -> bool:
    return bool(re.search(r"^\s*pragma\s+Singleton", text, re.M))


def write_project(root: Path, files: dict[str, str | bytes]) -> None:
    """Lays the project out the way Quickshell sees it, with the qmldir files it would generate."""
    folders: dict[str, list[str]] = {}
    for path, data in files.items():
        target = (root / path).resolve()
        if not target.is_relative_to(root.resolve()):
            raise ValueError(f"{path} is outside the project")
        target.parent.mkdir(parents=True, exist_ok=True)
        if isinstance(data, bytes):
            target.write_bytes(data)
            continue
        target.write_text(for_preview(data) if path.endswith(".qml") else data, encoding="utf-8")
        name = path.rsplit("/", 1)[-1]
        if re.fullmatch(r"[A-Z]\w*\.qml", name):
            folder = path[: -len(name) - 1]
            folders.setdefault(folder, []).append(f"{'singleton ' if is_singleton(data) else ''}{name[:-4]} 1.0 {name}")
    for folder, rows in folders.items():
        module = ".".join(["qs", *filter(None, folder.split("/"))])
        (root / folder / "qmldir").write_text(f"module {module}\n" + "\n".join(rows) + "\n")


# ---- running it

def run(request: dict) -> dict:
    from PySide6.QtCore import Q_ARG, QEventLoop, QLocale, QMetaObject, QObject, QPoint, QPointF, QTimer, Qt, QUrl, Slot, qInstallMessageHandler
    from PySide6.QtGui import QColor, QDesktopServices, QFont, QGuiApplication
    from PySide6.QtQuick import QQuickView
    from PySide6.QtTest import QTest

    class Opener(QObject):
        def __init__(self, log: list[str]) -> None:
            super().__init__()
            self.log = log

        @Slot(QUrl)
        def open(self, url: QUrl) -> None:
            self.log.append(f"open {url.toString()}")

    problems: list[dict] = []
    console: list[str] = []
    commands: list[str] = []
    state = {"loaded": None, "failed": False}
    config = {
        "scope": "shell" if request.get("shell") else "file",
        "entry": request["entry"],
        "zoom": 1,
        "focus": True,
        "backdrop": request.get("background") or "#8a9296",
        "wallpaper": request.get("background") or "#5b6b73",
        "screenWidth": request.get("width") or 1280,
        "screenHeight": request.get("height") or 720,
        **(request.get("hardware") or {}),
    }
    changed: dict = {}

    with tempfile.TemporaryDirectory(prefix="quick-ricer-") as folder:
        root = Path(folder).resolve()
        for part in RUNTIME.iterdir():
            (root / part.name).symlink_to(part, target_is_directory=part.is_dir())
        if request.get("picture"):
            picture = root / ("picture" + Path(request["picture"]).suffix.lower())
            picture.symlink_to(request["picture"])
            config["picture"] = picture.name
        files = {p: base64.b64decode(d["base64"]) if isinstance(d, dict) else d for p, d in request["files"].items()}
        write_project(root / "qs", files)

        app = QGuiApplication.instance() or QGuiApplication([])
        app.setFont(QFont("Inter"))
        # The system's own locale takes day names from LC_ALL, where C has numbers instead. One made by name doesn't.
        known = QLocale().language() != QLocale.Language.C
        QLocale.setDefault(QLocale(QLocale().name() if known else "en_GB"))
        app.styleHints().setCursorFlashTime(0)

        def on_message(_kind, _context, text: str) -> None:
            ours = re.search(r"qr:(\[.*\])", text)
            if ours:
                kind, value = json.loads(ours[1])
                if kind == "loaded":
                    state["loaded"] = value
                elif kind == "failed":
                    state["failed"] = True
                elif kind == "command":
                    commands.append(" ".join(value))
                elif kind == "set":
                    changed[value[0]] = value[1]
                    config[value[0]] = value[1]
                    QTimer.singleShot(0, publish)
                return
            for row in text.split("\n"):
                row = row.strip().replace("file://", "").replace(f"{root}/", "")
                at = re.match(r"(.+?\.(?:qml|js)):(\d+)(?::(\d+))?:?\s*(.*)$", row)
                if at and at[1].startswith("qs/"):
                    item = {"file": at[1][3:], "line": int(at[2]), "column": int(at[3] or 1), "message": at[4].replace("qs/", "")}
                    if item not in problems:
                        problems.append(item)
                elif row and not re.match(r"(import|\})", row) and len(console) < 200:
                    console.append(re.sub(r"^(qml|js): ", "", row))

        # Links would open a real browser.
        opener = Opener(commands)
        for scheme in ("http", "https", "file", "mailto"):
            QDesktopServices.setUrlHandler(scheme, opener, "open")

        qInstallMessageHandler(on_message)
        view = QQuickView()
        view.setResizeMode(QQuickView.ResizeMode.SizeRootObjectToView)
        view.engine().addImportPath(str(root))

        def publish() -> None:
            view.rootContext().setContextProperty("config", dict(config))

        def wait(ms: int) -> None:
            loop = QEventLoop()
            QTimer.singleShot(ms, loop.quit)
            loop.exec()

        if request.get("transparent"):
            config["backdrop"] = config["wallpaper"] = "transparent"
            form = view.format()
            form.setAlphaBufferSize(8)
            view.setFormat(form)
            view.setColor(QColor(0, 0, 0, 0))
        publish()
        view.resize(config["screenWidth"] if request.get("shell") else 900, config["screenHeight"] if request.get("shell") else 700)
        # Qt can warn from another thread while it loads, and on_message needs Python's lock for that.
        # A direct call would hold the lock and wait forever, so the event loop makes the call.
        QMetaObject.invokeMethod(view, "setSource", Qt.ConnectionType.QueuedConnection, Q_ARG(QUrl, QUrl.fromLocalFile(str(root / HOST))))
        wait(1)
        view.setPosition(100, 100)  # the pointer rests at 0, 0 and would count as hovering
        view.show()
        view.requestActivate()
        wait(60)
        for error in view.errors():
            on_message(None, None, error.toString())
        size = [0, 0]
        pad = 0 if request.get("transparent") else 28
        loader = None

        def fit() -> None:
            """Makes the window as big as the widget, which can change size once it is laid out."""
            item = loader.property("item")
            size[:] = [round(item.property("implicitWidth") or item.width()), round(item.property("implicitHeight") or item.height())]
            view.resize(max(1, min(4000, size[0] + pad * 2)), max(1, min(4000, size[1] + pad * 2)))

        def settle() -> None:
            for _ in range(8):
                before = list(size)
                fit()
                wait(60)
                if size == before:
                    break

        if state["loaded"]:
            loader = next((i for i in walk(view.rootObject()) if i.objectName() == "loader"), None)
            if request.get("shell"):
                size = [config["screenWidth"], config["screenHeight"]]
            else:
                fit()
        wait(int(request.get("settle", 450)))
        if loader is not None and not request.get("shell"):
            settle()
            if size[0] < 1 or size[1] < 1:
                problems.append({"file": request["entry"], "line": 1, "column": 1, "message": "The root item has no implicitWidth or implicitHeight, so nothing shows."})

        pictures: list[dict] = []

        def shoot(label: str) -> None:
            image = view.grabWindow()
            if not image.isNull():
                name = os.path.join(request["out"], f"{len(pictures)}.{request.get('format', 'png')}")
                image.save(name, quality=88 if name.endswith("jpg") else -1)
                pictures.append({"label": label, "path": name, "width": view.width(), "height": view.height()})

        def point(step: dict) -> QPoint:
            # Positions are inside the widget, so they match its own coordinates.
            x, y = step.get("x"), step.get("y")
            if step.get("text"):
                want = step["text"].lower()
                target = next((i for i in walk(view.rootObject()) if want in str(i.property("text") or "").lower() and shown(i)), None)
                if target is None:
                    raise LookupError(f"No visible text matches {step['text']!r}.")
                middle = target.mapToScene(QPointF(target.width() / 2, target.height() / 2))
                return middle.toPoint()
            if x is None or y is None:
                raise LookupError("Give x and y, or the text to aim at.")
            return QPoint(round(x), round(y)) if request.get("shell") else QPoint(round(x) + pad, round(y) + pad)

        if state["loaded"]:
            if not request.get("steps") or request.get("shoot_first", True):
                shoot("start")
            for number, step in enumerate(request.get("steps") or [], 1):
                action = step.get("action", "")
                label = f"step {number}: {action}"
                try:
                    if action in ("click", "double_click", "right_click"):
                        at = point(step)
                        button = Qt.MouseButton.RightButton if action == "right_click" else Qt.MouseButton.LeftButton
                        QTest.mouseMove(view, at)
                        wait(30)
                        for _ in range(2 if action == "double_click" else 1):
                            QTest.mouseClick(view, button, Qt.KeyboardModifier.NoModifier, at)
                    elif action == "hold":
                        at = point(step)
                        QTest.mouseMove(view, at)
                        QTest.mousePress(view, Qt.MouseButton.LeftButton, Qt.KeyboardModifier.NoModifier, at)
                        wait(min(5000, int(step.get("ms", 800))))
                        QTest.mouseRelease(view, Qt.MouseButton.LeftButton, Qt.KeyboardModifier.NoModifier, at)
                    elif action == "hover":
                        QTest.mouseMove(view, point(step))
                    elif action == "drag":
                        start, stop = point(step), point({"x": step.get("to_x"), "y": step.get("to_y")})
                        QTest.mouseMove(view, start)
                        QTest.mousePress(view, Qt.MouseButton.LeftButton, Qt.KeyboardModifier.NoModifier, start)
                        for n in range(1, 9):
                            QTest.mouseMove(view, start + (stop - start) * n / 8)
                            wait(12)
                        QTest.mouseRelease(view, Qt.MouseButton.LeftButton, Qt.KeyboardModifier.NoModifier, stop)
                    elif action == "scroll":
                        from PySide6.QtGui import QWheelEvent

                        at = QPointF(point(step))
                        event = QWheelEvent(at, view.mapToGlobal(at), QPoint(0, 0), QPoint(0, int(step.get("amount", -1) * 120)), Qt.MouseButton.NoButton, Qt.KeyboardModifier.NoModifier, Qt.ScrollPhase.NoScrollPhase, False)
                        QGuiApplication.sendEvent(view, event)
                    elif action == "type":
                        view.requestActivate()
                        for letter in str(step.get("value", "")):
                            QTest.keyClick(view, letter)
                    elif action == "key":
                        view.requestActivate()
                        QTest.keyClick(view, getattr(Qt.Key, "Key_" + str(step.get("value", "")), Qt.Key.Key_unknown))
                    elif action == "hardware":
                        config.update(step.get("value") or {})
                        publish()
                    elif action != "wait":
                        raise LookupError(f"There is no action called {action!r}.")
                except LookupError as error:
                    problems.append({"file": "", "line": 0, "column": 0, "message": f"{label}: {error}"})
                    break
                wait(min(5000, int(step.get("ms", 350))) if action != "hold" else 350)
                if loader is not None and not request.get("shell"):
                    settle()
                shoot(label)

        texts = []
        if loader is not None:
            texts = [str(i.property("text")) for i in walk(loader) if i.property("text") and shown(i)][:80]
        qInstallMessageHandler(None)
        return {
            "loaded": bool(state["loaded"]) and not state["failed"],
            "size": size,
            "problems": problems,
            "console": console,
            "blocked_commands": commands,
            "hardware_changes": changed,
            "visible_text": texts,
            "pictures": pictures,
        }


def walk(item):
    stack = [item]
    while stack:
        node = stack.pop()
        yield node
        stack.extend(reversed(node.childItems()))


def shown(item) -> bool:
    while item is not None:
        if not item.isVisible() or item.opacity() < 0.05:
            return False
        item = item.parentItem()
    return True


def main() -> None:
    request = json.load(sys.stdin)
    os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
    os.environ.setdefault("QT_QUICK_BACKEND", "software")
    os.environ["QT_SCALE_FACTOR"] = str(request.get("scale", 2))
    os.environ.setdefault("LC_ALL", "C.UTF-8")
    try:
        answer = run(request)
    except Exception as error:  # the caller only sees stdout
        answer = {"error": f"{type(error).__name__}: {error}"}
    sys.stdout.write("\n" + json.dumps(answer) + "\n")
    sys.stdout.flush()
    os._exit(0)  # Qt can crash while tearing scenes down, and everything is already written


if __name__ == "__main__":
    main()

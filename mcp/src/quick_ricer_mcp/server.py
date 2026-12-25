"""An MCP server for designing, previewing and testing Quickshell widgets."""

from __future__ import annotations

import argparse
import base64
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Annotated, Any, Literal

from mcp.server import MCPServer
from mcp.server.mcpserver import Image
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import BaseModel, Field

from . import __version__, reference, shared

HERE = Path(__file__).resolve().parent
LIBRARY = shared("library", "library/widgets")
TEXT = {".qml", ".js", ".mjs", ".json", ".txt"}
BINARY = {".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif", ".ttf", ".otf"}
MOST = 32 * 1024 * 1024
IMPORT = re.compile(r"^\s*import\s+(Quickshell[\w.]*)", re.M)
NOTHING = {"hasBattery": False, "hasSpeakers": False, "hasPlayer": False, "hasWifi": False, "hasBluetooth": False, "hasWorkspaces": False, "trayIcons": False, "notifications": 0}

GUIDE = """\
How to build a Quickshell widget here

1. Look first: search_library for something close, get_widget to read it, module_reference for the exact names of the module you need.
2. Write one QML file whose root is a visual item (Rectangle or Item, not PanelWindow) with implicitWidth and implicitHeight.
   Give it `property color ground`, `ink` and `accent`, and use only those plus Qt.alpha() for shades, so it can be recolored.
3. preview it, and look at the picture. Fix what looks off: uneven padding, text that is cut, weak contrast, cramped rows.
4. preview again with steps, to see hover, clicks, scrolling and typing work.
5. check it. It loads the widget again with no battery, speakers, player or network, where most widgets break.
6. Put it in a window: a shell.qml with ShellRoot { PanelWindow { ... } }, then preview with shell=true.

Habits that make widgets work outside the preview
- Services can be missing. Write `player?.trackTitle ?? ""`, and hide what has nothing to show.
- Wrap PipeWire nodes in `PwObjectTracker { objects: [Pipewire.defaultAudioSink] }`, or their values stay empty.
- Players don't announce every position change. Call player.positionChanged() from a Timer while playing.
- Lists such as Mpris.players and SystemTray.items are models. Use `.values` to filter them in JavaScript.
- Files in the same folder see each other by name. Other folders are imported as `import qs.folder`.
- Animate with Behavior, 120 to 300 ms, and never on text that changes every second.

Design
- Pick one idea per widget and make it obvious. Size and weight should show what matters most.
- Keep padding even, and corner radii related: an inner radius is the outer one minus the gap.
- Body text at 13 px or larger. Keep a contrast of at least 4.5 to 1.
- Draw icons with Shape and PathSvg on a 20 px grid, with one stroke width throughout.
"""


class Step(BaseModel):
    """One thing to do to the widget. A picture is taken after each step."""

    action: Literal["click", "double_click", "right_click", "hold", "hover", "drag", "scroll", "type", "key", "hardware", "wait"]
    text: str | None = Field(None, description="Aim at the visible text that contains this, instead of giving x and y.")
    x: float | None = Field(None, description="Position inside the widget, or on the screen for a shell.")
    y: float | None = None
    to_x: float | None = Field(None, description="Where a drag ends.")
    to_y: float | None = None
    amount: float | None = Field(None, description="Scroll notches. Positive is up.")
    value: str | dict[str, Any] | None = Field(None, description="Text for type, a Qt key name such as Return or Down for key, or hardware values for hardware.")
    ms: int | None = Field(None, description="How long to wait afterwards, or how long to hold.")


Files = Annotated[dict[str, str] | None, Field(description="QML sources by path, such as {\"Clock.qml\": \"import QtQuick ...\"}.")]
Folder = Annotated[str | None, Field(description="A folder on this computer to load instead of, or underneath, `files`. Its .qml, .js and image files are read.")]
Entry = Annotated[str | None, Field(description="The file to load. Defaults to shell.qml, or to the only QML file.")]
Hardware = Annotated[dict[str, Any] | None, Field(description="Pretend hardware. Keys: battery 0-100, charging, volume 0-100, muted, playing, title, artist, workspace 1-5, wifi, wifiName, bluetooth, profile 0-2, cpu 0-100, memory 0-100, notifications 0-4, notifyTitle, notifyBody, notifyUrgent, sent (raise it to send one), hasBattery, hasSpeakers, hasPlayer, hasWifi, hasBluetooth, trayIcons.")]


def gather(files: dict[str, str] | None, folder: str | None, entry: str | None) -> tuple[dict[str, Any], str]:
    found: dict[str, Any] = {}
    if folder:
        root = Path(folder).expanduser().resolve()
        if not root.is_dir():
            raise ToolError(f"{folder} is not a folder.")
        total = 0
        for path in sorted(root.rglob("*")):
            name = path.relative_to(root).as_posix()
            if not path.is_file() or path.suffix.lower() not in TEXT | BINARY or any(p.startswith(".") or p == "node_modules" for p in name.split("/")):
                continue
            total += path.stat().st_size
            if total > MOST:
                raise ToolError(f"{folder} holds more than {MOST // 1024 // 1024} MB of QML and pictures. Give a smaller folder.")
            data = path.read_bytes()
            found[name] = data.decode("utf-8", "replace") if path.suffix.lower() in TEXT else {"base64": base64.b64encode(data).decode()}
    found |= files or {}
    qml = [p for p in found if p.endswith(".qml")]
    if not qml:
        raise ToolError("Give at least one QML file, in `files` or in a `folder`.")
    if entry is None:
        entry = "shell.qml" if "shell.qml" in found else qml[0] if len(qml) == 1 else None
    if entry is None:
        raise ToolError(f"Say which file is the entry: {', '.join(sorted(qml))}")
    if entry not in found:
        raise ToolError(f"There is no {entry} here. The QML files are: {', '.join(sorted(qml))}")
    return found, entry


def run(request: dict[str, Any], seconds: int = 60) -> tuple[dict[str, Any], list[bytes]]:
    with tempfile.TemporaryDirectory(prefix="quick-ricer-shots-") as out:
        try:
            done = subprocess.run([sys.executable, str(HERE / "sandbox.py")], input=json.dumps({**request, "out": out}), capture_output=True, text=True, timeout=seconds)
        except subprocess.TimeoutExpired:
            raise ToolError(f"The QML did not finish in {seconds} seconds. Look for an endless loop.") from None
        try:
            answer = json.loads(done.stdout.splitlines()[-1])
        except (IndexError, ValueError):
            raise ToolError(f"Qt crashed while loading this. {done.stderr.strip()[-600:]}") from None
        if "error" in answer:
            raise ToolError(answer["error"])
        return answer, [Path(p["path"]).read_bytes() for p in answer["pictures"]]


def unsupported(files: dict[str, Any]) -> list[str]:
    known = reference.modules()
    used = {m for p, text in files.items() if p.endswith(".qml") for m in IMPORT.findall(text)}
    return sorted(used - set(known))


def summary(answer: dict[str, Any]) -> dict[str, Any]:
    kept = {k: v for k, v in answer.items() if k != "pictures" and v not in ([], {})}
    return kept


LOOKS = ToolAnnotations(read_only_hint=True, open_world_hint=False)
WRITES = ToolAnnotations(read_only_hint=False, destructive_hint=False, open_world_hint=False)

mcp = MCPServer("quick-ricer", version=__version__, instructions="Design, preview and test Quickshell (QML) widgets and shells for Linux desktops. Call design_guide before writing a first widget. Always look at a preview before calling a widget done. Nothing run here touches the real desktop: commands are recorded, not run.")


@mcp.tool(annotations=LOOKS, structured_output=False)
def design_guide() -> str:
    """How to build a widget that looks right and works outside the preview. Read it before writing the first one."""
    return GUIDE


@mcp.tool(annotations=LOOKS, structured_output=False)
def preview(files: Files = None, folder: Folder = None, entry: Entry = None, shell: Annotated[bool | None, Field(description="Show the entry as a whole screen. Defaults to true for shell.qml.")] = None, steps: Annotated[list[Step] | None, Field(description="Things to do, one after another.", max_length=12)] = None, hardware: Hardware = None, wallpaper: Annotated[str | None, Field(description="A picture on this computer to put behind it, or a color such as #20303a.")] = None, width: Annotated[int, Field(ge=320, le=3840)] = 1280, height: Annotated[int, Field(ge=240, le=2160)] = 720) -> list[Any]:
    """Runs QML with pretend hardware and returns pictures of it, with any errors, console output, visible text and the commands it tried to run.

    Use steps to click, hover, scroll, drag, type or change hardware. There is one picture at the start and one after each step."""
    sources, start = gather(files, folder, entry)
    whole = start == "shell.qml" if shell is None else shell
    request: dict[str, Any] = {"files": sources, "entry": start, "shell": whole, "hardware": dict(hardware or {}), "width": width, "height": height, "scale": 1 if whole else 2, "steps": [s.model_dump(exclude_none=True) for s in steps or []]}
    if wallpaper and re.fullmatch(r"#[0-9a-fA-F]{6}", wallpaper):
        request["background"] = wallpaper
    elif wallpaper:
        picture = Path(wallpaper).expanduser().resolve()
        if not picture.is_file():
            raise ToolError(f"There is no picture at {wallpaper}.")
        request |= {"picture": str(picture), "format": "jpg"}  # photographs are far smaller this way
    answer, pictures = run(request)
    result: dict[str, Any] = summary(answer)
    if missing := unsupported(sources):
        result["modules_without_stand_in"] = missing
    result["pictures"] = [p["label"] for p in answer["pictures"]]
    return [json.dumps(result, indent=1, ensure_ascii=False), *(Image(data=p, format="jpeg" if "picture" in request else "png") for p in pictures)]


@mcp.tool(annotations=LOOKS, structured_output=False)
def check(files: Files = None, folder: Folder = None, entry: Entry = None, shell: bool | None = None) -> dict[str, Any]:
    """Tests QML without pictures: loads it with normal hardware, with a low battery and long titles, and with nothing connected. Lists every problem it finds."""
    sources, start = gather(files, folder, entry)
    whole = start == "shell.qml" if shell is None else shell
    situations = {
        "normal": {},
        "low battery, long titles, muted": {"battery": 4, "muted": True, "title": "A very long track title that keeps going well past the edge", "artist": "An artist with an equally long name", "wifi": False},
        "nothing connected": NOTHING,
    }
    problems: list[str] = []
    commands: set[str] = set()
    size = None
    # Each one is its own process that mostly waits, so they go side by side.
    with ThreadPoolExecutor(len(situations)) as pool:
        answers = list(pool.map(lambda hardware: run({"files": sources, "entry": start, "shell": whole, "hardware": hardware, "scale": 1})[0], situations.values()))
    for (name, hardware), answer in zip(situations.items(), answers):
        commands |= set(answer["blocked_commands"])
        size = size or answer["size"]
        for p in answer["problems"]:
            if hardware is NOTHING and "implicitWidth" in p["message"]:
                continue  # hiding itself is the right thing to do then
            problems.append(f"{name}: {p['file']}:{p['line']}: {p['message']}")
        if not answer["loaded"] and not answer["problems"]:
            problems.append(f"{name}: it did not load. {' '.join(answer['console'][:3])}")
    advice = []
    text = str(sources[start])
    if not whole:
        advice += [f"Add `property color {c}` so people can recolor it." for c in ("ground", "ink", "accent") if not re.search(rf"property color {c}\b", text)]
        if re.match(r"(?s).*?^\s*(PanelWindow|FloatingWindow|ShellRoot)\s*\{", text, re.M):
            advice.append("The root is a window. Use a visual item as the root, so it can go inside any bar or panel.")
    if missing := unsupported(sources):
        problems.append(f"No stand-in for {', '.join(missing)}, so this can't be tested here.")
    return {"passed": not problems, "problems": problems, "size": size, "commands_it_ran": sorted(commands), "advice": advice}


@mcp.tool(annotations=LOOKS, structured_output=False)
def module_reference(module: Annotated[str | None, Field(description="Such as Quickshell.Services.Mpris. Leave it out for the list of modules.")] = None) -> str:
    """The exact types, properties, signals and functions of the Quickshell modules that can be previewed."""
    known = reference.modules()
    if module is None:
        return "\n".join(f"{name}: {', '.join(types)}" for name, types in known.items())
    if module not in known:
        raise ToolError(f"There is no stand-in for {module}. These exist: {', '.join(known)}")
    return "\n\n".join(reference.describe(module, t) for t in known[module])


def manifests() -> list[dict[str, Any]]:
    return [json.loads(p.read_text()) for p in sorted(LIBRARY.glob("*/widget.json"))]


@mcp.tool(annotations=LOOKS, structured_output=False)
def search_library(query: str = "") -> list[dict[str, Any]]:
    """Ready-made widgets that can be used as they are or as a starting point. An empty query lists all of them."""
    words = query.lower().split()
    return [{k: w[k] for k in ("id", "name", "kind", "description", "modules")} for w in manifests() if all(any(word in str(w[k]).lower() for k in ("id", "name", "kind", "description", "tags", "modules")) for word in words)]


@mcp.tool(annotations=LOOKS, structured_output=False)
def get_widget(id: str) -> list[Any]:
    """The code and a picture of one library widget."""
    meta = next((w for w in manifests() if w["id"] == id), None)
    if meta is None:
        raise ToolError(f"There is no widget called {id}. search_library lists them.")
    folder = LIBRARY / id
    credit = f"// {meta['entry']} by {meta['author']}, {meta['license']} license"
    return [f"{credit}\n{(folder / meta['entry']).read_text()}", Image(data=(folder / "preview.png").read_bytes(), format="png")]


def add_config_tools(root: Path) -> None:
    """Reading and writing the person's own config. Only offered when they pass --config."""

    def inside(path: str) -> Path:
        target = (root / path).resolve()
        if not target.is_relative_to(root):
            raise ToolError(f"{path} is outside {root}.")
        if target.suffix.lower() not in TEXT:
            raise ToolError("Only .qml, .js, .json and .txt files can be opened here.")
        return target

    @mcp.tool(annotations=LOOKS, structured_output=False)
    def list_config() -> list[str]:
        """The files of the person's Quickshell config."""
        return [p.relative_to(root).as_posix() for p in sorted(root.rglob("*")) if p.is_file() and p.suffix.lower() in TEXT and not any(x.startswith(".") for x in p.relative_to(root).parts)]

    @mcp.tool(annotations=LOOKS, structured_output=False)
    def read_config(path: str) -> str:
        """Reads one file of the person's Quickshell config."""
        target = inside(path)
        if not target.is_file():
            raise ToolError(f"There is no {path}. list_config shows what exists.")
        return target.read_text(encoding="utf-8")

    @mcp.tool(annotations=WRITES, structured_output=False)
    def write_config(path: str, content: str) -> str:
        """Writes one file of the person's Quickshell config. A running Quickshell reloads by itself, so preview the change first and tell the person what will change. The old version is kept in .quick-ricer-backups."""
        target = inside(path)
        if len(content) > 1_000_000:
            raise ToolError("That is too large for a config file.")
        kept = ""
        if target.exists():
            backup = root / ".quick-ricer-backups" / time.strftime("%Y%m%d-%H%M%S") / path
            backup.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(target, backup)
            kept = f" The old version is in {backup.relative_to(root)}."
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
        return f"Wrote {path}.{kept}"


@mcp.prompt()
def design_widget(idea: str) -> str:
    """Design a new widget from an idea."""
    return f"Design a Quickshell widget: {idea}\n\nRead design_guide first. Preview it, look at the pictures, improve it at least once, test the interactions with steps, and run check before you show me the result."


def main() -> None:
    parser = argparse.ArgumentParser(prog="quick-ricer-mcp", description=__doc__)
    parser.add_argument("--config", metavar="FOLDER", help="let the agent read and change this Quickshell config, for example ~/.config/quickshell")
    options = parser.parse_args()
    if options.config:
        root = Path(options.config).expanduser().resolve()
        if not root.is_dir():
            parser.error(f"{root} is not a folder")
        add_config_tools(root)
    mcp.run()


if __name__ == "__main__":
    main()

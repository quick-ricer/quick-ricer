"""What the stand-ins offer, read from the stand-ins themselves so it can't fall out of date."""

from __future__ import annotations

import re
from functools import cache

from . import shared

RUNTIME = shared("runtime", "runtime") / "Quickshell"
HIDDEN = {"Bridge", "Machine", "WindowEdges", "WindowMargins"}
INTERNAL = {"wide", "tall", "bar", "above", "below", "content", "player", "adapter", "headphones", "keyboard", "phone", "wifi", "current", "second", "third", "fourth", "radio", "joined", "shared", "sink", "source", "focusedName", "usingLua", "tracker", "component", "regions", "actions_"}
# Names the preview changes, or that plain QML can't declare.
NOTES = {
    "PanelWindow": "Set anchors like `anchors { top: true; left: true; right: true }`. Size with implicitHeight and implicitWidth.",
    "HyprlandWorkspace": "The real one also has a numeric `id`. The preview can't show it, so use `name` where you can.",
    "Notification": "The real one also has a numeric `id`. Set `tracked = true` in onNotification to keep it.",
    "FileView": "The preview knows /proc/stat, /proc/meminfo, /proc/loadavg, /proc/uptime and temperature files. Read with text() in onLoaded, and call reload() to read again.",
    "Process": "Never runs in the preview: it reports the command and exits with code 1.",
}


@cache
def modules() -> dict[str, list[str]]:
    """Every module with a stand-in, and the types in it."""
    found = {}
    for listing in sorted(RUNTIME.rglob("qmldir")):
        text = listing.read_text()
        name = re.search(r"^module (\S+)", text, re.M)[1]
        types = re.findall(r"^(?:singleton )?([A-Z]\w*) 1\.0 ", text, re.M)
        found[name] = [t for t in types if t not in HIDDEN]
    return found


def _file(module: str, type_name: str) -> Path:
    return RUNTIME.joinpath(*module.split(".")[1:], f"{type_name}.qml")


def describe(module: str, type_name: str) -> str:
    text = _file(module, type_name).read_text()
    flat = _top_level(text)
    kind = " (singleton)" if "pragma Singleton" in text else ""
    lines = [f"{type_name}{kind}"]
    if type_name in NOTES:
        lines.append(f"  {NOTES[type_name]}")
    enum = re.search(r"enum \w+ \{([^}]*)\}", text)
    if enum:
        lines.append("  values: " + ", ".join(f"{type_name}.{v.split('=')[0].strip()}" for v in enum[1].split(",")))
    for m in re.finditer(r"^    ((?:readonly |default |required )*)property (?:list<)?([\w.]+)>? (\w+)", flat, re.M):
        if m[3] in INTERNAL or m[3].startswith(("want", "made", "maker", "ticker", "last", "seen", "sent", "hub", "server", "owner", "edges", "actionMaker")) or m[2] == "Component":
            continue
        shown = {"ObjectModel": "list (use .values)", "alias": "alias", "var": "var"}.get(m[2], m[2])
        lines.append(f"  {m[3]}: {shown}{' [read only]' if 'readonly' in m[1] else ''}")
    if type_name == "PanelWindow":
        lines.append("  anchors: left, right, top, bottom (bool)")
    for m in re.finditer(r"^    signal (\w+)(\([^)]*\))?", flat, re.M):
        lines.append(f"  signal {m[1]}{m[2] or '()'}")
    for m in re.finditer(r"^    function (\w+)\(([^)]*)\)", flat, re.M):
        if m[1] not in ("track", "deliver", "announce", "finish", "read", "refill", "signal_"):
            lines.append(f"  {m[1]}({m[2]})")
    return "\n".join(lines)


def _top_level(text: str) -> str:
    """Only the lines that belong to the root object."""
    out, depth = [], 0
    for row in text.split("\n"):
        code = re.sub(r'"(?:[^"\\]|\\.)*"|//.*$', '""', row)
        if depth <= 1:
            out.append(row)
        depth += code.count("{") - code.count("}")
    return "\n".join(out)

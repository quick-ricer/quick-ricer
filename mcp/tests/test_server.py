"""Talks to the server the way an agent does: over stdio, as a separate process."""

import json
import sys

import pytest
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

pytestmark = pytest.mark.anyio

COUNTER = """import QtQuick
import Quickshell

Rectangle {
    id: root
    property color ground: "#1b2024"
    property color ink: "#eeeeee"
    property color accent: "#e3a857"
    property int count: 0
    implicitWidth: 160
    implicitHeight: 48
    color: ground
    Text { anchors.centerIn: parent; text: "Count " + root.count; color: root.ink; font.pixelSize: 16 }
    TapHandler { onTapped: { root.count++; Quickshell.execDetached(["notify-send", "hi"]); Qt.openUrlExternally("https://example.com"); } }
}
"""


@pytest.fixture
def anyio_backend():
    return "asyncio"


async def call(name, arguments=None, *flags):
    server = StdioServerParameters(command=sys.executable, args=["-m", "quick_ricer_mcp.server", *flags])
    async with stdio_client(server) as (read, write), ClientSession(read, write) as session:
        await session.initialize()
        return await session.call_tool(name, arguments or {})


def text(result):
    return "\n".join(c.text for c in result.content if c.type == "text")


def pictures(result):
    return [c for c in result.content if c.type == "image"]


async def test_preview_clicks_and_blocks_commands():
    result = await call("preview", {"files": {"Counter.qml": COUNTER}, "steps": [{"action": "click", "text": "Count"}, {"action": "click", "x": 20, "y": 20}]})
    assert not result.is_error, text(result)
    answer = json.loads(text(result))
    assert answer["size"] == [160, 48]
    assert answer["visible_text"] == ["Count 2"]
    assert answer["blocked_commands"] == ["notify-send hi", "open https://example.com"] * 2
    assert "problems" not in answer
    assert len(pictures(result)) == 3
    assert len({p.data for p in pictures(result)}) == 3


async def test_preview_reports_the_line():
    result = await call("preview", {"files": {"Bad.qml": "import QtQuick\n\nItem {\n    widht: 3\n}\n"}})
    answer = json.loads(text(result))
    assert not answer["loaded"]
    assert answer["problems"][0]["line"] == 4


async def test_warning_from_the_loading_thread():
    """Qt reports this one from another thread, which used to hang the preview until it was stopped."""
    result = await call("preview", {"files": {"Bad.qml": "import QtQuick\n\nItem {\n    property real left: 3\n}\n"}})
    answer = json.loads(text(result))
    assert not answer["loaded"]
    assert answer["problems"][0]["line"] == 4


async def test_shell_with_folders():
    files = {
        "shell.qml": 'import Quickshell\nimport QtQuick\nimport qs.widgets\nShellRoot { PanelWindow { anchors { top: true; left: true; right: true } implicitHeight: 40; color: Theme.back; Counter { anchors.centerIn: parent } } }',
        "widgets/Counter.qml": COUNTER,
        "widgets/Theme.qml": 'pragma Singleton\nimport Quickshell\nimport QtQuick\nSingleton { readonly property color back: "#203040" }',
    }
    result = await call("preview", {"files": files})
    answer = json.loads(text(result))
    assert answer["loaded"] and "problems" not in answer, answer
    assert answer["size"] == [1280, 720]


async def test_check_finds_missing_hardware():
    fragile = COUNTER.replace("import Quickshell\n", "import Quickshell\nimport Quickshell.Services.Mpris\n").replace('"Count " + root.count', "Mpris.players.values[0].trackTitle")
    good = json.loads(text(await call("check", {"files": {"Counter.qml": COUNTER}})))
    assert good["passed"] and not good["advice"], good
    bad = json.loads(text(await call("check", {"files": {"Counter.qml": fragile}})))
    assert not bad["passed"]
    assert all(p.startswith("nothing connected") for p in bad["problems"]), bad


async def test_endless_loop_is_stopped(monkeypatch):
    from quick_ricer_mcp import server

    with pytest.raises(server.ToolError, match="endless loop"):
        server.run({"files": {"A.qml": "import QtQuick\nItem { Component.onCompleted: { while (true) {} } }"}, "entry": "A.qml"}, seconds=5)


async def test_every_library_widget_can_be_read_and_checked():
    from quick_ricer_mcp import server

    for widget in server.manifests():
        code = (server.LIBRARY / widget["id"] / widget["entry"]).read_text()
        answer = server.check({widget["entry"]: code})
        assert answer["passed"], (widget["id"], answer["problems"])


async def test_reference_covers_every_type():
    from quick_ricer_mcp import reference

    assert "Mpris" in reference.modules()["Quickshell.Services.Mpris"]
    for module, types in reference.modules().items():
        for name in types:
            assert reference.describe(module, name).startswith(name)
    assert "trackTitle: string" in reference.describe("Quickshell.Services.Mpris", "MprisPlayer")


async def test_config_tools_need_permission_and_stay_inside(tmp_path):
    assert (await call("list_config")).is_error
    (tmp_path / "shell.qml").write_text("old")
    flags = ("--config", str(tmp_path))
    done = await call("write_config", {"path": "shell.qml", "content": "new"}, *flags)
    assert not done.is_error and (tmp_path / "shell.qml").read_text() == "new"
    assert next((tmp_path / ".quick-ricer-backups").rglob("shell.qml")).read_text() == "old"
    assert (await call("write_config", {"path": "../out.qml", "content": "x"}, *flags)).is_error
    assert (await call("write_config", {"path": "run.sh", "content": "x"}, *flags)).is_error
    assert not (tmp_path.parent / "out.qml").exists()

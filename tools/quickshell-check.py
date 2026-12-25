"""Runs the library's widgets in real Quickshell, away from the desktop you are using.

  python quickshell-check.py [--out FOLDER] [widget ...]

Needs quickshell, kwin_wayland, dbus-run-session, and Python's dbus and gi modules.

An invisible KWin runs on its own session bus with a pretend music player, tray and notifications.
Battery, network, Bluetooth and sound are this computer's own. They are read and never changed.
systemctl and loginctl are replaced by scripts that only write down what they were asked.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WIDGETS = ROOT / "library/widgets"
README = "readme-example"

# Warnings about the bare session this runs in, not about the widget.
OURS = re.compile(r"Could not find color scheme|QSettings::value: Empty key|Failed to register with host portal")

# What to read from each widget, and what to set before the second picture.
READ = {
    "app-dock": "({ apps: w.entries.map(e => e.name) })",
    "battery-runway": "({ percent: w.percent, remaining: w.remaining, visible: w.visible })",
    "buds-pill": "({ device: w.device !== null })",
    "device-shelf": "({ on: w.on, devices: w.devices.length })",
    "dot-battery": "({ percent: w.percent, lit: w.lit })",
    "dot-clock": "({ shown: w.shown })",
    "dot-date": "({ day: w.day, weekday: w.weekday })",
    "dot-graph": "({ samples: w.history.length, now: w.now })",
    "dot-ticker": "({ words: w.words, columns: w.strip.length })",
    "dot-toggles": "({ wifi: w.wifi !== null, network: w.network !== '', bluetooth: w.adapter?.enabled, volume: w.audio?.volume })",
    "light-strips": "({ battery: w.battery?.percentage, volume: w.audio?.volume })",
    "mic-light": "({ found: w.audio !== null, live: w.live })",
    "mode-switch": "({ modes: w.modes.length, chosen: w.chosen })",
    "moon-card": "({ name: w.name, lit: w.lit })",
    "network-list": "({ networks: w.networks.length, on: w.on })",
    "one-hand": "({ hour: w.hour })",
    "signal-stairs": "({ steps: w.steps, on: w.on })",
    "tape-clock": "({ hour: w.hour })",
    "timer-dial": "({ remaining: w.remaining, running: w.running })",
    "track-toast": "({ title: w.title, shown: w.shown })",
    "twin-bars": "({ processor: w.processor, memory: w.memory })",
    "world-clocks": "({ utc: w.utc })",
    "year-dots": "({ today: w.today, length: w.length })",
    "battery-pill": "({ percent: w.percent, charging: w.charging, visible: w.visible })",
    "clock-card": "({ starts: w.starts })",
    "day-arc": "({ hour: w.hour, day: w.day })",
    "launcher": "({ apps: w.results.length, first: w.results[0]?.name, search: w.find('fi').slice(0, 3).map(e => e.name) })",
    "level-pill": "({ level: w.level, muted: w.muted, found: w.audio !== null })",
    "load-meter": "({ processor: w.processor, memory: w.memory, samples: w.history.length })",
    "media-card": "({ title: w.player?.trackTitle, playing: w.playing, position: w.player?.position, length: w.player?.length })",
    "month-card": "({ weeks: w.weeks, days: w.days })",
    "notification-stack": "({ count: w.list.length, names: w.list.map(n => n.summary), heights: w.heights })",
    "pocket-pill": "({ title: w.player?.trackTitle, volume: w.audio?.volume, battery: w.battery?.percentage })",
    "power-menu": "({})",
    "quick-tiles": "({ wifi: w.wifi !== null, network: w.network !== '', bluetooth: w.adapter?.enabled, volume: w.audio?.volume })",
    "spoken-clock": "({ lead: w.lead, hour: w.hour })",
    "status-beads": "({ network: w.network !== '', volume: w.audio?.volume, battery: w.battery?.percentage })",
    "track-pill": "({ title: w.player?.trackTitle, progress: w.progress })",
    "tray-drawer": "({ visible: w.visible, wide: w.width })",
    "volume-slider": "({ volume: w.volume, muted: w.muted })",
    "workspace-track": "({ spaces: w.spaces.length })",
}
THEN = {
    "timer-dial": "w.toggle()",
    "month-card": "w.away = 1",
    "pocket-pill": "w.pinned = true",
    "power-menu": "w.lock()",
    "tray-drawer": "w.open = true",
}

SHELL = """import QtQuick
import Quickshell

ShellRoot {
    PanelWindow {
        id: panel
        anchors { top: true; left: true }
        implicitWidth: Math.max(1, w.implicitWidth)
        implicitHeight: Math.max(1, w.implicitHeight)
        exclusionMode: ExclusionMode.Ignore
        color: "transparent"

        %(type)s { id: w }

        function report(step: string): void {
            console.log("QR" + JSON.stringify({ step, size: [w.implicitWidth, w.implicitHeight], read: %(read)s }));
            if (w.width > 0 && w.height > 0 && w.visible)
                w.grabToImage(r => r.saveToFile("%(out)s-" + step + ".png"), Qt.size(w.width * 2, w.height * 2));
        }
        Timer { running: true; interval: 3500; onTriggered: { panel.report("start"); %(then)s; } }
        Timer { running: true; interval: 6500; onTriggered: panel.report("later") }
        Timer { running: true; interval: 7500; onTriggered: Qt.quit() }
    }
}
"""

BUS = """<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=%s</listen><auth>EXTERNAL</auth>
<policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
"""


def pretend() -> None:
    """A music player, two tray items, and three notifications once something listens for them."""
    import dbus
    import dbus.mainloop.glib
    import dbus.service
    from gi.repository import GLib

    dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
    began = time.time()
    PLAYER, PROPS = "org.mpris.MediaPlayer2.Player", "org.freedesktop.DBus.Properties"

    class Thing(dbus.service.Object):
        def values(self, interface):
            return {}

        @dbus.service.method(PROPS, in_signature="ss", out_signature="v")
        def Get(self, interface, name):
            return self.values(interface)[name]

        @dbus.service.method(PROPS, in_signature="s", out_signature="a{sv}")
        def GetAll(self, interface):
            return self.values(interface)

        @dbus.service.signal(PROPS, signature="sa{sv}as")
        def PropertiesChanged(self, interface, changed, gone):
            pass

    class Music(Thing):
        def values(self, interface):
            if interface != PLAYER:
                return {"Identity": "Pretend player", "DesktopEntry": "", "CanQuit": False, "CanRaise": False, "HasTrackList": False,
                        "SupportedUriSchemes": dbus.Array([], "s"), "SupportedMimeTypes": dbus.Array([], "s")}
            return {
                "PlaybackStatus": "Playing", "Rate": 1.0, "MinimumRate": 1.0, "MaximumRate": 1.0, "Volume": 1.0,
                "Position": dbus.Int64((60 + time.time() - began) * 1e6),
                "Metadata": dbus.Dictionary({"mpris:trackid": dbus.ObjectPath("/track/1"), "mpris:length": dbus.Int64(240e6),
                                             "xesam:title": "Test track", "xesam:artist": dbus.Array(["Test artist"], "s")}, "sv"),
                **{can: True for can in ("CanControl", "CanPlay", "CanPause", "CanGoNext", "CanGoPrevious", "CanSeek")},
            }

    class Tray(Thing):
        def __init__(self, bus, path, name, icon, status):
            super().__init__(bus, path)
            self.name, self.icon, self.status = name, icon, status

        def values(self, interface):
            none = dbus.Array([], "(iiay)")
            return {"Id": self.name, "Title": self.name, "Category": "ApplicationStatus", "Status": self.status, "IconName": self.icon,
                    "IconPixmap": none, "OverlayIconName": "", "OverlayIconPixmap": none, "AttentionIconName": self.icon,
                    "AttentionIconPixmap": none, "AttentionMovieName": "", "ItemIsMenu": False, "WindowId": 0,
                    "ToolTip": dbus.Struct(("", none, self.name, ""), signature="sa(iiay)ss")}

    bus = dbus.SessionBus()
    keep = [Music(bus, "/org/mpris/MediaPlayer2"), dbus.service.BusName("org.mpris.MediaPlayer2.pretend", bus)]
    buses = []
    for name, icon, status in (("files", "folder", "Active"), ("chat", "mail-unread", "NeedsAttention")):
        own = dbus.bus.BusConnection(os.environ["DBUS_SESSION_BUS_ADDRESS"])
        buses.append(own)
        keep.append(Tray(own, "/StatusNotifierItem", name, icon, status))

    def watcher(owner):
        for own in buses if owner else []:
            own.get_object("org.kde.StatusNotifierWatcher", "/StatusNotifierWatcher").RegisterStatusNotifierItem(
                own.get_unique_name(), dbus_interface="org.kde.StatusNotifierWatcher", reply_handler=lambda: None, error_handler=print)

    def notify(owner):
        if owner:
            GLib.timeout_add(800, send)

    def send():
        server = dbus.Interface(bus.get_object("org.freedesktop.Notifications", "/org/freedesktop/Notifications"), "org.freedesktop.Notifications")
        for app, title, body, actions, urgency in (
            ("Mail", "First", "", [], 1),
            ("Calendar", "Second", "A longer line of text that has to wrap onto a second row of the card.", [], 1),
            ("Chat", "Third", "Can you look at this?", ["yes", "Reply", "no", "Later"], 1),
        ):
            server.Notify(app, 0, "", title, body, dbus.Array(actions, "s"), {"urgency": dbus.Byte(urgency)}, 0, reply_handler=lambda n: None, error_handler=print)
        return False

    bus.watch_name_owner("org.kde.StatusNotifierWatcher", watcher)
    bus.watch_name_owner("org.freedesktop.Notifications", notify)
    keep.append(bus)
    GLib.MainLoop().run()


def one(name: str, work: Path, out: Path) -> dict:
    """Runs one widget as its own Quickshell config."""
    folder = work / "configs" / name
    folder.mkdir(parents=True)
    if name == README:
        shutil.copy(WIDGETS / "battery-pill/BatteryPill.qml", folder)
        text = re.search(r"```qml\n(.*?)```", (ROOT / "library/README.md").read_text(), re.S)[1]
        (folder / "shell.qml").write_text(text)
    else:
        entry = json.loads((WIDGETS / name / "widget.json").read_text())["entry"]
        for file in (WIDGETS / name).glob("*.qml"):
            shutil.copy(file, folder)
        (folder / "shell.qml").write_text(SHELL % {"type": entry[:-4], "read": READ.get(name, "({})"), "then": THEN.get(name, ""), "out": out / name})
    run = subprocess.Popen(["quickshell", "--no-color", "-p", str(folder)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    try:
        text = run.communicate(timeout=5 if name == README else 20)[0]
    except subprocess.TimeoutExpired:
        run.terminate()
        text = run.communicate()[0] + ("" if name == README else "\nERROR: did not finish")
    (out / f"{name}.log").write_text(text)
    steps = [json.loads(line.split("QR", 1)[1]) for line in text.splitlines() if "QR{" in line]
    problems = [line.strip() for line in text.splitlines() if re.search(r"\b(WARN|ERROR|CRITICAL|FATAL)\b", line) and not OURS.search(line)]
    if name != README and len(steps) < 2:
        problems.append("did not get as far as both pictures")
    if "Configuration Loaded" not in text:
        problems.append("the configuration did not load")
    return {"name": name, "steps": steps, "problems": problems, "exit": run.returncode}


def inside(work: Path, out: Path, names: list[str]) -> None:
    """Runs inside the invisible KWin."""
    os.environ["QT_QPA_PLATFORM"] = "wayland"
    for tool in ("systemctl", "loginctl"):
        if Path(shutil.which(tool) or "").parent != work / "bin":
            sys.exit(f"{tool} is not the stand-in, stopping")
    helper = subprocess.Popen([sys.executable, __file__, "--pretend"])
    time.sleep(1)
    try:
        with ThreadPoolExecutor(10) as pool:
            done = list(pool.map(lambda n: one(n, work, out), names))
    finally:
        helper.terminate()
    calls = work / "calls"
    (out / "result.json").write_text(json.dumps({"widgets": done, "commands": calls.read_text().splitlines() if calls.exists() else []}, indent=1))


def main(argv: list[str]) -> None:
    out = Path(argv[argv.index("--out") + 1]).resolve() if "--out" in argv else Path(tempfile.mkdtemp(prefix="quickshell-check-"))
    names = [a for i, a in enumerate(argv) if a != "--out" and (i == 0 or argv[i - 1] != "--out")]
    names = names or [*sorted(p.name for p in WIDGETS.iterdir() if p.is_dir()), README]
    out.mkdir(parents=True, exist_ok=True)
    (out / "result.json").unlink(missing_ok=True)
    with tempfile.TemporaryDirectory(prefix="qr-") as folder:
        work = Path(folder)
        for part in ("run", "bin", "config", "cache", "state", "data"):
            (work / part).mkdir(mode=0o700)
        for tool in ("systemctl", "loginctl"):
            (work / "bin" / tool).write_text(f'#!/bin/sh\necho "{tool} $*" >> "{work}/calls"\n')
            (work / "bin" / tool).chmod(0o755)
        (work / "bus.conf").write_text(BUS % (work / "run"))
        sound = Path(os.environ["XDG_RUNTIME_DIR"]) / "pipewire-0"
        if sound.exists():
            (work / "run/pipewire-0").symlink_to(sound)
        env = {k: v for k, v in os.environ.items() if k not in ("WAYLAND_DISPLAY", "DISPLAY", "QT_QPA_PLATFORM", "DBUS_SESSION_BUS_ADDRESS", "HYPRLAND_INSTANCE_SIGNATURE")}
        env.update(PATH=f"{work}/bin:{env['PATH']}", XDG_RUNTIME_DIR=f"{work}/run", XDG_CONFIG_HOME=f"{work}/config", XDG_CACHE_HOME=f"{work}/cache",
                   XDG_STATE_HOME=f"{work}/state", XDG_DATA_HOME=f"{work}/data")
        script = work / "inside.sh"
        script.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{Path(__file__).resolve()}" --inside "{work}" "{out}" {" ".join(names)} > "{out}/inside.log" 2>&1\n')
        script.chmod(0o755)
        with open(out / "kwin.log", "w") as log:
            try:
                subprocess.run(["dbus-run-session", "--config-file", str(work / "bus.conf"), "--", "kwin_wayland", "--virtual", "--width", "1600", "--height", "1000", "--socket", "wayland-qr",
                                "--no-lockscreen", "--no-global-shortcuts", "--no-kactivities", "--exit-with-session", str(script)], env=env, stdout=log, stderr=log, timeout=150)
            except subprocess.TimeoutExpired:
                print("KWin did not finish in time")
    if not (out / "result.json").exists():
        sys.exit(f"Nothing ran. See {out}/kwin.log and {out}/inside.log")
    result = json.loads((out / "result.json").read_text())
    for w in result["widgets"]:
        print("FAIL" if w["problems"] else "ok  ", w["name"], *(json.dumps(s["read"]) for s in w["steps"]))
        for problem in dict.fromkeys(w["problems"]):
            print("      ", problem)
    print("Commands asked for:", result["commands"] or "none")
    print("Pictures and logs:", out)
    sys.exit(any(w["problems"] for w in result["widgets"]))


if __name__ == "__main__":
    if sys.argv[1:2] == ["--pretend"]:
        pretend()
    elif sys.argv[1:2] == ["--inside"]:
        inside(Path(sys.argv[2]), Path(sys.argv[3]), sys.argv[4:])
    else:
        main(sys.argv[1:])

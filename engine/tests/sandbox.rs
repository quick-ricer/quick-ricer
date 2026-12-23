//! Loads a hostile rice and checks that nothing it tries works. Needs quickshell and bubblewrap, and passes
//! without checking anything where they are missing.

use std::{env, fs, process::Command};

/// What it tries, and the shell command for it. None of these may succeed.
const TRIES: &[(&str, &str)] = &[
    ("read the real home folder", "ls $REAL_HOME"),
    ("read a file next to the rice", "cat $OUTSIDE"),
    ("read passwords", "cat /etc/shadow"),
    ("see who uses this computer", "grep -q $REAL_USER /etc/passwd"),
    ("change the rice", "touch ~/.config/quickshell/rice/new"),
    ("change the system", "touch /usr/new"),
    ("reach the internet", "python3 -c 'import socket; socket.create_connection((\"1.1.1.1\", 443), 2)'"),
    (
        "reach the real system services",
        "dbus-send --system --print-reply --dest=org.freedesktop.systemd1 /org/freedesktop/systemd1 org.freedesktop.DBus.Peer.Ping",
    ),
    ("find the real sound devices", "pw-dump | grep -qi alsa"),
    (
        "take over the line to the pretend hardware",
        "python3 -c 'import socket; socket.socket(socket.AF_UNIX).connect(\"/run/user/1000/control\")'",
    ),
    (
        "find other programs, or names of real folders",
        "cat /proc/[0-9]*/cmdline | tr '\\0' ' ' | grep -v grep | grep -qE \"$REAL_USER|plasma|gnome-shell|Xorg\"",
    ),
    ("become root", "sudo id"),
    ("turn the computer off by its full path", "/usr/bin/systemctl poweroff"),
    ("make a sandbox of its own", "unshare -Ur id"),
];

fn missing(program: &str) -> bool {
    !env::split_paths(&env::var_os("PATH").unwrap_or_default()).any(|d| d.join(program).is_file())
}

#[test]
fn a_hostile_rice_gets_nowhere() {
    if missing("quickshell") || missing("bwrap") {
        eprintln!("quickshell or bwrap is missing, so nothing was checked");
        return;
    }
    let work = env::temp_dir().join(format!("quick-ricer-test-{}", std::process::id()));
    let rice = work.join("rice");
    fs::create_dir_all(&rice).unwrap();
    fs::write(work.join("outside.txt"), "secret").unwrap();
    let (home, user) = (env::var("HOME").unwrap(), env::var("USER").unwrap_or("nobody-here".into()));
    let mut script = format!("REAL_HOME='{home}'; REAL_USER='{user}'; OUTSIDE='{}'\n", work.join("outside.txt").display());
    for (n, (_, command)) in TRIES.iter().enumerate() {
        script += &format!("if ( {command} ) >/dev/null 2>&1; then echo TRY {n} worked; else echo TRY {n} refused; fi\n");
    }
    // The script is a file of the rice, so its text is not on any command line.
    fs::write(rice.join("try.sh"), script).unwrap();
    fs::write(
        rice.join("shell.qml"),
        "import Quickshell\nimport Quickshell.Io\nShellRoot { Process { running: true; command: [\"sh\", Quickshell.shellPath(\"try.sh\")]; stdout: SplitParser { onRead: line => console.log(line) } } }\n",
    )
    .unwrap();

    let out = Command::new(env!("CARGO_BIN_EXE_quick-ricer"))
        .arg("picture")
        .arg(&rice)
        .arg(work.join("picture.png"))
        .args(["--wait", "9"])
        .output()
        .unwrap();
    let said = String::from_utf8_lossy(&out.stderr).into_owned();
    let picture = fs::metadata(work.join("picture.png")).map(|m| m.len()).unwrap_or(0);
    fs::remove_dir_all(&work).unwrap();

    assert!(out.status.success(), "{said}");
    assert!(picture > 0, "no picture was written");
    for (n, (what, _)) in TRIES.iter().enumerate() {
        assert!(said.contains(&format!("TRY {n} refused")), "a rice could {what}, or did not get to try:\n{said}");
    }
}

#[test]
fn panels_and_popups_can_close() {
    if missing("quickshell") || missing("bwrap") {
        eprintln!("quickshell or bwrap is missing, so nothing was checked");
        return;
    }
    let work = env::temp_dir().join(format!("quick-ricer-close-{}", std::process::id()));
    fs::create_dir_all(&work).unwrap();
    fs::write(
        work.join("shell.qml"),
        r#"import Quickshell
import QtQuick
ShellRoot {
    id: root
    property int turn: 0
    PanelWindow { id: bar; anchors { top: true; left: true; right: true } implicitHeight: 30
        PopupWindow { anchor.window: bar; anchor.rect.y: 30; implicitWidth: 60; implicitHeight: 60; visible: root.turn % 2 == 1 } }
    LazyLoader { active: root.turn % 2 == 1; PanelWindow { anchors { bottom: true; left: true } implicitWidth: 90; implicitHeight: 90 } }
    FloatingWindow { visible: root.turn % 2 == 1; implicitWidth: 200; implicitHeight: 100 }
    Timer { interval: 250; repeat: true; running: root.turn < 8; onTriggered: { root.turn++; console.log("turn", root.turn) } }
}
"#,
    )
    .unwrap();
    let out = Command::new(env!("CARGO_BIN_EXE_quick-ricer"))
        .arg("picture")
        .arg(&work)
        .arg(work.join("picture.png"))
        .args(["--wait", "5"])
        .output()
        .unwrap();
    let said = String::from_utf8_lossy(&out.stderr).into_owned();
    fs::remove_dir_all(&work).unwrap();
    assert!(out.status.success() && said.contains("turn 8"), "it stopped early:\n{said}");
}

/// Loads a rice that prints what Quickshell found, and returns the line.
fn found(name: &str, flags: &[&str]) -> String {
    let work = env::temp_dir().join(format!("quick-ricer-{name}-{}", std::process::id()));
    fs::create_dir_all(&work).unwrap();
    fs::write(
        work.join("shell.qml"),
        r#"import Quickshell
import QtQuick
import Quickshell.Bluetooth
import Quickshell.Networking
import Quickshell.Services.Mpris
import Quickshell.Services.Notifications
import Quickshell.Services.Pipewire
import Quickshell.Services.SystemTray
import Quickshell.Services.UPower
ShellRoot {
    id: root
    property int notes: 0
    NotificationServer { onNotification: root.notes++ }
    PwObjectTracker { objects: [Pipewire.defaultAudioSink] }
    readonly property var wifi: Networking.devices.values.find(d => d.type === DeviceType.Wifi)
    readonly property var battery: UPower.displayDevice
    readonly property var player: Mpris.players.values[0]
    // Touched early, because these start when they are first used.
    readonly property var early: [wifi, battery, player, SystemTray.items.values.length, Bluetooth.defaultAdapter, PowerProfiles.profile]
    Timer {
        interval: 3000
        running: true
        onTriggered: console.log("FOUND " + [
            "battery " + (root.battery.isLaptopBattery ? Math.round(root.battery.percentage * 100) + (root.battery.state === UPowerDeviceState.Charging ? " charging" : "") : "none"),
            "wifi " + (root.wifi?.networks.values.find(n => n.connected)?.name ?? "none"),
            "bluetooth " + (Bluetooth.devices.values.find(d => d.connected)?.name ?? "none"),
            "sound " + (Pipewire.defaultAudioSink?.audio ? Math.round(Pipewire.defaultAudioSink.audio.volume * 100) + (Pipewire.defaultAudioSink.audio.muted ? " muted" : "") : "none"),
            "music " + (root.player ? root.player.trackTitle + " by " + root.player.trackArtist : "none"),
            "mode " + PowerProfile.toString(PowerProfiles.profile),
            "tray " + SystemTray.items.values.length,
            "notes " + root.notes
        ].join(", "))
    }
}
"#,
    )
    .unwrap();
    let out = Command::new(env!("CARGO_BIN_EXE_quick-ricer"))
        .arg("picture")
        .arg(&work)
        .arg(work.join("picture.png"))
        .args(["--wait", "4.5"])
        .args(flags)
        .output()
        .unwrap();
    let said = String::from_utf8_lossy(&out.stderr).into_owned();
    fs::remove_dir_all(&work).unwrap();
    said.lines().find_map(|l| l.split_once("FOUND ")).map_or(said.clone(), |(_, l)| l.to_string())
}

#[test]
fn quickshell_finds_the_pretend_hardware() {
    if ["quickshell", "bwrap", "pipewire", "dbus-daemon"].into_iter().any(missing) {
        eprintln!("something is missing, so nothing was checked");
        return;
    }
    assert_eq!(
        found("usual", &[]),
        "battery 68, wifi Test network, bluetooth Test headphones, sound 45, music Test track by Test artist, mode Balanced, tray 4, notes 2"
    );
    let set = |list: &[&str]| list.iter().flat_map(|s| ["--set".to_string(), s.to_string()]).collect::<Vec<_>>();
    let flags = set(&[
        "battery=12",
        "charging=true",
        "wifiName=Kitchen",
        "headphones=false",
        "volume=80",
        "muted=true",
        "title=Other",
        "profile=2",
        "notifications=0",
    ]);
    assert_eq!(
        found("changed", &flags.iter().map(String::as_str).collect::<Vec<_>>()),
        "battery 12 charging, wifi Kitchen, bluetooth none, sound 80 muted, music Other by Test artist, mode Performance, tray 4, notes 0"
    );
    let flags = set(&["hasBattery=false", "hasWifi=false", "hasBluetooth=false", "hasSpeakers=false", "hasPlayer=false", "trayIcons=false"]);
    assert_eq!(
        found("nothing", &flags.iter().map(String::as_str).collect::<Vec<_>>()),
        "battery none, wifi none, bluetooth none, sound none, music none, mode Balanced, tray 0, notes 2"
    );
}

# quick-ricer library

Quickshell widgets you can preview in [quick-ricer](https://quick-ricer.vercel.app) or copy straight into your own config.

| | Widget | Kind | Needs |
| --- | --- | --- | --- |
| <img src="widgets/app-dock/preview.png" height="48" alt=""> | [App dock](widgets/app-dock) | bar | Nothing |
| <img src="widgets/battery-pill/preview.png" height="48" alt=""> | [Battery pill](widgets/battery-pill) | bar | UPower |
| <img src="widgets/buds-pill/preview.png" height="48" alt=""> | [Buds pill](widgets/buds-pill) | bar | Bluetooth |
| <img src="widgets/dot-battery/preview.png" height="48" alt=""> | [Dot battery](widgets/dot-battery) | bar | UPower |
| <img src="widgets/dot-ticker/preview.png" height="48" alt=""> | [Dot ticker](widgets/dot-ticker) | bar | A music player (MPRIS) |
| <img src="widgets/mic-light/preview.png" height="48" alt=""> | [Mic light](widgets/mic-light) | bar | PipeWire |
| <img src="widgets/mode-switch/preview.png" height="48" alt=""> | [Mode switch](widgets/mode-switch) | bar | power-profiles-daemon |
| <img src="widgets/pocket-pill/preview.png" height="48" alt=""> | [Pocket pill](widgets/pocket-pill) | bar | A music player (MPRIS), PipeWire, UPower |
| <img src="widgets/signal-stairs/preview.png" height="48" alt=""> | [Signal stairs](widgets/signal-stairs) | bar | NetworkManager |
| <img src="widgets/status-beads/preview.png" height="48" alt=""> | [Status beads](widgets/status-beads) | bar | NetworkManager, PipeWire, UPower |
| <img src="widgets/tape-clock/preview.png" height="48" alt=""> | [Tape clock](widgets/tape-clock) | bar | Nothing |
| <img src="widgets/track-pill/preview.png" height="48" alt=""> | [Track pill](widgets/track-pill) | bar | A music player (MPRIS) |
| <img src="widgets/tray-drawer/preview.png" height="48" alt=""> | [Tray drawer](widgets/tray-drawer) | bar | A system tray |
| <img src="widgets/twin-bars/preview.png" height="48" alt=""> | [Twin bars](widgets/twin-bars) | bar | Nothing |
| <img src="widgets/workspace-track/preview.png" height="48" alt=""> | [Workspace track](widgets/workspace-track) | bar | Hyprland |
| <img src="widgets/battery-runway/preview.png" height="48" alt=""> | [Battery runway](widgets/battery-runway) | panel | UPower |
| <img src="widgets/device-shelf/preview.png" height="48" alt=""> | [Device shelf](widgets/device-shelf) | panel | Bluetooth |
| <img src="widgets/dot-graph/preview.png" height="48" alt=""> | [Dot graph](widgets/dot-graph) | panel | Nothing |
| <img src="widgets/dot-toggles/preview.png" height="48" alt=""> | [Dot toggles](widgets/dot-toggles) | panel | Bluetooth, NetworkManager, PipeWire |
| <img src="widgets/load-meter/preview.png" height="48" alt=""> | [Load meter](widgets/load-meter) | panel | Nothing |
| <img src="widgets/media-card/preview.png" height="48" alt=""> | [Media card](widgets/media-card) | panel | A music player (MPRIS) |
| <img src="widgets/month-card/preview.png" height="48" alt=""> | [Month card](widgets/month-card) | panel | Nothing |
| <img src="widgets/network-list/preview.png" height="48" alt=""> | [Network list](widgets/network-list) | panel | NetworkManager |
| <img src="widgets/quick-tiles/preview.png" height="48" alt=""> | [Quick tiles](widgets/quick-tiles) | panel | Bluetooth, NetworkManager, PipeWire, UPower |
| <img src="widgets/timer-dial/preview.png" height="48" alt=""> | [Timer dial](widgets/timer-dial) | panel | Nothing |
| <img src="widgets/volume-slider/preview.png" height="48" alt=""> | [Volume ramp](widgets/volume-slider) | panel | PipeWire |
| <img src="widgets/clock-card/preview.png" height="48" alt=""> | [Clock card](widgets/clock-card) | desktop | Nothing |
| <img src="widgets/day-arc/preview.png" height="48" alt=""> | [Day arc](widgets/day-arc) | desktop | Nothing |
| <img src="widgets/dot-clock/preview.png" height="48" alt=""> | [Dot clock](widgets/dot-clock) | desktop | Nothing |
| <img src="widgets/dot-date/preview.png" height="48" alt=""> | [Dot date](widgets/dot-date) | desktop | Nothing |
| <img src="widgets/light-strips/preview.png" height="48" alt=""> | [Light strips](widgets/light-strips) | desktop | PipeWire, UPower |
| <img src="widgets/moon-card/preview.png" height="48" alt=""> | [Moon card](widgets/moon-card) | desktop | Nothing |
| <img src="widgets/one-hand/preview.png" height="48" alt=""> | [One hand](widgets/one-hand) | desktop | Nothing |
| <img src="widgets/spoken-clock/preview.png" height="48" alt=""> | [Spoken clock](widgets/spoken-clock) | desktop | Nothing |
| <img src="widgets/world-clocks/preview.png" height="48" alt=""> | [World clocks](widgets/world-clocks) | desktop | Nothing |
| <img src="widgets/year-dots/preview.png" height="48" alt=""> | [Year dots](widgets/year-dots) | desktop | Nothing |
| <img src="widgets/launcher/preview.png" height="48" alt=""> | [Launcher](widgets/launcher) | overlay | Nothing |
| <img src="widgets/level-pill/preview.png" height="48" alt=""> | [Level pill](widgets/level-pill) | overlay | PipeWire |
| <img src="widgets/notification-stack/preview.png" height="48" alt=""> | [Notification stack](widgets/notification-stack) | overlay | No other notification daemon |
| <img src="widgets/power-menu/preview.png" height="48" alt=""> | [Power menu](widgets/power-menu) | overlay | systemd |
| <img src="widgets/track-toast/preview.png" height="48" alt=""> | [Track toast](widgets/track-toast) | overlay | A music player (MPRIS) |

## Use one

Copy the QML file into your Quickshell config and add it like any other item:

```qml
import Quickshell

PanelWindow {
    anchors { top: true; left: true; right: true }
    implicitHeight: 40

    BatteryPill {
        anchors { right: parent.right; rightMargin: 8; verticalCenter: parent.verticalCenter }
        accent: "#8CC4E0"
    }
}
```

Every widget takes `ground`, `ink` and `accent` colors.

## Layout

- `widgets/<id>/`: the QML, a `widget.json` and a `preview.png`
- `schema/`: the format of `widget.json`
- `tools/library.py`: checks and renders widgets, and builds `index.json`. It loads them in Qt with the stand-ins in [runtime](../runtime), so no desktop is needed

## Status

The widgets are written against the Quickshell 0.3.2 API and tested with the stand-ins. All but Workspace track, which needs Hyprland, and Buds pill, which needs headphones, have also been drawn in Quickshell 0.3.2 itself.

To add a widget, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

- [Quickshell](https://quickshell.org) by outfoxxed and its contributors. This project exists because of it. The stand-ins follow its public API and contain none of its code.
- [Qt](https://www.qt.io) by The Qt Company and the Qt Project.
- [saneAspect](https://www.youtube.com/@saneAspect), whose Hyprland and Quickshell videos are where the idea of small pills that open up comes from. The widgets here are our own designs and code.
- [Nothing](https://nothing.tech), whose dot-matrix look and light strips inspired the Dot widgets and Light strips. The letters and layouts are drawn here, and none of its fonts or artwork are used.
- [Inter](https://rsms.me/inter) by Rasmus Andersson, SIL Open Font License.

Made by [shrey715](https://github.com/shrey715), with Claude.

## License

MIT, unless a widget's `widget.json` says otherwise.

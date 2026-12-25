# quick-ricer library

Quickshell widgets you can preview in [quick-ricer](https://github.com/quick-ricer/quick-ricer) or copy straight into your own config.

| | Widget | Kind | Needs |
| --- | --- | --- | --- |
| <img src="widgets/battery-pill/preview.png" height="48" alt=""> | [Battery pill](widgets/battery-pill) | bar | UPower |
| <img src="widgets/pocket-pill/preview.png" height="48" alt=""> | [Pocket pill](widgets/pocket-pill) | bar | A music player (MPRIS), PipeWire, UPower |
| <img src="widgets/status-beads/preview.png" height="48" alt=""> | [Status beads](widgets/status-beads) | bar | NetworkManager, PipeWire, UPower |
| <img src="widgets/track-pill/preview.png" height="48" alt=""> | [Track pill](widgets/track-pill) | bar | A music player (MPRIS) |
| <img src="widgets/tray-drawer/preview.png" height="48" alt=""> | [Tray drawer](widgets/tray-drawer) | bar | A system tray |
| <img src="widgets/workspace-track/preview.png" height="48" alt=""> | [Workspace track](widgets/workspace-track) | bar | Hyprland |
| <img src="widgets/load-meter/preview.png" height="48" alt=""> | [Load meter](widgets/load-meter) | panel | Nothing |
| <img src="widgets/media-card/preview.png" height="48" alt=""> | [Media card](widgets/media-card) | panel | A music player (MPRIS) |
| <img src="widgets/month-card/preview.png" height="48" alt=""> | [Month card](widgets/month-card) | panel | Nothing |
| <img src="widgets/quick-tiles/preview.png" height="48" alt=""> | [Quick tiles](widgets/quick-tiles) | panel | Bluetooth, NetworkManager, PipeWire, UPower |
| <img src="widgets/volume-slider/preview.png" height="48" alt=""> | [Volume ramp](widgets/volume-slider) | panel | PipeWire |
| <img src="widgets/clock-card/preview.png" height="48" alt=""> | [Clock card](widgets/clock-card) | desktop | Nothing |
| <img src="widgets/day-arc/preview.png" height="48" alt=""> | [Day arc](widgets/day-arc) | desktop | Nothing |
| <img src="widgets/spoken-clock/preview.png" height="48" alt=""> | [Spoken clock](widgets/spoken-clock) | desktop | Nothing |
| <img src="widgets/launcher/preview.png" height="48" alt=""> | [Launcher](widgets/launcher) | overlay | Nothing |
| <img src="widgets/level-pill/preview.png" height="48" alt=""> | [Level pill](widgets/level-pill) | overlay | PipeWire |
| <img src="widgets/notification-stack/preview.png" height="48" alt=""> | [Notification stack](widgets/notification-stack) | overlay | No other notification daemon |
| <img src="widgets/power-menu/preview.png" height="48" alt=""> | [Power menu](widgets/power-menu) | overlay | systemd |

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
- `sandbox/`: loads a widget in Qt with stand-ins for Quickshell's modules, so no desktop is needed. The same files are used by the web app, the VS Code extension and the MCP server
- `tools/library.py`: checks and renders widgets, and builds `index.json`

## Status

The widgets are written against the Quickshell 0.3.2 API and tested with the stand-ins in `sandbox/`. All but Workspace track, which needs Hyprland, have also been loaded and drawn in Quickshell 0.3.2 itself.

To add a widget, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

- [Quickshell](https://quickshell.org) by outfoxxed and its contributors. This project exists because of it. The stand-ins follow its public API and contain none of its code.
- [Qt](https://www.qt.io) by The Qt Company and the Qt Project.
- [saneAspect](https://www.youtube.com/@saneAspect), whose Hyprland and Quickshell videos are where the idea of small pills that open up comes from. The widgets here are our own designs and code.
- [Inter](https://rsms.me/inter) by Rasmus Andersson, SIL Open Font License.

Made by [shrey715](https://github.com/shrey715), with Claude.

## License

MIT, unless a widget's `widget.json` says otherwise.

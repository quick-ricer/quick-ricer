# quick-ricer library

Quickshell widgets you can preview in [quick-ricer](https://github.com/quick-ricer/quick-ricer) or copy straight into your own config.

| Widget | Kind | Needs |
| --- | --- | --- |
| [Battery pill](widgets/battery-pill) | bar | UPower |
| [Workspace dots](widgets/workspace-dots) | bar | Hyprland |
| [Volume slider](widgets/volume-slider) | panel | PipeWire |
| [Media card](widgets/media-card) | panel | Any MPRIS player |
| [Clock card](widgets/clock-card) | desktop | Nothing |
| [Power menu](widgets/power-menu) | overlay | systemd |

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
- `fakes/`: stand-ins for Quickshell's modules, so widgets load without a desktop
- `tools/library.py`: checks and renders widgets, and builds `index.json`

## Status

The widgets are written against the Quickshell 0.3.2 API and tested with the stand-ins in `fakes/`. They have not been run inside Quickshell itself yet.

To add a widget, see [CONTRIBUTING.md](CONTRIBUTING.md).

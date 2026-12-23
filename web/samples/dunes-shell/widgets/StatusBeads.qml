pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell
import Quickshell.Networking
import Quickshell.Services.Pipewire
import Quickshell.Services.UPower
import qs

Rectangle {
    id: root

    property color ground: Theme.ground
    property color ink: Theme.ink
    property color accent: Theme.accent
    property string timeFormat: "HH:mm"

    readonly property UPowerDevice battery: UPower.displayDevice
    readonly property PwNodeAudio audio: Pipewire.defaultAudioSink?.audio ?? null
    readonly property var wifi: Networking.devices.values.find(d => d.type === DeviceType.Wifi) ?? null
    readonly property string network: wifi?.networks.values.find(n => n.connected)?.name ?? ""
    property Item pointed: null

    implicitWidth: beads.width + 10
    implicitHeight: 38
    radius: height / 2
    color: ground

    SystemClock { id: clock; precision: SystemClock.Minutes }
    PwObjectTracker { objects: [Pipewire.defaultAudioSink] }

    component Bead: Rectangle {
        id: bead
        property real level: -1
        property string icon
        property string label
        readonly property bool open: root.pointed ? root.pointed === bead : icon === ""
        signal tapped

        width: icon === "" ? text.implicitWidth + 24 : 28 + (open ? text.implicitWidth + 12 : 0)
        height: 28
        radius: 14
        color: Qt.alpha(root.ink, open ? 0.14 : 0)

        Behavior on width { NumberAnimation { duration: 220; easing.type: Easing.OutCubic } }
        Behavior on color { ColorAnimation { duration: 160 } }

        Shape {
            width: 28
            height: 28
            visible: bead.icon !== ""
            preferredRendererType: Shape.CurveRenderer

            ShapePath {
                strokeWidth: bead.level >= 0 ? 2.5 : 0
                strokeColor: bead.level >= 0 ? Qt.alpha(root.ink, 0.2) : "transparent"
                fillColor: "transparent"
                PathAngleArc { centerX: 14; centerY: 14; radiusX: 11.5; radiusY: 11.5; startAngle: 0; sweepAngle: 360 }
            }
            ShapePath {
                strokeWidth: bead.level > 0 ? 2.5 : 0
                strokeColor: bead.level > 0 ? root.accent : "transparent"
                fillColor: "transparent"
                capStyle: ShapePath.RoundCap
                PathAngleArc { centerX: 14; centerY: 14; radiusX: 11.5; radiusY: 11.5; startAngle: -90; sweepAngle: 360 * Math.min(1, Math.max(0.001, bead.level)) }
            }
            ShapePath {
                strokeWidth: 1.6
                strokeColor: root.ink
                fillColor: "transparent"
                capStyle: ShapePath.RoundCap
                joinStyle: ShapePath.RoundJoin
                PathSvg { path: bead.icon }
            }
        }

        Text {
            id: text
            x: bead.icon === "" ? 12 : 32
            anchors.verticalCenter: parent.verticalCenter
            text: bead.label
            color: root.ink
            opacity: bead.open ? 1 : 0
            font { pixelSize: 14; weight: Font.DemiBold }

            Behavior on opacity { NumberAnimation { duration: 140 } }
        }

        HoverHandler { onHoveredChanged: root.pointed = hovered ? bead : root.pointed === bead ? null : root.pointed }
        TapHandler { onTapped: bead.tapped() }
    }

    Row {
        id: beads
        x: 5
        y: 5
        spacing: 3

        Bead {
            visible: root.battery?.isLaptopBattery ?? false
            level: root.battery?.percentage ?? 0
            icon: "M15 9.5L11.5 14.3H16.5L13 18.7"
            label: Math.round(level * 100) + "%"
        }
        Bead {
            visible: root.audio !== null
            level: root.audio?.muted ? 0 : Math.min(1, root.audio?.volume ?? 0)
            icon: root.audio?.muted ? "M9.5 12.5V15.5H11.5L14 17.5V10.5L11.5 12.5ZM16.5 12.6L19 15.4M19 12.6L16.5 15.4" : "M10 12.5V15.5H12L14.5 17.5V10.5L12 12.5ZM17 12.2A2.6 2.6 0 0 1 17 15.8"
            label: root.audio?.muted ? "Muted" : Math.round(level * 100) + "%"
            onTapped: root.audio.muted = !root.audio.muted
        }
        Bead {
            visible: root.wifi !== null
            icon: root.network ? "M8.5 12.2A8 8 0 0 1 19.5 12.2M10.8 14.8A4.6 4.6 0 0 1 17.2 14.8M14 17.6L14 17.7" : "M10 10L18 18M18 10L10 18"
            label: root.network || "Offline"
        }
        Bead { label: Qt.formatDateTime(clock.date, root.timeFormat) }
    }
}

pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell
import Quickshell.Services.Pipewire
import Quickshell.Services.UPower

Rectangle {
    id: root

    property color ground: "#0B0B0C"
    property color ink: "#F4F4F2"
    property color accent: "#F2383C"
    readonly property UPowerDevice battery: UPower.displayDevice
    readonly property bool charging: battery?.state === UPowerDeviceState.Charging
    readonly property PwNodeAudio audio: Pipewire.defaultAudioSink?.audio ?? null

    implicitWidth: 220
    implicitHeight: 220
    radius: 52
    color: ground

    SystemClock { id: clock; precision: SystemClock.Minutes }
    PwObjectTracker { objects: [Pipewire.defaultAudioSink] }

    // A tube of light: dim where it is off, with a soft edge around the part that is on.
    component Strip: Shape {
        id: strip
        property real reach
        property real from
        property real sweep
        property real level
        property color tone: root.ink
        property real shown: Math.max(0, Math.min(1, level))

        Behavior on shown { NumberAnimation { duration: 420; easing.type: Easing.OutCubic } }
        Behavior on tone { ColorAnimation { duration: 200 } }

        anchors.fill: parent
        preferredRendererType: Shape.CurveRenderer

        ShapePath {
            strokeWidth: 9
            strokeColor: Qt.alpha(root.ink, 0.13)
            fillColor: "transparent"
            capStyle: ShapePath.RoundCap
            PathAngleArc { centerX: 110; centerY: 110; radiusX: strip.reach; radiusY: strip.reach; startAngle: strip.from; sweepAngle: strip.sweep }
        }
        ShapePath {
            strokeWidth: 19
            strokeColor: strip.level > 0 ? Qt.alpha(strip.tone, 0.12) : "transparent"
            fillColor: "transparent"
            capStyle: ShapePath.RoundCap
            PathAngleArc { centerX: 110; centerY: 110; radiusX: strip.reach; radiusY: strip.reach; startAngle: strip.from; sweepAngle: strip.sweep * Math.max(0.001, strip.shown) }
        }
        ShapePath {
            strokeWidth: 9
            strokeColor: strip.level > 0 ? strip.tone : "transparent"
            fillColor: "transparent"
            capStyle: ShapePath.RoundCap
            PathAngleArc { centerX: 110; centerY: 110; radiusX: strip.reach; radiusY: strip.reach; startAngle: strip.from; sweepAngle: strip.sweep * Math.max(0.001, strip.shown) }
        }
    }

    // Battery, round the outside.
    Strip {
        visible: root.battery?.isLaptopBattery ?? false
        reach: 84
        from: 128
        sweep: 200
        level: root.battery?.percentage ?? 0
        tone: level <= 0.15 && !root.charging ? root.accent : root.ink
    }
    // The hour so far, closing the ring.
    Strip { reach: 84; from: 352; sweep: 112; level: clock.minutes / 60; tone: root.accent }
    // Sound, across the bottom of the inner ring.
    Strip { visible: root.audio !== null; reach: 56; from: 180; sweep: -180; level: root.audio?.muted ? 0 : root.audio?.volume ?? 0 }

    Text {
        anchors.horizontalCenter: parent.horizontalCenter
        y: 82
        text: Qt.formatDateTime(clock.date, "HH:mm")
        color: root.ink
        font { pixelSize: 30; weight: Font.DemiBold; letterSpacing: -0.5; features: { "tnum": 1 } }
    }
}

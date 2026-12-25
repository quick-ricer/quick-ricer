pragma ComponentBehavior: Bound

import QtQuick
import Quickshell.Services.UPower

Rectangle {
    id: root

    property color ground: "#0B0B0C"
    property color ink: "#F4F4F2"
    property color accent: "#F2383C"
    property int lowAt: 15

    readonly property UPowerDevice battery: UPower.displayDevice
    readonly property real level: Math.max(0, Math.min(1, battery?.percentage ?? 0))
    readonly property int percent: Math.round(level * 100)
    readonly property bool charging: battery?.state === UPowerDeviceState.Charging
    readonly property int lit: Math.max(1, Math.round(level * 60))

    visible: battery?.isLaptopBattery ?? false
    implicitWidth: 132
    implicitHeight: 38
    radius: height / 2
    color: ground

    // Sixty dots that fill up a column at a time, from the bottom.
    Item {
        x: 16
        y: 6.5

        Repeater {
            model: 60

            Rectangle {
                id: dot
                required property int index
                readonly property bool on: index < root.lit

                x: Math.floor(index / 5) * 5
                y: (4 - index % 5) * 5
                width: 4
                height: 4
                radius: 2
                color: on ? root.percent <= root.lowAt && !root.charging ? root.accent : root.ink : Qt.alpha(root.ink, 0.2)

                Behavior on color { ColorAnimation { duration: 200 } }

                // While charging, the next dots to fill run ahead in red.
                Rectangle {
                    anchors.fill: parent
                    radius: 2
                    visible: root.charging && dot.index >= root.lit && dot.index < root.lit + 5
                    color: root.accent
                    opacity: dot.index - root.lit === steps.at ? 1 : 0.25
                }
            }
        }
        Timer {
            id: steps
            property int at: 0
            interval: 160
            repeat: true
            running: root.charging && root.visible
            onTriggered: at = (at + 1) % 5
        }
    }

    Text {
        anchors { right: parent.right; rightMargin: 16; verticalCenter: parent.verticalCenter }
        text: root.percent
        color: root.ink
        font { pixelSize: 16; weight: Font.DemiBold; features: { "tnum": 1 } }
    }
}

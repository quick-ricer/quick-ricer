pragma ComponentBehavior: Bound

import QtQuick
import Quickshell.Networking

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property int longest: 160

    readonly property var wifi: Networking.devices.values.find(d => d.type === DeviceType.Wifi) ?? null
    readonly property var network: wifi?.networks.values.find(n => n.connected) ?? null
    readonly property bool on: Networking.wifiEnabled
    readonly property int steps: network ? Math.max(1, Math.ceil(network.signalStrength * 4)) : 0

    visible: wifi !== null
    implicitWidth: label.x + label.width + 14
    implicitHeight: 34
    radius: 12
    color: ground

    Row {
        id: stairs
        x: 12
        y: 9
        height: 16
        spacing: 3

        Repeater {
            model: 4

            Rectangle {
                id: step
                required property int index
                readonly property bool lit: index < root.steps

                anchors.bottom: parent.bottom
                width: 5
                height: root.on ? 4 + index * 4 : 4
                radius: 2
                color: lit ? root.accent : Qt.alpha(root.ink, 0.25)

                // One step after the other, so the stairs climb and fall.
                Behavior on height {
                    SequentialAnimation {
                        PauseAnimation { duration: step.index * 45 }
                        NumberAnimation { duration: 220; easing.type: Easing.OutBack }
                    }
                }
                Behavior on color { ColorAnimation { duration: 160 } }
            }
        }
    }

    Text {
        id: label
        x: stairs.x + stairs.width + 10
        anchors.verticalCenter: parent.verticalCenter
        width: Math.min(implicitWidth, root.longest)
        text: !root.on ? "Off" : root.network?.name ?? "Not connected"
        elide: Text.ElideRight
        color: root.ink
        opacity: root.network ? 1 : 0.75
        font { pixelSize: 14; weight: Font.Medium }
    }

    TapHandler { onTapped: Networking.wifiEnabled = !Networking.wifiEnabled }
}

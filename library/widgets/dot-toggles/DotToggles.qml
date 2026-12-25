pragma ComponentBehavior: Bound

import QtQuick
import Quickshell.Bluetooth
import Quickshell.Networking
import Quickshell.Services.Pipewire

Rectangle {
    id: root

    property color ground: "#0B0B0C"
    property color ink: "#F4F4F2"
    property color accent: "#F2383C"
    readonly property var wifi: Networking.devices.values.find(d => d.type === DeviceType.Wifi) ?? null
    readonly property string network: wifi?.networks.values.find(n => n.connected)?.name ?? ""
    readonly property BluetoothAdapter adapter: Bluetooth.defaultAdapter
    readonly property PwNodeAudio audio: Pipewire.defaultAudioSink?.audio ?? null

    implicitWidth: 370
    implicitHeight: 100
    radius: height / 2
    color: ground

    PwObjectTracker { objects: [Pipewire.defaultAudioSink] }

    component Toggle: Rectangle {
        id: toggle
        property var icon: []
        property string label
        property bool on: false
        property bool available: true
        readonly property color face: on ? root.ground : root.ink
        signal tapped

        width: 76
        height: 76
        radius: 38
        color: on ? root.ink : Qt.alpha(root.ink, hover.hovered ? 0.2 : 0.13)
        opacity: available ? 1 : 0.4
        scale: press.pressed ? 0.94 : 1

        Behavior on color { ColorAnimation { duration: 180 } }
        Behavior on scale { NumberAnimation { duration: 100 } }

        // The icon is a small picture made of dots.
        Column {
            id: picture
            x: 38 - width / 2
            anchors.verticalCenter: parent.verticalCenter

            Repeater {
                model: toggle.icon

                Row {
                    id: line
                    required property string modelData

                    Repeater {
                        model: line.modelData.length

                        Item {
                            id: cell
                            required property int index
                            readonly property string mark: line.modelData[index]
                            width: 5
                            height: 5
                            Rectangle { visible: cell.mark !== "."; width: 4; height: 4; radius: 2; color: cell.mark === "x" ? root.accent : toggle.face }
                        }
                    }
                }
            }
        }
        Column {
            x: 74
            width: parent.width - x - 14
            anchors.verticalCenter: parent.verticalCenter
            visible: toggle.label !== ""
            Text { text: "Wi-Fi"; color: toggle.face; font { pixelSize: 15; weight: Font.DemiBold } }
            Text { width: parent.width; text: toggle.label; elide: Text.ElideRight; color: Qt.alpha(toggle.face, 0.76); font.pixelSize: 13 }
        }
        HoverHandler { id: hover }
        TapHandler { id: press; enabled: toggle.available; onTapped: toggle.tapped() }
    }

    Row {
        x: 12
        y: 12
        spacing: 8

        Toggle {
            width: 178
            available: root.wifi !== null
            on: available && Networking.wifiEnabled
            label: !available ? "Not found" : !on ? "Off" : root.network || "No network"
            icon: ["..#####..", ".#.....#.", "#..###..#", "..#...#..", ".........", "....#...."]
            onTapped: Networking.wifiEnabled = !Networking.wifiEnabled
        }
        Toggle {
            available: root.adapter !== null
            on: root.adapter?.enabled ?? false
            icon: ["...#...", "...##..", ".#.#.#.", "..###..", "...#...", "..###..", ".#.#.#.", "...##..", "...#..."]
            onTapped: root.adapter.enabled = !root.adapter.enabled
        }
        Toggle {
            available: root.audio !== null
            on: available && !root.audio.muted
            icon: on || !available ? ["...#..#..", "..##...#.", "####.#..#", "####.#..#", "####.#..#", "..##...#.", "...#..#.."] : ["...#.....", "..##.....", "####..x.x", "####...x.", "####..x.x", "..##.....", "...#....."]
            onTapped: root.audio.muted = !root.audio.muted
        }
    }
}

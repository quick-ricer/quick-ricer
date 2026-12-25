pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell.Bluetooth

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property int most: 4

    readonly property BluetoothAdapter adapter: Bluetooth.defaultAdapter
    readonly property bool on: adapter?.enabled ?? false
    readonly property var devices: Bluetooth.devices.values.filter(d => d.paired).slice(0, most)

    function icon(kind: string): string {
        if (kind.startsWith("audio")) return "M5 16V12A7 7 0 0 1 19 12V16M5 13.5V18.5H8V13.5ZM19 13.5V18.5H16V13.5Z";
        if (kind === "input-keyboard") return "M3 7H21V17H3ZM6.5 10.3H6.6M10 10.3H10.1M13.9 10.3H14M17.4 10.3H17.5M8 13.8H16";
        if (kind === "input-mouse") return "M7 9A5 5 0 0 1 17 9V15A5 5 0 0 1 7 15ZM12 7V10";
        if (kind === "phone") return "M8 3H16A1.5 1.5 0 0 1 17.5 4.5V19.5A1.5 1.5 0 0 1 16 21H8A1.5 1.5 0 0 1 6.5 19.5V4.5A1.5 1.5 0 0 1 8 3ZM11 18H13";
        if (kind === "input-gaming") return "M7 8H17A4 4 0 0 1 21 13L20 17A2 2 0 0 1 16.5 17L15 15H9L7.5 17A2 2 0 0 1 4 17L3 13A4 4 0 0 1 7 8ZM8 10V13M6.5 11.5H9.5M16 11.5H16.1";
        return "M7 8L17 16L12 20V4L17 8L7 16";
    }

    implicitWidth: Math.max(236, shelf.width + 24)
    implicitHeight: 148
    radius: 28
    color: ground

    Text {
        anchors.centerIn: parent
        visible: !root.on || root.devices.length === 0
        text: !root.adapter ? "No Bluetooth adapter" : !root.on ? "Turn on Bluetooth" : "No paired devices"
        color: Qt.alpha(root.ink, 0.8)
        font { pixelSize: 15; weight: Font.Medium }
        TapHandler { enabled: root.adapter !== null && !root.on; onTapped: root.adapter.enabled = true }
    }

    Row {
        id: shelf
        x: 12
        y: 12
        spacing: 8
        visible: root.on

        Repeater {
            model: root.devices

            Rectangle {
                id: device
                required property var modelData
                readonly property bool on: modelData.connected
                readonly property color face: on ? root.ground : root.ink

                width: 116
                height: 124
                radius: 18
                color: on ? root.accent : Qt.alpha(root.ink, hover.hovered ? 0.14 : 0.08)
                scale: press.pressed ? 0.96 : 1

                Behavior on color { ColorAnimation { duration: 200 } }
                Behavior on scale { NumberAnimation { duration: 100 } }

                Shape {
                    x: 14
                    y: 14
                    width: 24
                    height: 24
                    preferredRendererType: Shape.CurveRenderer
                    ShapePath {
                        strokeWidth: 1.9
                        strokeColor: device.face
                        fillColor: "transparent"
                        capStyle: ShapePath.RoundCap
                        joinStyle: ShapePath.RoundJoin
                        PathSvg { path: root.icon(device.modelData.icon) }
                    }
                }
                Text {
                    anchors { right: parent.right; rightMargin: 14 }
                    y: 17
                    visible: device.on && device.modelData.batteryAvailable
                    text: Math.round(device.modelData.battery * 100) + "%"
                    color: device.face
                    font { pixelSize: 14; weight: Font.DemiBold; features: { "tnum": 1 } }
                }
                Column {
                    x: 14
                    width: parent.width - 28
                    anchors { bottom: parent.bottom; bottomMargin: 13 }
                    spacing: 3

                    Text {
                        width: parent.width
                        text: device.modelData.name
                        wrapMode: Text.Wrap
                        maximumLineCount: 2
                        elide: Text.ElideRight
                        color: device.face
                        lineHeight: 1.05
                        font { pixelSize: 14; weight: Font.DemiBold }
                    }
                    Text {
                        text: device.on ? "On" : "Off"
                        color: Qt.alpha(device.face, 0.8)
                        font.pixelSize: 13
                    }
                }
                HoverHandler { id: hover }
                TapHandler { id: press; onTapped: device.on ? device.modelData.disconnect() : device.modelData.connect() }
            }
        }
    }
}

pragma ComponentBehavior: Bound

import QtQuick
import Quickshell.Hyprland

Rectangle {
    id: root

    property color ground: "#0E1A21"
    property color ink: "#F3E9D6"
    property color accent: "#F2B84B"
    property color alert: "#FF8A66"

    implicitWidth: row.implicitWidth + 16
    implicitHeight: 32
    radius: height / 2
    color: ground

    Row {
        id: row
        anchors.centerIn: parent
        spacing: 6

        Repeater {
            // Special workspaces are named "special:something".
            model: Hyprland.workspaces.values.filter(w => !w.name.startsWith("special"))

            Rectangle {
                id: dot
                required property HyprlandWorkspace modelData

                width: Math.max(modelData.focused ? 40 : 20, label.implicitWidth + 12)
                height: 20
                radius: 10
                color: modelData.urgent ? root.alert : modelData.focused ? root.accent : Qt.alpha(root.ink, 0.18)

                Behavior on width { NumberAnimation { duration: 160; easing.type: Easing.OutCubic } }

                Text {
                    id: label
                    anchors.centerIn: parent
                    text: dot.modelData.name
                    color: dot.modelData.focused || dot.modelData.urgent ? root.ground : root.ink
                    font { pixelSize: 12; bold: true }
                }
                TapHandler { onTapped: dot.modelData.activate() }
            }
        }
    }
}

pragma ComponentBehavior: Bound

import QtQuick
import Quickshell.Hyprland
import qs

Rectangle {
    id: root

    property color ground: Theme.ground
    property color ink: Theme.ink
    property color accent: Theme.accent
    property color alert: "#F07A5E"
    property int cell: 30

    // Special workspaces are named "special:something".
    readonly property var spaces: Hyprland.workspaces.values.filter(w => !w.name.startsWith("special"))
    readonly property int current: spaces.findIndex(w => w.focused)

    implicitWidth: Math.max(1, spaces.length) * cell + 8
    implicitHeight: 34
    radius: height / 2
    color: ground

    // The leading edge moves faster than the trailing one, so the thumb stretches as it travels.
    Rectangle {
        id: thumb
        property real head: 4 + Math.max(0, root.current) * root.cell
        property real tail: head
        visible: root.current >= 0
        x: Math.min(head, tail)
        y: 4
        width: Math.abs(head - tail) + root.cell
        height: 26
        radius: 13
        color: root.accent

        Behavior on head { NumberAnimation { duration: 140; easing.type: Easing.OutCubic } }
        Behavior on tail { NumberAnimation { duration: 300; easing.type: Easing.OutCubic } }
    }

    Row {
        x: 4

        Repeater {
            model: root.spaces

            Item {
                id: space
                required property HyprlandWorkspace modelData
                required property int index

                width: root.cell
                height: root.height

                Text {
                    anchors.centerIn: parent
                    text: space.modelData.name
                    color: space.modelData.focused ? root.ground : space.modelData.urgent ? root.alert : root.ink
                    opacity: space.modelData.focused || space.modelData.urgent || hover.hovered ? 1 : 0.6
                    font { pixelSize: 13; weight: Font.DemiBold }

                    Behavior on color { ColorAnimation { duration: 140 } }
                }
                HoverHandler { id: hover }
                TapHandler { onTapped: space.modelData.activate() }
            }
        }
    }
}

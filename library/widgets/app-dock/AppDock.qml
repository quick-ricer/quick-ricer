pragma ComponentBehavior: Bound

import QtQuick
import Quickshell

Item {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    // Desktop file names, such as ["firefox", "org.gnome.Nautilus"]. Empty shows the first few apps.
    property list<string> apps: []
    property int count: 6
    property int size: 36
    property int grown: 52

    readonly property var entries: apps.length
        ? apps.map(id => DesktopEntries.heuristicLookup(id)).filter(Boolean)
        : [...DesktopEntries.applications.values].filter(entry => !entry.noDisplay).sort((a, b) => a.name.localeCompare(b.name)).slice(0, count)
    readonly property int gap: 8
    readonly property int step: size + gap

    // Room for the icons to grow, so nothing around the dock moves.
    implicitWidth: entries.length * step - gap + 20 + (grown - size) * 2
    implicitHeight: grown + 16

    Rectangle {
        anchors { bottom: parent.bottom; horizontalCenter: parent.horizontalCenter }
        width: icons.width + 20
        height: root.size + 16
        radius: 18
        color: root.ground
    }

    Row {
        id: icons
        anchors { bottom: parent.bottom; bottomMargin: 8; horizontalCenter: parent.horizontalCenter }
        height: root.grown
        spacing: root.gap

        Repeater {
            model: root.entries

            Item {
                id: app
                required property var modelData
                required property int index
                readonly property string picture: Quickshell.iconPath(modelData.icon, true)
                // Measured from where the icon rests, or growing would move it away from the pointer.
                readonly property real rest: root.width / 2 + (index - (root.entries.length - 1) / 2) * root.step
                readonly property real near: hover.hovered ? Math.max(0, 1 - Math.abs(hover.point.position.x - rest) / (root.step * 1.7)) : 0

                anchors.bottom: parent.bottom
                width: root.size + (root.grown - root.size) * near
                height: width

                Behavior on width { NumberAnimation { duration: 110; easing.type: Easing.OutCubic } }

                Rectangle {
                    id: tile
                    anchors.fill: parent
                    radius: width * 0.3
                    color: app.picture ? "transparent" : app.near > 0.55 ? root.accent : Qt.alpha(root.ink, 0.15)

                    Behavior on color { ColorAnimation { duration: 120 } }

                    Text {
                        anchors.centerIn: parent
                        visible: !app.picture
                        text: app.modelData.name[0].toUpperCase()
                        color: app.near > 0.55 ? root.ground : root.ink
                        font { pixelSize: tile.width * 0.44; weight: Font.DemiBold }
                    }
                    Image {
                        anchors.fill: parent
                        source: app.picture
                        sourceSize: Qt.size(root.grown, root.grown)
                        asynchronous: true
                    }
                }
                SequentialAnimation {
                    id: hop
                    NumberAnimation { target: tile; property: "anchors.bottomMargin"; to: 12; duration: 130; easing.type: Easing.OutQuad }
                    NumberAnimation { target: tile; property: "anchors.bottomMargin"; to: 0; duration: 260; easing.type: Easing.OutBounce }
                }
                TapHandler { onTapped: { hop.restart(); app.modelData.execute(); } }
            }
        }
    }

    HoverHandler { id: hover }
}

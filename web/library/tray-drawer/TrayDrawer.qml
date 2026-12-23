pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell.Services.SystemTray
import Quickshell.Widgets

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property bool open: false

    // The window to open tray menus in. Set it to your bar. Quickshell only opens them if your shell.qml
    // starts with the line //@ pragma UseQApplication
    property var window: null
    signal menuRequested(item: SystemTrayItem, x: real, y: real)

    visible: SystemTray.items.values.length > 0
    implicitWidth: row.width + 12
    implicitHeight: 34
    radius: height / 2
    color: ground

    Row {
        id: row
        x: 6
        height: parent.height

        Repeater {
            model: SystemTray.items

            Item {
                id: slot
                required property SystemTrayItem modelData
                readonly property bool calling: modelData.status === Status.NeedsAttention
                readonly property bool out: root.open || calling

                width: out ? 32 : 0
                height: root.height
                opacity: out ? 1 : 0
                scale: out ? 1 : 0.5

                Behavior on width { NumberAnimation { duration: 220; easing.type: Easing.OutCubic } }
                Behavior on opacity { NumberAnimation { duration: 160 } }
                Behavior on scale { NumberAnimation { duration: 220; easing.type: Easing.OutBack } }

                Rectangle {
                    anchors.centerIn: parent
                    width: 28
                    height: 28
                    radius: 14
                    color: Qt.alpha(root.ink, hover.hovered ? 0.14 : 0)
                }
                IconImage {
                    anchors.centerIn: parent
                    implicitSize: 18
                    source: slot.modelData.icon
                }
                Rectangle {
                    x: 21
                    y: 6
                    width: 8
                    height: 8
                    radius: 4
                    visible: slot.calling
                    color: root.accent
                    border { width: 1.5; color: root.ground }
                }

                HoverHandler { id: hover }
                TapHandler {
                    acceptedButtons: Qt.LeftButton
                    onTapped: slot.modelData.onlyMenu ? slot.showMenu() : slot.modelData.activate()
                }
                TapHandler {
                    acceptedButtons: Qt.RightButton
                    onTapped: slot.showMenu()
                }

                function showMenu(): void {
                    const at = slot.mapToItem(null, 0, slot.height);
                    if (modelData.hasMenu && root.window) modelData.display(root.window, at.x, at.y);
                    root.menuRequested(modelData, at.x, at.y);
                }
            }
        }

        Item {
            width: 26
            height: root.height

            Shape {
                anchors.centerIn: parent
                width: 12
                height: 12
                rotation: root.open ? 180 : 0
                preferredRendererType: Shape.CurveRenderer

                ShapePath {
                    strokeColor: root.ink
                    strokeWidth: 2
                    fillColor: "transparent"
                    capStyle: ShapePath.RoundCap
                    joinStyle: ShapePath.RoundJoin
                    PathSvg { path: "M8 2L4 6L8 10" }
                }
                Behavior on rotation { NumberAnimation { duration: 220; easing.type: Easing.OutCubic } }
            }
            TapHandler { onTapped: root.open = !root.open }
        }
    }
}

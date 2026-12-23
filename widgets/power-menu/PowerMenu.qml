pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell

Rectangle {
    id: root

    property color ground: "#0E1A21"
    property color ink: "#F3E9D6"
    property color accent: "#F2B84B"
    property int holdFor: 700

    implicitWidth: row.implicitWidth + 28
    implicitHeight: row.implicitHeight + 28
    radius: 24
    color: ground

    function lock(): void { Quickshell.execDetached(["loginctl", "lock-session"]); }
    function sleep(): void { Quickshell.execDetached(["systemctl", "suspend"]); }
    function restart(): void { Quickshell.execDetached(["systemctl", "reboot"]); }
    function powerOff(): void { Quickshell.execDetached(["systemctl", "poweroff"]); }

    component Action: Item {
        id: action
        property string label
        property string icon
        property bool hold: false
        signal activated

        width: 84
        height: 92

        Rectangle {
            anchors.fill: parent
            radius: 16
            color: Qt.alpha(root.ink, press.pressed || hover.hovered ? 0.18 : 0.08)
            clip: true

            Rectangle {
                id: fill
                anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
                height: 0
                radius: 16
                color: root.accent
                opacity: 0.45

                NumberAnimation on height {
                    id: filling
                    running: false
                    from: 0
                    to: action.height
                    duration: root.holdFor
                    onFinished: { fill.height = 0; action.activated(); }
                }
            }
        }

        Shape {
            anchors { horizontalCenter: parent.horizontalCenter; top: parent.top; topMargin: 18 }
            width: 26
            height: 26
            preferredRendererType: Shape.CurveRenderer
            ShapePath {
                strokeColor: root.ink
                strokeWidth: 2.4
                fillColor: "transparent"
                capStyle: ShapePath.RoundCap
                joinStyle: ShapePath.RoundJoin
                PathSvg { path: action.icon }
            }
        }
        Text {
            anchors { horizontalCenter: parent.horizontalCenter; bottom: parent.bottom; bottomMargin: 14 }
            text: action.label
            color: root.ink
            font { pixelSize: 13; bold: true }
        }

        HoverHandler { id: hover }
        MouseArea {
            id: press
            anchors.fill: parent
            onPressed: if (action.hold) filling.restart()
            onReleased: if (action.hold) { filling.stop(); fill.height = 0; }
            onCanceled: { filling.stop(); fill.height = 0; }
            onClicked: if (!action.hold) action.activated()
        }
    }

    Row {
        id: row
        anchors.centerIn: parent
        spacing: 8

        Action { label: "Lock"; icon: "M6 12h14v11H6zM9 12V8a4 4 0 0 1 8 0v4"; onActivated: root.lock() }
        Action { label: "Sleep"; icon: "M22 15A9.5 9.5 0 1 1 11 4a7.5 7.5 0 0 0 11 11z"; onActivated: root.sleep() }
        Action { label: "Restart"; icon: "M21 13a8 8 0 1 1-2.6-5.9M21 3.5v5h-5"; hold: true; onActivated: root.restart() }
        Action { label: "Power off"; icon: "M13 3v9M7.5 6.5a8.5 8.5 0 1 0 11 0"; hold: true; onActivated: root.powerOff() }
    }
}

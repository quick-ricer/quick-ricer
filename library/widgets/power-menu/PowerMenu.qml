pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property int holdFor: 700

    implicitWidth: row.implicitWidth + 36
    implicitHeight: row.implicitHeight + 32
    radius: 36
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
        property real held: 0
        signal activated

        width: 76
        height: 98

        Rectangle {
            id: key
            anchors.horizontalCenter: parent.horizontalCenter
            width: 68
            height: 68
            radius: press.pressed ? 34 : 24
            color: Qt.alpha(root.ink, press.containsMouse ? 0.17 : 0.09)
            Behavior on radius { NumberAnimation { duration: 180; easing.type: Easing.OutCubic } }

            Shape {
                anchors.fill: parent
                visible: action.held > 0
                preferredRendererType: Shape.CurveRenderer
                ShapePath {
                    strokeColor: root.accent
                    strokeWidth: 4
                    fillColor: "transparent"
                    capStyle: ShapePath.RoundCap
                    PathAngleArc { centerX: 34; centerY: 34; radiusX: 32; radiusY: 32; startAngle: -90; sweepAngle: 360 * Math.max(0.001, action.held) }
                }
            }
            Shape {
                anchors.centerIn: parent
                width: 26
                height: 26
                preferredRendererType: Shape.CurveRenderer
                ShapePath {
                    strokeColor: action.hold ? root.accent : root.ink
                    strokeWidth: 2.2
                    fillColor: "transparent"
                    capStyle: ShapePath.RoundCap
                    joinStyle: ShapePath.RoundJoin
                    PathSvg { path: action.icon }
                }
            }
        }

        NumberAnimation {
            id: filling
            target: action
            property: "held"
            from: 0
            to: 1
            duration: root.holdFor
            onFinished: { action.held = 0; action.activated(); }
        }

        Text {
            anchors { horizontalCenter: parent.horizontalCenter; bottom: parent.bottom; bottomMargin: 2 }
            text: action.held > 0 ? "Hold" : action.label
            color: root.ink
            font { pixelSize: 13; weight: Font.Medium }
        }

        MouseArea {
            id: press
            anchors.fill: parent
            hoverEnabled: true
            onPressed: if (action.hold) filling.restart()
            onReleased: { filling.stop(); action.held = 0; }
            onCanceled: { filling.stop(); action.held = 0; }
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

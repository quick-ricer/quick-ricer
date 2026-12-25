pragma ComponentBehavior: Bound

import QtQuick
import Quickshell

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property string dateFormat: "ddd d"

    // The hand goes round once a day, with noon at the top.
    readonly property real hour: clock.hours + clock.minutes / 60
    readonly property real angle: hour * 15 + 180

    implicitWidth: 240
    implicitHeight: 240
    radius: width / 2
    color: ground

    SystemClock { id: clock; precision: SystemClock.Minutes }

    // Four marks an hour, so the hand can be read to about five minutes.
    Repeater {
        model: 96

        Item {
            id: mark
            required property int index
            readonly property bool whole: index % 4 === 0

            anchors.fill: parent
            rotation: index * 3.75

            Rectangle {
                anchors.horizontalCenter: parent.horizontalCenter
                y: 11
                width: mark.whole ? 2.5 : 1.5
                height: mark.whole ? 13 : 7
                radius: 1
                color: Qt.alpha(root.ink, mark.whole ? 0.85 : 0.4)
            }
        }
    }

    Repeater {
        model: 8

        Text {
            required property int index
            readonly property real turn: index * Math.PI / 4
            x: root.width / 2 + Math.sin(turn) * 79 - width / 2
            y: root.height / 2 - Math.cos(turn) * 79 - height / 2
            text: (index * 3 + 12) % 24
            color: root.ink
            font { pixelSize: index % 2 ? 14 : 18; weight: index % 2 ? Font.Medium : Font.DemiBold; features: { "tnum": 1 } }
        }
    }

    Text {
        anchors.horizontalCenter: parent.horizontalCenter
        // Out of the way of the hand, above or below the middle.
        y: Math.cos(root.angle * Math.PI / 180) > 0 ? 146 : 76
        text: Qt.formatDateTime(clock.date, root.dateFormat)
        color: Qt.alpha(root.ink, 0.78)
        font { pixelSize: 14; weight: Font.Medium }
    }

    Item {
        anchors.fill: parent
        rotation: root.angle

        Rectangle {
            anchors.horizontalCenter: parent.horizontalCenter
            y: 14
            width: 3.5
            height: 122
            radius: 1.75
            color: root.accent
        }
    }
    Rectangle { anchors.centerIn: parent; width: 14; height: 14; radius: 7; color: root.accent }
    Rectangle { anchors.centerIn: parent; width: 5; height: 5; radius: 2.5; color: root.ground }
}

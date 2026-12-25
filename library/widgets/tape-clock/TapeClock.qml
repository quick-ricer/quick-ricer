pragma ComponentBehavior: Bound

import QtQuick
import Quickshell

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property int hourWidth: 80
    property string hourFormat: "H"
    property string timeFormat: "HH:mm"

    readonly property real hour: clock.hours + clock.minutes / 60

    implicitWidth: 204
    implicitHeight: 38
    radius: 13
    color: ground

    SystemClock { id: clock; precision: SystemClock.Minutes }

    // The tape: an hour, then three quarters, over and over.
    Item {
        id: tape
        anchors.fill: parent
        clip: true
        opacity: hover.hovered ? 0 : 1

        Behavior on opacity { NumberAnimation { duration: 160 } }

        Repeater {
            model: 20

            Item {
                id: mark
                required property int index
                readonly property int quarters: (Math.floor(root.hour) - 2) * 4 + index
                readonly property bool whole: index % 4 === 0
                readonly property real away: (quarters / 4 - root.hour) * root.hourWidth

                x: root.width / 2 + away
                height: parent.height
                opacity: Math.max(0, 1 - Math.pow(away / (root.width / 2 - 8), 2))

                Text {
                    visible: mark.whole
                    anchors.horizontalCenter: parent.horizontalCenter
                    y: 5
                    text: Qt.formatTime(new Date(2000, 0, 1, (mark.quarters / 4 + 24) % 24), root.hourFormat)
                    color: root.ink
                    font { pixelSize: 14; weight: Font.DemiBold; features: { "tnum": 1 } }
                }
                Rectangle {
                    x: -1
                    y: parent.height - height
                    width: 2
                    height: mark.whole ? 10 : 6
                    radius: 1
                    color: Qt.alpha(root.ink, mark.whole ? 0.7 : 0.4)
                }
            }
        }
    }

    Rectangle {
        anchors { horizontalCenter: parent.horizontalCenter; bottom: parent.bottom }
        width: 4
        height: hover.hovered ? 3 : 15
        radius: 2
        color: root.accent

        Behavior on height { NumberAnimation { duration: 200; easing.type: Easing.OutCubic } }
    }

    Text {
        anchors.centerIn: parent
        text: Qt.formatDateTime(clock.date, root.timeFormat)
        color: root.ink
        opacity: hover.hovered ? 1 : 0
        font { pixelSize: 17; weight: Font.DemiBold; features: { "tnum": 1 } }

        Behavior on opacity { NumberAnimation { duration: 160 } }
    }

    HoverHandler { id: hover }
}

pragma ComponentBehavior: Bound

import QtQuick
import Quickshell

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property int away: 0

    readonly property date first: new Date(clock.date.getFullYear(), clock.date.getMonth() + away, 1)
    readonly property int starts: Qt.locale().firstDayOfWeek % 7
    readonly property int lead: (first.getDay() - starts + 7) % 7
    readonly property int days: new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
    readonly property int weeks: Math.ceil((lead + days) / 7)

    implicitWidth: 7 * 36 + 32
    implicitHeight: 92 + weeks * 34 + 12
    radius: 28
    color: ground

    Behavior on implicitHeight { NumberAnimation { duration: 160; easing.type: Easing.OutCubic } }

    SystemClock { id: clock; precision: SystemClock.Hours }

    WheelHandler {
        property real turned: 0
        onWheel: event => {
            turned += event.angleDelta.y;
            if (Math.abs(turned) < 120) return;
            root.away += turned > 0 ? -1 : 1;
            turned = 0;
        }
    }

    Text {
        x: 26
        y: 18
        text: root.first.toLocaleDateString(Qt.locale(), "MMMM")
        color: root.accent
        font { pixelSize: 24; weight: Font.DemiBold; letterSpacing: -0.4 }
        TapHandler { onTapped: root.away = 0 }
    }
    Text {
        anchors { right: parent.right; rightMargin: 26 }
        y: 26
        text: root.first.getFullYear()
        color: Qt.alpha(root.ink, 0.72)
        font.pixelSize: 15
    }

    Row {
        x: 16
        y: 62

        Repeater {
            model: 7

            Text {
                required property int index
                width: 36
                horizontalAlignment: Text.AlignHCenter
                text: Qt.locale().dayName((index + root.starts) % 7, Locale.NarrowFormat)
                color: Qt.alpha(root.ink, 0.72)
                font.pixelSize: 13
            }
        }
    }

    Grid {
        x: 16
        y: 88
        columns: 7

        Repeater {
            model: root.weeks * 7

            Item {
                id: cell
                required property int index
                readonly property int day: index - root.lead + 1
                readonly property bool inside: day >= 1 && day <= root.days
                readonly property bool today: root.away === 0 && day === clock.date.getDate()
                readonly property bool weekend: [0, 6].includes((index + root.starts) % 7)

                width: 36
                height: 34

                Rectangle {
                    anchors.centerIn: parent
                    width: 32
                    height: 32
                    radius: 11
                    visible: cell.inside && (cell.today || hover.hovered)
                    color: cell.today ? root.accent : Qt.alpha(root.ink, 0.12)
                }
                Text {
                    anchors.centerIn: parent
                    visible: cell.inside
                    text: cell.day
                    color: cell.today ? root.ground : Qt.alpha(root.ink, cell.weekend ? 0.7 : 1)
                    font { pixelSize: 14; weight: cell.today ? Font.DemiBold : Font.Normal }
                }
                HoverHandler { id: hover }
            }
        }
    }
}

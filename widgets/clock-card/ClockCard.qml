pragma ComponentBehavior: Bound

import QtQuick
import Quickshell

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property string timeFormat: "HH:mm"
    property string dateFormat: "d MMMM"

    readonly property int starts: Qt.locale().firstDayOfWeek % 7

    implicitWidth: Math.max(time.implicitWidth, week.width) + 52
    implicitHeight: 176
    radius: 34
    color: ground

    SystemClock { id: clock; precision: SystemClock.Minutes }

    Text {
        id: time
        x: 24
        y: 8
        text: Qt.formatDateTime(clock.date, root.timeFormat)
        color: root.accent
        font { pixelSize: 76; weight: Font.Bold; letterSpacing: -3; features: { "tnum": 1 } }
    }

    Text {
        x: 27
        y: 97
        text: Qt.formatDateTime(clock.date, root.dateFormat)
        color: root.ink
        font { pixelSize: 17; weight: Font.Medium }
    }

    Row {
        id: week
        x: 24
        y: 130
        spacing: 4

        Repeater {
            model: 7

            Rectangle {
                id: day
                required property int index
                readonly property int number: (index + root.starts) % 7
                readonly property bool today: number === clock.date.getDay()

                width: today ? 52 : 24
                height: 24
                radius: 12
                color: today ? root.ink : Qt.alpha(root.ink, 0.1)

                Text {
                    anchors.centerIn: parent
                    text: Qt.locale().dayName(day.number, day.today ? Locale.ShortFormat : Locale.NarrowFormat)
                    color: day.today ? root.ground : Qt.alpha(root.ink, 0.72)
                    font { pixelSize: 12; weight: day.today ? Font.DemiBold : Font.Medium }
                }
            }
        }
    }
}

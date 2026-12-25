pragma ComponentBehavior: Bound

import QtQuick
import Quickshell

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    readonly property int year: clock.date.getFullYear()
    readonly property int month: clock.date.getMonth()
    readonly property int day: clock.date.getDate()
    readonly property int length: number(11, 31)
    readonly property int today: number(month, day)

    // The day of the year, counting from 1. UTC, so the clocks changing makes no difference.
    function number(m: int, d: int): int {
        return Math.round((Date.UTC(year, m, d) - Date.UTC(year, 0, 0)) / 86400000);
    }

    implicitWidth: 354
    implicitHeight: 202
    radius: 30
    color: ground

    SystemClock { id: clock; precision: SystemClock.Hours }

    Text {
        x: 24
        y: 16
        text: root.year
        color: root.ink
        font { pixelSize: 20; weight: Font.DemiBold; features: { "tnum": 1 } }
    }
    Text {
        anchors { right: parent.right; rightMargin: 24 }
        y: 20
        readonly property int remaining: root.length - root.today
        text: remaining === 0 ? "Last day" : remaining === 1 ? "1 day left" : remaining + " days left"
        color: Qt.alpha(root.ink, 0.76)
        font.pixelSize: 14
    }

    // A row for each month.
    Repeater {
        model: 12

        Row {
            id: line
            required property int index
            readonly property int days: new Date(root.year, index + 1, 0).getDate()

            x: 24
            y: 52 + index * 11
            spacing: 4

            Repeater {
                model: line.days

                Item {
                    id: slot
                    required property int index
                    readonly property bool now: line.index === root.month && index + 1 === root.day
                    readonly property bool past: line.index < root.month || line.index === root.month && index + 1 < root.day

                    width: 6
                    height: 6

                    Rectangle {
                        anchors.centerIn: parent
                        width: slot.now ? 10 : 6
                        height: width
                        radius: width / 2
                        color: slot.now ? root.accent : Qt.alpha(root.ink, slot.past ? 0.82 : 0.2)
                    }
                }
            }
        }
    }
}

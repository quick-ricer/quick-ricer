import QtQuick
import Quickshell

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"

    readonly property var numbers: ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"]
    readonly property var steps: ["", "five past", "ten past", "quarter past", "twenty past", "twenty-five past", "half past", "twenty-five to", "twenty to", "quarter to", "ten to", "five to"]
    readonly property int five: Math.round((clock.hours * 60 + clock.minutes) / 5)
    readonly property string lead: steps[five % 12]
    readonly property string hour: numbers[(Math.floor(five / 12) + (five % 12 > 6 ? 1 : 0)) % 12]

    implicitWidth: Math.max(first.implicitWidth, second.implicitWidth) + 60
    implicitHeight: words.implicitHeight + 38
    radius: 34
    color: ground

    SystemClock { id: clock; precision: SystemClock.Minutes }

    Column {
        id: words
        x: 30
        y: 17
        spacing: -10

        Text {
            id: first
            text: root.lead || root.hour
            color: root.lead ? root.ink : root.accent
            font { pixelSize: 46; weight: Font.DemiBold; letterSpacing: -1.6 }
        }
        Text {
            id: second
            text: root.lead ? root.hour : "o’clock"
            color: root.lead ? root.accent : root.ink
            font: first.font
        }
    }
}

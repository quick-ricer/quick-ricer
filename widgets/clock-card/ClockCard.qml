import QtQuick
import Quickshell

Rectangle {
    id: root

    property color ground: "#0E1A21"
    property color ink: "#F3E9D6"
    property color accent: "#F2B84B"
    property string timeFormat: "HH:mm"
    property string dateFormat: "dddd, d MMMM"

    implicitWidth: Math.max(time.implicitWidth, date.implicitWidth) + 48
    implicitHeight: time.implicitHeight + date.implicitHeight + 36
    radius: 24
    color: ground

    SystemClock {
        id: clock
        precision: SystemClock.Minutes
    }

    Text {
        id: time
        x: 24
        y: 16
        text: Qt.formatDateTime(clock.date, root.timeFormat)
        color: root.accent
        font { pixelSize: 64; bold: true; letterSpacing: -2 }
    }

    Text {
        id: date
        anchors { left: time.left; top: time.bottom }
        text: Qt.formatDateTime(clock.date, root.dateFormat)
        color: root.ink
        font.pixelSize: 17
    }
}

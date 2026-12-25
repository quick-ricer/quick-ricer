pragma ComponentBehavior: Bound

import QtQuick
import Quickshell

Rectangle {
    id: root

    property color ground: "#0B0B0C"
    property color ink: "#F4F4F2"
    property color accent: "#F2383C"
    property int pitch: 12
    property bool twelveHour: false

    // Seven rows of five dots for each digit. One character is one row, in base 32.
    readonly property var digits: ["EHHHHHE", "4C4444E", "EH1248V", "V2421HE", "26AIV22", "VGU11HE", "68GUHHE", "V124888", "EHHEHHE", "EHHF12C"]
    readonly property int shownHour: twelveHour ? clock.hours % 12 || 12 : clock.hours
    readonly property var shown: [Math.floor(shownHour / 10), shownHour % 10, Math.floor(clock.minutes / 10), clock.minutes % 10]

    function lit(column: int, row: int): bool {
        const at = [0, 6, 14, 20].findIndex(start => column >= start && column < start + 5);
        return at >= 0 && (parseInt(digits[shown[at]][row], 32) >> (4 - (column - [0, 6, 14, 20][at])) & 1) === 1;
    }

    implicitWidth: 25 * pitch + 48
    implicitHeight: 7 * pitch + 48
    radius: 36
    color: ground

    SystemClock { id: clock; precision: SystemClock.Seconds }

    Grid {
        anchors.centerIn: parent
        columns: 25

        Repeater {
            model: 25 * 7

            Item {
                id: dot
                required property int index
                readonly property int column: index % 25
                readonly property int row: Math.floor(index / 25)
                readonly property bool colon: column === 12 && (row === 2 || row === 4)
                readonly property bool on: colon ? clock.seconds % 2 === 0 : root.lit(column, row)

                width: root.pitch
                height: root.pitch

                Rectangle {
                    anchors.centerIn: parent
                    // Whole, even sizes: Qt draws small circles with a fraction in them as squares.
                    width: 2 * Math.round(root.pitch * (dot.on || dot.colon ? 0.4 : 0.17))
                    height: width
                    radius: width / 2
                    color: dot.colon ? Qt.alpha(root.accent, dot.on ? 1 : 0.35) : Qt.alpha(root.ink, dot.on ? 1 : 0.2)

                    Behavior on width { NumberAnimation { duration: 260; easing.type: Easing.OutCubic } }
                    Behavior on color { ColorAnimation { duration: 260 } }
                }
            }
        }
    }
}

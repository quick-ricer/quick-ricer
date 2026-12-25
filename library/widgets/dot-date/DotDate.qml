pragma ComponentBehavior: Bound

import QtQuick
import Quickshell

Rectangle {
    id: root

    property color ground: "#0B0B0C"
    property color ink: "#F4F4F2"
    property color accent: "#F2383C"
    readonly property int across: 17
    readonly property int pitch: 10
    // Seven rows of five dots for each digit. One character is one row, in base 32.
    readonly property var digits: ["EHHHHHE", "4C4444E", "EH1248V", "V2421HE", "26AIV22", "VGU11HE", "68GUHHE", "V124888", "EHHEHHE", "EHHF12C"]
    readonly property int day: clock.date.getDate()
    readonly property int weekday: (clock.date.getDay() - Qt.locale().firstDayOfWeek + 7) % 7

    function lit(column: int, row: int): bool {
        const line = row - 4;
        if (line < 0 || line > 6)
            return false;
        const starts = day < 10 ? [6] : [3, 9];
        const at = starts.findIndex(start => column >= start && column < start + 5);
        return at >= 0 && (parseInt(digits[Number(String(day)[at])][line], 32) >> (4 - (column - starts[at])) & 1) === 1;
    }

    implicitWidth: across * pitch + 22
    implicitHeight: implicitWidth
    radius: width / 2
    color: ground

    SystemClock { id: clock; precision: SystemClock.Hours }

    // A round field of dots. The date is lit, and under it one dot for each day of the week.
    Repeater {
        model: root.across * root.across

        Rectangle {
            required property int index
            readonly property int column: index % root.across
            readonly property int row: Math.floor(index / root.across)
            readonly property bool week: row === 13 && column >= 5 && column <= 11
            readonly property bool today: week && column - 5 === root.weekday
            readonly property bool on: root.lit(column, row)

            visible: Math.hypot(column - 8, row - 8) < 8.7
            width: on || today ? 8 : week ? 6 : 4
            height: width
            radius: width / 2
            x: 11 + (column + 0.5) * root.pitch - width / 2
            y: 11 + (row + 0.5) * root.pitch - height / 2
            color: today ? root.accent : Qt.alpha(root.ink, on ? 1 : week ? 0.6 : 0.18)
        }
    }
}

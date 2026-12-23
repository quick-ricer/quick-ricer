import QtQuick
import Quickshell
import qs

Text {
    text: Qt.formatDateTime(clock.date, "ddd d MMM  HH:mm")
    color: Theme.ink
    font { pixelSize: 14; bold: true }

    SystemClock {
        id: clock
        precision: SystemClock.Minutes
    }
}

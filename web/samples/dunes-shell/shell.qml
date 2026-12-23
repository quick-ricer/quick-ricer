import QtQuick
import Quickshell
import qs.widgets

ShellRoot {
    // Bar
    PanelWindow {
        anchors { top: true; left: true; right: true }
        implicitHeight: 54
        color: "transparent"

        WorkspaceTrack { x: 12; y: 12 }
        TrackPill { anchors.horizontalCenter: parent.horizontalCenter; y: 12 }
        StatusBeads { anchors { right: parent.right; rightMargin: 12 } y: 10 }
    }

    // Quick tiles and notifications
    PanelWindow {
        anchors { top: true; right: true }
        margins { top: 8; right: 12 }
        implicitWidth: 352
        implicitHeight: side.implicitHeight
        color: "transparent"

        Column {
            id: side
            spacing: 10

            QuickTiles {}
            NotificationStack {}
        }
    }

    // Desktop clocks
    PanelWindow {
        anchors { bottom: true; left: true }
        margins { bottom: 24; left: 24 }
        implicitWidth: desk.implicitWidth
        implicitHeight: desk.implicitHeight
        color: "transparent"

        Row {
            id: desk
            spacing: 16

            DayArc {}
            ClockCard { anchors.bottom: parent.bottom }
        }
    }
}

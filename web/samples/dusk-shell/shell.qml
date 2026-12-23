import QtQuick
import Quickshell
import qs
import qs.widgets

ShellRoot {
    // Top bar
    PanelWindow {
        anchors { top: true; left: true; right: true }
        implicitHeight: 44
        color: "transparent"

        Rectangle {
            anchors { fill: parent; topMargin: 8; leftMargin: 8; rightMargin: 8 }
            radius: 12
            color: Theme.ground

            WorkspaceDots {
                anchors { left: parent.left; leftMargin: 2; verticalCenter: parent.verticalCenter }
                ground: Theme.ground
                ink: Theme.ink
                accent: Theme.accent
            }

            Clock { anchors.centerIn: parent }

            BatteryPill {
                anchors { right: parent.right; rightMargin: 2; verticalCenter: parent.verticalCenter }
                ground: "transparent"
                ink: Theme.ink
                accent: Theme.accent
            }
        }
    }

    // Quick settings
    PanelWindow {
        anchors { top: true; right: true }
        margins { top: 8; right: 8 }
        implicitWidth: panel.implicitWidth
        implicitHeight: panel.implicitHeight
        color: "transparent"

        QuickSettings { id: panel }
    }
}

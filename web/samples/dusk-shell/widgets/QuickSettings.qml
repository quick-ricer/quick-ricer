import QtQuick
import qs

Rectangle {
    id: root

    property int padding: 12
    property int gap: 10

    implicitWidth: column.implicitWidth + padding * 2
    implicitHeight: column.implicitHeight + padding * 2
    radius: 20
    color: Theme.ground

    Column {
        id: column
        anchors.centerIn: parent
        spacing: root.gap

        MediaCard {
            ground: Qt.lighter(Theme.ground, 1.35)
            ink: Theme.ink
            accent: Theme.accent
            radius: 12
        }
        VolumeSlider {
            width: 340
            ground: Qt.lighter(Theme.ground, 1.35)
            ink: Theme.ink
            accent: Theme.accent
            radius: 12
        }
    }
}

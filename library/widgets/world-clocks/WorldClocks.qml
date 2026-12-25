pragma ComponentBehavior: Bound

import QtQuick
import Quickshell

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    // Hours ahead of UTC. Change them yourself where the clocks go forward and back.
    property var places: [
        { name: "São Paulo", ahead: -3 },
        { name: "Nairobi", ahead: 3 },
        { name: "Delhi", ahead: 5.5 },
        { name: "Tokyo", ahead: 9 }
    ]
    property string timeFormat: "HH:mm"

    readonly property real utc: clock.date.getUTCHours() + clock.date.getUTCMinutes() / 60

    function clockTime(hour: real): string {
        return Qt.formatTime(new Date(2000, 0, 1, Math.floor(hour), Math.round(hour % 1 * 60)), root.timeFormat);
    }

    implicitWidth: 372
    implicitHeight: places.length * 36 + 28
    radius: 28
    color: ground

    SystemClock { id: clock; precision: SystemClock.Minutes }

    Column {
        x: 22
        y: 14

        Repeater {
            model: root.places

            Item {
                id: place
                required property var modelData
                readonly property real hour: (root.utc + modelData.ahead + 48) % 24
                readonly property bool day: hour >= 6 && hour < 18

                width: root.width - 44
                height: 36

                Text {
                    width: 92
                    anchors.verticalCenter: parent.verticalCenter
                    text: place.modelData.name
                    elide: Text.ElideRight
                    color: root.ink
                    font { pixelSize: 15; weight: Font.Medium }
                }

                // Midnight to midnight, with the daylight hours standing out.
                Rectangle {
                    id: strip
                    x: 100
                    width: parent.width - x - 62
                    height: 8
                    radius: 4
                    anchors.verticalCenter: parent.verticalCenter
                    color: Qt.alpha(root.ink, 0.14)

                    Rectangle { x: parent.width / 4; width: parent.width / 2; height: parent.height; radius: 4; color: Qt.alpha(root.accent, 0.42) }
                    Rectangle {
                        x: parent.width * place.hour / 24 - width / 2
                        anchors.verticalCenter: parent.verticalCenter
                        width: 16
                        height: 16
                        radius: 8
                        color: place.day ? root.accent : root.ink
                        border { width: 3; color: root.ground }
                    }
                }
                Text {
                    anchors { right: parent.right; verticalCenter: parent.verticalCenter }
                    text: root.clockTime(place.hour)
                    color: root.ink
                    font { pixelSize: 16; weight: Font.DemiBold; features: { "tnum": 1 } }
                }
            }
        }
    }
}

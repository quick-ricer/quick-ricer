import QtQuick
import Quickshell.Services.UPower

Rectangle {
    id: root

    property color ground: "#0E1A21"
    property color ink: "#F3E9D6"
    property color accent: "#F2B84B"
    property color alert: "#FF8A66"
    property int lowAt: 15

    readonly property UPowerDevice battery: UPower.displayDevice
    readonly property int percent: Math.round((battery?.percentage ?? 0) * 100)
    readonly property bool charging: battery?.state === UPowerDeviceState.Charging
    readonly property color level: charging ? accent : percent <= lowAt ? alert : ink

    visible: battery?.isLaptopBattery ?? false
    implicitWidth: row.implicitWidth + 24
    implicitHeight: 32
    radius: height / 2
    color: ground

    Row {
        id: row
        anchors.centerIn: parent
        spacing: 8

        Item {
            width: 27
            height: 13
            anchors.verticalCenter: parent.verticalCenter

            Rectangle {
                width: 24
                height: 13
                radius: 4
                color: "transparent"
                border { width: 1.5; color: root.level }

                Rectangle {
                    x: 3
                    y: 3
                    width: Math.max(2, 18 * root.percent / 100)
                    height: 7
                    radius: 2
                    color: root.level

                    Behavior on width { NumberAnimation { duration: 200; easing.type: Easing.OutCubic } }
                }
            }

            Rectangle {
                x: 25
                y: 4
                width: 2
                height: 5
                radius: 1
                color: root.level
            }
        }

        Text {
            text: root.percent + "%" + (root.charging ? " +" : "")
            color: root.level
            font { pixelSize: 14; bold: true }
        }
    }
}

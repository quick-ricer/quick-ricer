import QtQuick
import Quickshell.Services.UPower

Item {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property color alert: "#F07A5E"
    property int lowAt: 15

    readonly property UPowerDevice battery: UPower.displayDevice
    readonly property real level: Math.max(0, Math.min(1, battery?.percentage ?? 0))
    readonly property int percent: Math.round(level * 100)
    readonly property bool charging: battery?.state === UPowerDeviceState.Charging
    readonly property bool low: percent <= lowAt && !charging
    readonly property color fill: low ? alert : charging ? accent : ink

    visible: battery?.isLaptopBattery ?? false
    implicitWidth: 65
    implicitHeight: 28

    component Label: Text {
        width: cell.width
        height: cell.height
        horizontalAlignment: Text.AlignHCenter
        verticalAlignment: Text.AlignVCenter
        text: (root.charging ? "+" : "") + root.percent
        font { pixelSize: 14; weight: Font.DemiBold }
    }

    Rectangle {
        id: cell
        width: 60
        height: 28
        radius: 10
        color: root.ground

        Label { color: root.ink }

        // The same number again in the opposite color, cut off where the charge ends.
        Item {
            width: Math.max(6, cell.width * root.level)
            height: cell.height
            clip: true

            Rectangle {
                width: cell.width
                height: cell.height
                radius: cell.radius
                color: root.fill

                SequentialAnimation on opacity {
                    running: root.low
                    loops: Animation.Infinite
                    onStopped: parent.opacity = 1
                    NumberAnimation { to: 0.45; duration: 700; easing.type: Easing.InOutSine }
                    NumberAnimation { to: 1; duration: 700; easing.type: Easing.InOutSine }
                }
            }
            Label { color: root.ground }

            Behavior on width { NumberAnimation { duration: 260; easing.type: Easing.OutCubic } }
        }
    }

    Rectangle {
        anchors { left: cell.right; leftMargin: 2; verticalCenter: parent.verticalCenter }
        width: 3
        height: 10
        radius: 1.5
        color: root.percent >= 98 ? root.fill : root.ground
    }
}

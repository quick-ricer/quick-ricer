pragma ComponentBehavior: Bound

import QtQuick
import Quickshell
import Quickshell.Services.UPower

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property string timeFormat: "HH:mm"
    property int most: 12

    readonly property UPowerDevice battery: UPower.displayDevice
    readonly property int percent: Math.round((battery?.percentage ?? 0) * 100)
    readonly property bool charging: battery?.state === UPowerDeviceState.Charging
    readonly property bool full: battery?.state === UPowerDeviceState.FullyCharged
    readonly property real remaining: Math.max(0, (charging ? battery?.timeToFull : battery?.timeToEmpty) ?? 0)
    readonly property real hours: Math.min(most, remaining / 3600)
    readonly property date end: new Date(clock.date.getTime() + remaining * 1000)

    function duration(seconds: real): string {
        const minutes = Math.round(seconds / 60);
        return [Math.floor(minutes / 60) + " h", minutes % 60 + " min"].filter(part => !part.startsWith("0 ")).join(" ") || "Under a minute";
    }

    visible: battery?.isLaptopBattery ?? false
    implicitWidth: 336
    implicitHeight: 158
    radius: 28
    color: ground

    SystemClock { id: clock; precision: SystemClock.Minutes }

    Text {
        x: 22
        y: 16
        text: root.full ? "Fully charged" : root.remaining === 0 ? root.percent + "%" : root.remaining >= 86400 ? "Over a day left" : (root.charging ? "Full by " : "Lasts until ") + Qt.formatDateTime(root.end, root.timeFormat)
        color: root.ink
        font { pixelSize: 25; weight: Font.DemiBold; letterSpacing: -0.4; features: { "tnum": 1 } }
    }
    Text {
        x: 22
        y: 50
        text: [root.percent + "%", root.remaining > 0 ? root.duration(root.remaining) : "", !root.full && Math.abs(root.battery?.changeRate ?? 0) >= 0.1 ? Math.abs(root.battery.changeRate).toFixed(1) + " W" : ""].filter(Boolean).join("  ·  ")
        color: Qt.alpha(root.ink, 0.74)
        font { pixelSize: 14; features: { "tnum": 1 } }
    }

    // One block for each hour that is left. The last is as long as its part of an hour.
    Row {
        id: runway
        x: 22
        y: 88
        spacing: 4
        readonly property int blocks: Math.max(1, Math.ceil(root.hours))
        readonly property real unit: (root.width - 44 - (blocks - 1) * spacing) / Math.max(1, root.hours)

        Repeater {
            model: runway.blocks

            Item {
                id: block
                required property int index
                readonly property real part: root.hours > 0 ? Math.min(1, root.hours - index) : root.percent / 100

                width: Math.max(4, runway.unit * part)
                height: 46

                Rectangle {
                    width: parent.width
                    height: 26
                    radius: Math.min(8, width / 2)
                    color: block.index === 0 ? root.accent : Qt.alpha(root.accent, Math.max(0.3, 0.85 - block.index * 0.12))
                }
                Text {
                    y: 30
                    visible: root.hours > 0 && parent.width >= implicitWidth && (runway.blocks <= 6 || block.index % 2 === 0)
                    text: block.index === 0 ? "Now" : "+" + block.index + " h"
                    color: Qt.alpha(root.ink, 0.74)
                    font.pixelSize: 13
                }
            }
        }
    }
}

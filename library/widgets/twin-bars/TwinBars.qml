pragma ComponentBehavior: Bound

import QtQuick
import Quickshell.Io

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property color alert: "#F07A5E"
    property int every: 2000
    property int highAt: 90

    property real processor: 0
    property real memory: 0
    property var before: null
    property bool measured: false

    function readProcessor(text: string): void {
        const n = text.split("\n")[0].trim().split(/\s+/).slice(1).map(Number);
        const total = n.slice(0, 8).reduce((a, b) => a + b, 0);
        const idle = n[3] + (n[4] || 0);
        if (before && total > before.total) {
            processor = Math.max(0, Math.min(1, 1 - (idle - before.idle) / (total - before.total)));
            measured = true;
        }
        before = { total, idle };
    }
    function readMemory(text: string): void {
        const amount = name => Number(new RegExp(name + ":\\s+(\\d+)").exec(text)?.[1] ?? 0);
        const total = amount("MemTotal");
        if (total > 0)
            memory = 1 - amount("MemAvailable") / total;
    }

    implicitWidth: 218
    implicitHeight: 34
    radius: 12
    color: ground

    FileView { id: stat; path: "/proc/stat"; onLoaded: root.readProcessor(text()) }
    FileView { id: info; path: "/proc/meminfo"; onLoaded: root.readMemory(text()) }
    Timer {
        // Processor use is the change between two readings, so the second one comes soon.
        interval: root.measured ? root.every : 250
        repeat: true
        running: root.visible
        onTriggered: { stat.reload(); info.reload(); }
    }

    // Two halves growing out from the middle: the processor to the left, memory to the right.
    component Half: Item {
        id: half
        property real value
        property bool leftward: false
        readonly property bool high: value * 100 >= root.highAt

        width: root.width / 2
        height: root.height

        Rectangle {
            id: track
            x: half.leftward ? parent.width - width - 1.5 : 1.5
            anchors.verticalCenter: parent.verticalCenter
            width: 60
            height: 12
            radius: 3
            color: Qt.alpha(root.ink, 0.14)

            Rectangle {
                x: half.leftward ? parent.width - width : 0
                width: Math.max(3, parent.width * half.value)
                height: parent.height
                radius: 3
                color: half.high ? root.alert : half.leftward ? root.accent : root.ink

                Behavior on width { NumberAnimation { duration: 400; easing.type: Easing.OutCubic } }
                Behavior on color { ColorAnimation { duration: 200 } }
            }
        }
        Text {
            x: half.leftward ? track.x - width - 9 : track.x + track.width + 9
            anchors.verticalCenter: parent.verticalCenter
            text: Math.round(half.value * 100)
            color: half.high ? root.alert : root.ink
            font { pixelSize: 14; weight: Font.DemiBold; features: { "tnum": 1 } }
        }
    }

    Half { leftward: true; value: root.processor }
    Half { x: root.width / 2; value: root.memory }
}

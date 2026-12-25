pragma ComponentBehavior: Bound

import QtQuick
import Quickshell.Io

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property int every: 1000
    property int samples: 34
    property int blocks: 17

    property var history: []
    property real processor: 0
    property real memory: 0
    property var before: null

    function readProcessor(text: string): void {
        const n = text.split("\n")[0].trim().split(/\s+/).slice(1).map(Number);
        const total = n.slice(0, 8).reduce((a, b) => a + b, 0);
        const idle = n[3] + (n[4] || 0);
        if (before && total > before.total) {
            processor = Math.max(0, Math.min(1, 1 - (idle - before.idle) / (total - before.total)));
            history = [...history, processor].slice(-samples);
        }
        before = { total, idle };
    }
    function readMemory(text: string): void {
        const amount = name => Number(new RegExp(name + ":\\s+(\\d+)").exec(text)?.[1] ?? 0);
        const total = amount("MemTotal");
        if (total > 0)
            memory = 1 - amount("MemAvailable") / total;
    }

    implicitWidth: 300
    implicitHeight: 156
    radius: 26
    color: ground

    FileView { id: stat; path: "/proc/stat"; onLoaded: root.readProcessor(text()) }
    FileView { id: info; path: "/proc/meminfo"; onLoaded: root.readMemory(text()) }
    Timer {
        interval: root.every
        repeat: true
        running: root.visible
        onTriggered: { stat.reload(); info.reload(); }
    }

    component Heading: Item {
        id: heading
        property string name
        property real value
        x: 20
        width: root.width - 40
        height: 20
        Text { text: heading.name; color: Qt.alpha(root.ink, 0.75); font.pixelSize: 14 }
        Text { anchors.right: parent.right; text: Math.round(heading.value * 100) + "%"; color: root.ink; font { pixelSize: 14; weight: Font.DemiBold } }
    }

    Heading { y: 16; name: "Processor"; value: root.processor }

    Row {
        x: 20
        y: 42
        height: 40
        spacing: 3

        Repeater {
            model: root.samples

            Item {
                id: slot
                required property int index
                readonly property real value: root.history[index - (root.samples - root.history.length)] ?? 0

                width: (root.width - 40 - (root.samples - 1) * 3) / root.samples
                height: 40

                Rectangle {
                    anchors.bottom: parent.bottom
                    width: parent.width
                    height: Math.max(width, 40 * slot.value)
                    radius: width / 2
                    color: slot.index === root.samples - 1 ? root.accent : Qt.alpha(root.ink, 0.2 + 0.5 * slot.index / root.samples)
                }
            }
        }
    }

    Heading { y: 96; name: "Memory"; value: root.memory }

    Row {
        x: 20
        y: 122
        spacing: 4

        Repeater {
            model: root.blocks

            Rectangle {
                required property int index
                width: (root.width - 40 - (root.blocks - 1) * 4) / root.blocks
                height: 14
                radius: 4
                color: index < Math.round(root.memory * root.blocks) ? root.accent : Qt.alpha(root.ink, 0.16)
                Behavior on color { ColorAnimation { duration: 200 } }
            }
        }
    }
}

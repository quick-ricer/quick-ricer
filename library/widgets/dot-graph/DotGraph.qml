pragma ComponentBehavior: Bound

import QtQuick
import Quickshell.Io

Rectangle {
    id: root

    property color ground: "#0B0B0C"
    property color ink: "#F4F4F2"
    property color accent: "#F2383C"
    property int every: 1000
    readonly property int across: 28
    readonly property int up: 8

    property var history: []
    property var before: null
    readonly property real now: history[history.length - 1] ?? 0

    function read(text: string): void {
        const n = text.split("\n")[0].trim().split(/\s+/).slice(1).map(Number);
        const total = n.slice(0, 8).reduce((a, b) => a + b, 0);
        const idle = n[3] + (n[4] || 0);
        if (before && total > before.total)
            history = [...history, Math.max(0, Math.min(1, 1 - (idle - before.idle) / (total - before.total)))].slice(-across);
        before = { total, idle };
    }

    implicitWidth: across * 10 + 44
    implicitHeight: 154
    radius: 30
    color: ground

    FileView { id: stat; path: "/proc/stat"; onLoaded: root.read(text()) }
    // Use is the change between two readings, so the second one comes soon.
    Timer { interval: root.history.length ? root.every : 250; repeat: true; running: root.visible; onTriggered: stat.reload() }

    Text {
        x: 24
        y: 18
        text: "Processor"
        color: Qt.alpha(root.ink, 0.78)
        font.pixelSize: 15
    }
    Text {
        anchors { right: parent.right; rightMargin: 24 }
        y: 14
        text: Math.round(root.now * 100) + "%"
        color: root.ink
        font { pixelSize: 20; weight: Font.DemiBold; features: { "tnum": 1 } }
    }

    Row {
        x: 22
        y: 52

        Repeater {
            model: root.across

            Item {
                id: line
                required property int index
                readonly property real value: root.history[index - (root.across - root.history.length)] ?? 0
                readonly property int tall: Math.ceil(value * root.up)

                width: 10
                height: root.up * 10

                Repeater {
                    model: root.up

                    Item {
                        id: dot
                        required property int index
                        readonly property bool on: root.up - index <= line.tall
                        y: index * 10
                        width: 10
                        height: 10

                        Rectangle {
                            anchors.centerIn: parent
                            width: dot.on ? 8 : 4
                            height: width
                            radius: width / 2
                            color: !dot.on ? Qt.alpha(root.ink, 0.18) : line.index === root.across - 1 ? root.accent : root.ink
                        }
                    }
                }
            }
        }
    }
}

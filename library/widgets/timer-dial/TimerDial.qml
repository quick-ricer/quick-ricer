pragma ComponentBehavior: Bound

import QtQuick

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property int minutes: 25

    // Seconds left, and when that will have run out.
    property real remaining: minutes * 60
    property double end: 0
    property bool running: false
    readonly property bool done: remaining === 0
    readonly property real turn: remaining / 3600

    signal finished

    function toggle(): void {
        if (done) {
            remaining = minutes * 60;
            return;
        }
        end = Date.now() + remaining * 1000;
        running = !running;
    }
    function set(value: int): void {
        minutes = Math.max(1, Math.min(60, value));
        remaining = minutes * 60;
        end = Date.now() + remaining * 1000;
    }

    implicitWidth: 236
    implicitHeight: 236
    radius: width / 2
    color: ground

    Timer {
        interval: 200
        repeat: true
        running: root.running
        onTriggered: {
            root.remaining = Math.max(0, (root.end - Date.now()) / 1000);
            if (root.done) {
                root.running = false;
                root.finished();
            }
        }
    }

    Repeater {
        model: 60

        Item {
            id: tick
            required property int index
            readonly property bool lit: index < root.turn * 60

            anchors.fill: parent
            rotation: index * 6

            Rectangle {
                anchors.horizontalCenter: parent.horizontalCenter
                y: 12
                width: 4
                height: tick.index % 5 ? 14 : 20
                radius: 2
                color: tick.lit ? root.accent : Qt.alpha(root.ink, 0.18)

                Behavior on color { ColorAnimation { duration: 140 } }
            }
        }
    }

    // The end of the lit part can be taken hold of.
    Item {
        anchors.fill: parent
        rotation: root.turn * 360

        Rectangle {
            anchors.horizontalCenter: parent.horizontalCenter
            y: 38
            width: 10
            height: 10
            radius: 5
            color: root.ink
        }
    }

    MouseArea {
        anchors.fill: parent
        property bool turning: false
        onPressed: mouse => turning = Math.hypot(mouse.x - width / 2, mouse.y - height / 2) > 68
        onPositionChanged: mouse => { if (turning) aim(mouse); }
        onClicked: mouse => turning ? aim(mouse) : root.toggle()
        onWheel: wheel => root.set(root.minutes + Math.sign(wheel.angleDelta.y))

        function aim(mouse: var): void {
            const angle = Math.atan2(mouse.x - width / 2, height / 2 - mouse.y) / Math.PI * 180;
            const value = Math.round(((angle + 360) % 360) / 6) || 60;
            // Going past the top stops there instead of jumping between 1 and 60.
            if (Math.abs(value - root.minutes) < 45)
                root.set(value);
        }
    }

    Column {
        anchors.centerIn: parent
        spacing: 1

        Text {
            anchors.horizontalCenter: parent.horizontalCenter
            readonly property int seconds: Math.ceil(root.remaining)
            text: Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
            color: root.ink
            font { pixelSize: 40; weight: Font.DemiBold; letterSpacing: -1; features: { "tnum": 1 } }

            SequentialAnimation on opacity {
                running: root.done
                loops: Animation.Infinite
                onStopped: parent.opacity = 1
                NumberAnimation { to: 0.35; duration: 500 }
                NumberAnimation { to: 1; duration: 500 }
            }
        }
        Text {
            anchors.horizontalCenter: parent.horizontalCenter
            text: root.done ? "Reset" : root.running ? "Pause" : "Start"
            color: root.accent
            font { pixelSize: 15; weight: Font.DemiBold }
        }
    }
}

import QtQuick
import QtQuick.Shapes
import Quickshell.Services.Pipewire

Rectangle {
    id: root

    property color ground: "#0E1A21"
    property color ink: "#F3E9D6"
    property color accent: "#F2B84B"
    property real step: 0.05

    readonly property PwNodeAudio audio: Pipewire.defaultAudioSink?.audio ?? null
    readonly property real volume: Math.min(1, audio?.volume ?? 0)
    readonly property bool muted: audio?.muted ?? true

    function setVolume(value: real): void {
        if (!audio)
            return;
        audio.muted = false;
        audio.volume = Math.max(0, Math.min(1, value));
    }

    implicitWidth: 260
    implicitHeight: 48
    radius: height / 2
    color: ground
    opacity: audio ? 1 : 0.5

    PwObjectTracker { objects: [Pipewire.defaultAudioSink] }

    WheelHandler { onWheel: event => root.setVolume(root.volume + (event.angleDelta.y > 0 ? root.step : -root.step)) }

    Item {
        id: speaker
        width: 48
        height: parent.height

        Shape {
            anchors.centerIn: parent
            width: 20
            height: 20
            preferredRendererType: Shape.CurveRenderer

            ShapePath {
                strokeWidth: -1
                fillColor: root.ink
                PathSvg { path: "M2 7h4l5-4v14l-5-4H2z" }
            }
            ShapePath {
                strokeColor: root.ink
                strokeWidth: 2
                fillColor: "transparent"
                capStyle: ShapePath.RoundCap
                PathSvg { path: root.muted ? "M14 8l4 4M18 8l-4 4" : "M14 7.5a4 4 0 0 1 0 5M16.5 5a7.5 7.5 0 0 1 0 10" }
            }
        }

        TapHandler { onTapped: if (root.audio) root.audio.muted = !root.audio.muted }
    }

    Item {
        id: track
        anchors { left: speaker.right; right: label.left; rightMargin: 12; verticalCenter: parent.verticalCenter }
        height: parent.height

        Rectangle {
            anchors.verticalCenter: parent.verticalCenter
            width: parent.width
            height: 8
            radius: 4
            color: Qt.alpha(root.ink, 0.18)

            Rectangle {
                width: parent.width * root.volume
                height: parent.height
                radius: 4
                color: root.muted ? Qt.alpha(root.ink, 0.4) : root.accent
            }
        }

        MouseArea {
            anchors.fill: parent
            onPressed: mouse => root.setVolume(mouse.x / width)
            onPositionChanged: mouse => root.setVolume(mouse.x / width)
        }
    }

    Text {
        id: label
        anchors { right: parent.right; rightMargin: 18; verticalCenter: parent.verticalCenter }
        width: 36
        horizontalAlignment: Text.AlignRight
        text: root.muted ? "off" : Math.round(root.volume * 100) + "%"
        color: root.ink
        font { pixelSize: 14; bold: true }
    }
}

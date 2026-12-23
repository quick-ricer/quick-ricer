pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell.Services.Pipewire

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property real step: 0.05
    property int bars: 26

    readonly property PwNodeAudio audio: Pipewire.defaultAudioSink?.audio ?? null
    readonly property real volume: Math.max(0, Math.min(1, audio?.volume ?? 0))
    readonly property bool muted: audio?.muted ?? true

    function setVolume(value: real): void {
        if (!audio)
            return;
        audio.muted = false;
        audio.volume = Math.max(0, Math.min(1, value));
    }

    implicitWidth: 300
    implicitHeight: 64
    radius: 22
    color: ground
    opacity: audio ? 1 : 0.5

    PwObjectTracker { objects: [Pipewire.defaultAudioSink] }

    WheelHandler { onWheel: event => root.setVolume(root.volume + (event.angleDelta.y > 0 ? root.step : -root.step)) }

    Item {
        id: speaker
        x: 6
        width: 48
        height: parent.height

        Shape {
            anchors.centerIn: parent
            width: 20
            height: 20
            preferredRendererType: Shape.CurveRenderer

            ShapePath {
                strokeWidth: 1.8
                strokeColor: root.ink
                fillColor: root.ink
                joinStyle: ShapePath.RoundJoin
                PathSvg { path: "M3 8h3l4-3.5v11L6 12H3z" }
            }
            ShapePath {
                strokeColor: root.ink
                strokeWidth: 1.8
                fillColor: "transparent"
                capStyle: ShapePath.RoundCap
                PathSvg { path: root.muted ? "M13.5 8l4 4M17.5 8l-4 4" : "M13.5 7.5a3.5 3.5 0 0 1 0 5M16 5.5a6.5 6.5 0 0 1 0 9" }
            }
        }

        TapHandler { onTapped: if (root.audio) root.audio.muted = !root.audio.muted }
    }

    Item {
        id: ramp
        anchors { left: speaker.right; right: label.left; rightMargin: 14 }
        height: parent.height

        Row {
            id: row
            readonly property real pitch: parent.width / root.bars
            y: 14
            height: 36

            Repeater {
                model: root.bars

                Item {
                    id: slot
                    required property int index
                    readonly property bool lit: index < Math.round(root.volume * root.bars)

                    width: row.pitch
                    height: row.height

                    Rectangle {
                        anchors.bottom: parent.bottom
                        width: 4
                        height: 6 + 30 * slot.index / (root.bars - 1)
                        radius: 2
                        color: !slot.lit ? Qt.alpha(root.ink, 0.18) : root.muted ? Qt.alpha(root.ink, 0.45) : root.accent

                        Behavior on color { ColorAnimation { duration: 120 } }
                    }
                }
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
        anchors { right: parent.right; rightMargin: 20; verticalCenter: parent.verticalCenter }
        width: 32
        horizontalAlignment: Text.AlignRight
        text: root.muted ? "off" : Math.round(root.volume * 100)
        color: root.ink
        font { pixelSize: 17; weight: Font.DemiBold }
    }
}

import QtQuick
import QtQuick.Shapes
import Quickshell.Services.Pipewire

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    readonly property PwNodeAudio audio: Pipewire.defaultAudioSource?.audio ?? null
    readonly property bool live: audio !== null && !audio.muted

    visible: audio !== null
    implicitWidth: 92
    implicitHeight: 34
    radius: height / 2
    color: live ? accent : ground

    Behavior on color { ColorAnimation { duration: 200 } }

    PwObjectTracker { objects: [Pipewire.defaultAudioSource] }

    Shape {
        x: 11
        anchors.verticalCenter: parent.verticalCenter
        width: 20
        height: 20
        preferredRendererType: Shape.CurveRenderer
        ShapePath {
            strokeWidth: 1.8
            strokeColor: root.live ? root.ground : root.ink
            fillColor: "transparent"
            capStyle: ShapePath.RoundCap
            joinStyle: ShapePath.RoundJoin
            PathSvg { path: "M7.5 5A2.5 2.5 0 0 1 12.5 5V9.5A2.5 2.5 0 0 1 7.5 9.5ZM4.5 9.5A5.5 5.5 0 0 0 15.5 9.5M10 15V17.5" + (root.live ? "" : "M3.5 3.5L16.5 16.5") }
        }
    }
    Text {
        x: 38
        anchors.verticalCenter: parent.verticalCenter
        text: root.live ? "Live" : "Muted"
        color: root.live ? root.ground : root.ink
        font { pixelSize: 14; weight: Font.DemiBold }
    }

    scale: press.pressed ? 0.95 : 1
    Behavior on scale { NumberAnimation { duration: 90 } }
    TapHandler { id: press; onTapped: root.audio.muted = !root.audio.muted }
}

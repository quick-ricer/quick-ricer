import QtQuick
import Quickshell.Services.Pipewire

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    // Milliseconds until it fades. 0 keeps it on screen.
    property int hideAfter: 0
    property string name: "Volume"

    readonly property PwNodeAudio audio: Pipewire.defaultAudioSink?.audio ?? null
    readonly property bool muted: audio?.muted ?? false
    readonly property real level: muted ? 0 : Math.max(0, Math.min(1, audio?.volume ?? 0))
    property bool shown: hideAfter === 0

    function show(): void {
        shown = true;
        if (hideAfter > 0)
            fade.restart();
    }

    implicitWidth: 268
    implicitHeight: 52
    radius: height / 2
    color: ground
    opacity: shown ? 1 : 0
    scale: shown ? 1 : 0.92

    Behavior on opacity { NumberAnimation { duration: 180 } }
    Behavior on scale { NumberAnimation { duration: 220; easing.type: Easing.OutCubic } }

    PwObjectTracker { objects: [Pipewire.defaultAudioSink] }
    Timer { id: fade; interval: root.hideAfter; onTriggered: root.shown = false }
    Connections {
        target: root.audio
        function onVolumeChanged(): void { root.show(); }
        function onMutedChanged(): void { root.show(); }
    }

    component Words: Item {
        id: words
        property color tone
        width: root.width
        height: root.height
        Text {
            x: 24
            anchors.verticalCenter: parent.verticalCenter
            text: root.name
            color: words.tone
            font { pixelSize: 16; weight: Font.DemiBold }
        }
        Text {
            anchors { right: parent.right; rightMargin: 24; verticalCenter: parent.verticalCenter }
            text: root.muted ? "Muted" : Math.round(root.level * 100)
            color: words.tone
            font { pixelSize: 16; weight: Font.DemiBold; features: { "tnum": 1 } }
        }
    }

    Words { tone: root.ink }

    // The same words in the opposite color, cut off where the level ends.
    Item {
        width: parent.width * root.level
        height: parent.height
        clip: true

        Rectangle { width: root.width; height: root.height; radius: root.radius; color: root.accent }
        Words { tone: root.ground }

        Behavior on width { NumberAnimation { duration: 160; easing.type: Easing.OutCubic } }
    }
}

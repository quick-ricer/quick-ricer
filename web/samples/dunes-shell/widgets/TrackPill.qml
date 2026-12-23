pragma ComponentBehavior: Bound

import QtQuick
import Quickshell.Services.Mpris
import qs

Rectangle {
    id: root

    property color ground: Theme.ground
    property color ink: Theme.ink
    property color accent: Theme.accent
    property int longest: 220

    readonly property MprisPlayer player: Mpris.players.values.find(p => p.isPlaying) ?? Mpris.players.values[0] ?? null
    readonly property bool playing: player?.isPlaying ?? false
    readonly property real progress: player && player.lengthSupported && player.length > 0 ? Math.min(1, player.position / player.length) : 0

    visible: player !== null
    implicitWidth: row.width + 26
    implicitHeight: 34
    radius: height / 2
    color: ground

    // Players don't announce every position change, so ask while playing.
    Timer {
        interval: 1000
        repeat: true
        running: root.playing
        onTriggered: root.player.positionChanged()
    }

    Item {
        width: parent.width * root.progress
        height: parent.height
        clip: true
        Rectangle { width: root.width; height: root.height; radius: root.radius; color: Qt.alpha(root.accent, 0.28) }
    }

    Row {
        id: row
        x: 13
        height: parent.height
        spacing: 10

        Row {
            id: bars
            height: 14
            anchors.verticalCenter: parent.verticalCenter
            spacing: 2.5

            // Nine steps a second look alive and leave the graphics card asleep in between.
            property int beat: 0
            Timer { interval: 110; repeat: true; running: root.playing && root.visible; onTriggered: bars.beat++ }

            Repeater {
                model: [1.1, 0.7, 0.9, 1.3]

                Rectangle {
                    required property real modelData
                    required property int index

                    anchors.verticalCenter: parent.verticalCenter
                    width: 3
                    height: root.playing ? 9 + 5 * Math.sin(bars.beat * modelData + index * 1.7) : 4
                    radius: 1.5
                    color: root.accent
                }
            }
        }

        Text {
            anchors.verticalCenter: parent.verticalCenter
            width: Math.min(implicitWidth, root.longest)
            text: [root.player?.trackTitle, root.player?.trackArtist].filter(Boolean).join("  ·  ") || "Untitled"
            elide: Text.ElideRight
            color: root.ink
            opacity: root.playing ? 1 : 0.7
            font { pixelSize: 14; weight: Font.Medium }
        }
    }

    TapHandler { onTapped: if (root.player?.canTogglePlaying) root.player.togglePlaying() }
    WheelHandler {
        // One skip per flick, not one per event.
        property double last: 0
        onWheel: event => {
            if (Date.now() - last < 350) return;
            last = Date.now();
            if (event.angleDelta.y < 0 && root.player?.canGoNext) root.player.next();
            else if (event.angleDelta.y > 0 && root.player?.canGoPrevious) root.player.previous();
        }
    }
}

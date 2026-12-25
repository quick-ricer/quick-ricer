import QtQuick
import Quickshell.Services.Mpris
import Quickshell.Widgets

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    // Milliseconds until it leaves. 0 keeps it on screen.
    property int hideAfter: 0
    property int longest: 260

    readonly property MprisPlayer player: Mpris.players.values.find(p => p.isPlaying) ?? Mpris.players.values[0] ?? null
    readonly property string title: player?.trackTitle ?? ""
    property bool shown: hideAfter === 0

    onTitleChanged: if (title) {
        shown = true;
        swap.restart();
        if (hideAfter > 0)
            leave.restart();
    }

    implicitWidth: 74 + Math.max(name.width, artist.width) + 24
    implicitHeight: 72
    radius: 24
    color: ground
    visible: player !== null && opacity > 0
    opacity: shown ? 1 : 0

    transform: Translate {
        y: root.shown ? 0 : 18
        Behavior on y { NumberAnimation { duration: 260; easing.type: Easing.OutCubic } }
    }
    Behavior on opacity { NumberAnimation { duration: 200 } }
    Behavior on implicitWidth { NumberAnimation { duration: 260; easing.type: Easing.OutCubic } }

    Timer { id: leave; interval: root.hideAfter; onTriggered: root.shown = false }

    ClippingRectangle {
        x: 10
        y: 10
        width: 52
        height: 52
        radius: 14
        color: root.accent

        // Shown until there is artwork.
        Text {
            anchors.centerIn: parent
            text: (root.title || "?")[0].toUpperCase()
            color: root.ground
            font { pixelSize: 26; weight: Font.Bold }
        }
        Image {
            anchors.fill: parent
            source: root.player?.trackArtUrl ?? ""
            fillMode: Image.PreserveAspectCrop
            asynchronous: true
        }
    }

    Item {
        id: words
        x: 74
        width: parent.width - x
        height: parent.height

        Text {
            id: name
            y: 15
            width: Math.min(implicitWidth, root.longest)
            text: root.title || "Untitled"
            elide: Text.ElideRight
            color: root.ink
            font { pixelSize: 16; weight: Font.DemiBold }
        }
        Text {
            id: artist
            y: 37
            width: Math.min(implicitWidth, root.longest)
            text: root.player?.trackArtist || "Unknown artist"
            elide: Text.ElideRight
            color: Qt.alpha(root.ink, 0.76)
            font.pixelSize: 14
        }
        ParallelAnimation {
            id: swap
            NumberAnimation { target: words; property: "x"; from: 90; to: 74; duration: 280; easing.type: Easing.OutCubic }
            NumberAnimation { target: words; property: "opacity"; from: 0; to: 1; duration: 220 }
        }
    }

    TapHandler { onTapped: if (root.hideAfter > 0) root.shown = false }
}

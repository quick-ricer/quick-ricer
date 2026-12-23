pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell.Services.Mpris
import Quickshell.Widgets

Rectangle {
    id: root

    property color ground: "#0E1A21"
    property color ink: "#F3E9D6"
    property color accent: "#F2B84B"

    readonly property MprisPlayer player: Mpris.players.values.find(p => p.isPlaying) ?? Mpris.players.values[0] ?? null
    readonly property real progress: player && player.lengthSupported && player.length > 0 ? Math.min(1, player.position / player.length) : 0

    implicitWidth: 340
    implicitHeight: 92
    radius: 20
    color: ground

    // Players don't announce every position change, so ask while playing.
    Timer {
        interval: 1000
        repeat: true
        running: root.player?.isPlaying ?? false
        onTriggered: root.player.positionChanged()
    }

    component Control: Item {
        id: control
        property string icon
        property bool available: true
        signal activated

        width: 36
        height: 36
        opacity: available ? 1 : 0.35

        Shape {
            anchors.centerIn: parent
            width: 20
            height: 20
            preferredRendererType: Shape.CurveRenderer
            ShapePath {
                strokeWidth: -1
                fillColor: root.ink
                PathSvg { path: control.icon }
            }
        }
        TapHandler { enabled: control.available; onTapped: control.activated() }
    }

    ClippingRectangle {
        id: art
        x: 14
        y: 14
        width: 64
        height: 64
        radius: 12
        color: root.accent

        Rectangle {
            anchors.centerIn: parent
            width: 26
            height: 26
            radius: 13
            color: root.ground
        }
        Image {
            anchors.fill: parent
            source: root.player?.trackArtUrl ?? ""
            fillMode: Image.PreserveAspectCrop
            asynchronous: true
        }
    }

    Column {
        anchors { left: art.right; leftMargin: 14; right: controls.left; rightMargin: 6; verticalCenter: art.verticalCenter }
        spacing: 2

        Text {
            width: parent.width
            text: root.player?.trackTitle || "Nothing playing"
            elide: Text.ElideRight
            color: root.ink
            font { pixelSize: 16; bold: true }
        }
        Text {
            width: parent.width
            visible: text !== ""
            text: root.player?.trackArtist ?? ""
            elide: Text.ElideRight
            color: Qt.alpha(root.ink, 0.75)
            font.pixelSize: 14
        }
        Item { width: 1; height: 6 }
        Rectangle {
            width: parent.width
            height: 4
            radius: 2
            color: Qt.alpha(root.ink, 0.18)
            Rectangle { width: parent.width * root.progress; height: 4; radius: 2; color: root.accent }
        }
    }

    Row {
        id: controls
        anchors { right: parent.right; rightMargin: 10; verticalCenter: parent.verticalCenter }

        Control {
            icon: "M4 4h2.5v12H4zM16 4v12L7.5 10z"
            available: root.player?.canGoPrevious ?? false
            onActivated: root.player.previous()
        }
        Control {
            icon: root.player?.isPlaying ? "M5 3.5h3.5v13H5zM11.5 3.5H15v13h-3.5z" : "M5.5 3l11 7-11 7z"
            available: root.player?.canTogglePlaying ?? false
            onActivated: root.player.togglePlaying()
        }
        Control {
            icon: "M13.5 4H16v12h-2.5zM4 4v12l8.5-6z"
            available: root.player?.canGoNext ?? false
            onActivated: root.player.next()
        }
    }
}

pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell.Services.Mpris
import Quickshell.Widgets

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"

    readonly property MprisPlayer player: Mpris.players.values.find(p => p.isPlaying) ?? Mpris.players.values[0] ?? null
    readonly property bool playing: player?.isPlaying ?? false
    readonly property real progress: player && player.lengthSupported && player.length > 0 ? Math.min(1, player.position / player.length) : 0

    function minutes(seconds: real): string {
        const s = Math.max(0, Math.floor(seconds));
        return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    }

    implicitWidth: 372
    implicitHeight: 116
    radius: 30
    color: ground

    // Players don't announce every position change, so ask while playing.
    Timer {
        interval: 1000
        repeat: true
        running: root.playing
        onTriggered: root.player.positionChanged()
    }

    component Control: Item {
        id: control
        property string icon
        property bool available: true
        signal activated

        width: 32
        height: 32
        opacity: available ? hover.hovered ? 1 : 0.8 : 0.3

        Shape {
            anchors.centerIn: parent
            width: 20
            height: 20
            preferredRendererType: Shape.CurveRenderer
            ShapePath {
                strokeWidth: 1.5
                strokeColor: root.ink
                fillColor: root.ink
                joinStyle: ShapePath.RoundJoin
                PathSvg { path: control.icon }
            }
        }
        HoverHandler { id: hover }
        TapHandler { enabled: control.available; onTapped: control.activated() }
    }

    Item {
        id: disc
        x: 14
        y: 14
        width: 88
        height: 88

        Shape {
            anchors.fill: parent
            preferredRendererType: Shape.CurveRenderer

            ShapePath {
                strokeWidth: 4
                strokeColor: Qt.alpha(root.ink, 0.16)
                fillColor: "transparent"
                PathAngleArc { centerX: 44; centerY: 44; radiusX: 42; radiusY: 42; startAngle: 0; sweepAngle: 360 }
            }
            ShapePath {
                strokeWidth: 4
                strokeColor: root.accent
                fillColor: "transparent"
                capStyle: ShapePath.RoundCap
                PathAngleArc { centerX: 44; centerY: 44; radiusX: 42; radiusY: 42; startAngle: -90; sweepAngle: Math.max(0.1, 360 * root.progress) }
            }
        }

        ClippingRectangle {
            anchors.centerIn: parent
            width: 68
            height: 68
            radius: 34
            color: root.accent

            // Shown until there is artwork: three grooves around a hole.
            Repeater {
                model: [50, 34, 12]
                Rectangle {
                    required property int modelData
                    anchors.centerIn: parent
                    width: modelData
                    height: modelData
                    radius: modelData / 2
                    color: modelData === 12 ? root.ground : "transparent"
                    border { width: modelData === 12 ? 0 : 1.5; color: Qt.alpha(root.ground, 0.35) }
                }
            }
            Image {
                anchors.fill: parent
                source: root.player?.trackArtUrl ?? ""
                fillMode: Image.PreserveAspectCrop
                asynchronous: true
            }
        }
    }

    Column {
        anchors { left: disc.right; leftMargin: 18; right: parent.right; rightMargin: 20; top: parent.top; topMargin: 18 }
        spacing: 2

        Text {
            width: parent.width
            text: root.player ? root.player.trackTitle || "Untitled" : "Nothing playing"
            elide: Text.ElideRight
            color: root.ink
            font { pixelSize: 17; weight: Font.DemiBold }
        }
        Text {
            width: parent.width
            text: root.player?.trackArtist ?? ""
            elide: Text.ElideRight
            color: Qt.alpha(root.ink, 0.72)
            font.pixelSize: 14
        }
    }

    Row {
        x: 112
        anchors { bottom: parent.bottom; bottomMargin: 12 }
        spacing: 6

        Control {
            icon: "M15 5v10L8 10zM5.5 5v10"
            available: root.player?.canGoPrevious ?? false
            onActivated: root.player.previous()
        }
        Control {
            icon: root.playing ? "M6 5h2v10H6zM12 5h2v10h-2z" : "M7 4.5l8.5 5.5L7 15.5z"
            available: root.player?.canTogglePlaying ?? false
            onActivated: root.player.togglePlaying()
        }
        Control {
            icon: "M5 5v10l7-5zM14.5 5v10"
            available: root.player?.canGoNext ?? false
            onActivated: root.player.next()
        }
    }

    Text {
        anchors { right: parent.right; rightMargin: 20; bottom: parent.bottom; bottomMargin: 19 }
        visible: root.player?.lengthSupported ?? false
        text: root.minutes(root.player?.position ?? 0) + " / " + root.minutes(root.player?.length ?? 0)
        color: Qt.alpha(root.ink, 0.72)
        font { pixelSize: 13; features: { "tnum": 1 } }
    }
}

pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell
import Quickshell.Services.Mpris
import Quickshell.Services.Pipewire
import Quickshell.Services.UPower

Item {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property bool open: hover.hovered || pinned
    property bool pinned: false

    readonly property MprisPlayer player: Mpris.players.values.find(p => p.isPlaying) ?? Mpris.players.values[0] ?? null
    readonly property PwNodeAudio audio: Pipewire.defaultAudioSink?.audio ?? null
    readonly property UPowerDevice battery: UPower.displayDevice

    // Keeps the opened size, so the window around it never has to resize.
    implicitWidth: 340
    implicitHeight: player ? 196 : 124

    SystemClock { id: clock; precision: SystemClock.Minutes }
    PwObjectTracker { objects: [Pipewire.defaultAudioSink] }

    component Level: Column {
        id: level
        property string name
        property real value
        width: 104
        spacing: 7

        Row {
            width: parent.width
            Text { width: parent.width - amount.width; text: level.name; color: Qt.alpha(root.ink, 0.7); font.pixelSize: 13 }
            Text { id: amount; text: Math.round(level.value * 100); color: root.ink; font { pixelSize: 13; weight: Font.DemiBold } }
        }
        Rectangle {
            width: parent.width
            height: 5
            radius: 2.5
            color: Qt.alpha(root.ink, 0.16)
            Rectangle { width: Math.max(5, parent.width * Math.min(1, level.value)); height: 5; radius: 2.5; color: root.ink }
        }
    }

    Rectangle {
        id: body
        anchors.horizontalCenter: parent.horizontalCenter
        width: root.open ? root.implicitWidth : time.implicitWidth + 32
        height: root.open ? root.implicitHeight : 32
        radius: root.open ? 26 : 16
        color: root.ground
        clip: true

        Behavior on width { NumberAnimation { duration: 280; easing.type: Easing.OutQuint } }
        Behavior on height { NumberAnimation { duration: 280; easing.type: Easing.OutQuint } }
        Behavior on radius { NumberAnimation { duration: 280 } }

        HoverHandler { id: hover }
        TapHandler { onTapped: root.pinned = !root.pinned }

        Text {
            id: time
            // One text for both states: it grows and slides to the corner.
            x: root.open ? 22 : (body.width - width) / 2
            y: root.open ? 14 : 16 - height / 2
            text: Qt.formatDateTime(clock.date, "HH:mm")
            color: root.open ? root.accent : root.ink
            font { pixelSize: root.open ? 48 : 14; weight: Font.DemiBold; letterSpacing: root.open ? -1.5 : 0 }

            Behavior on font.pixelSize { NumberAnimation { duration: 240; easing.type: Easing.OutQuint } }
        }

        Item {
            y: 0
            x: (body.width - width) / 2
            width: root.implicitWidth
            height: root.implicitHeight
            opacity: root.open ? 1 : 0
            visible: opacity > 0

            Behavior on opacity { NumberAnimation { duration: root.open ? 220 : 80 } }

            Text {
                x: 24
                y: 78
                text: Qt.formatDateTime(clock.date, "ddd d MMM")
                color: root.ink
                font { pixelSize: 16 }
            }
            Column {
                x: 212
                y: 26
                spacing: 16
                Level { visible: root.battery?.isLaptopBattery ?? false; name: "Battery"; value: root.battery?.percentage ?? 0 }
                Level { visible: root.audio !== null; name: "Volume"; value: root.audio?.muted ? 0 : root.audio?.volume ?? 0 }
            }

            Rectangle {
                visible: root.player !== null
                x: 12
                y: 124
                width: parent.width - 24
                height: 60
                radius: 18
                color: Qt.alpha(root.ink, 0.08)

                Column {
                    x: 14
                    width: parent.width - 76
                    anchors.verticalCenter: parent.verticalCenter
                    spacing: 1
                    Text { width: parent.width; elide: Text.ElideRight; text: root.player?.trackTitle || "Untitled"; color: root.ink; font { pixelSize: 15; weight: Font.DemiBold } }
                    Text { width: parent.width; elide: Text.ElideRight; text: root.player?.trackArtist ?? ""; visible: text !== ""; color: Qt.alpha(root.ink, 0.7); font.pixelSize: 13 }
                }
                Rectangle {
                    anchors { right: parent.right; rightMargin: 10; verticalCenter: parent.verticalCenter }
                    width: 40
                    height: 40
                    radius: root.player?.isPlaying ? 13 : 20
                    color: root.accent
                    Behavior on radius { NumberAnimation { duration: 180 } }

                    Shape {
                        anchors.centerIn: parent
                        width: 20
                        height: 20
                        preferredRendererType: Shape.CurveRenderer
                        ShapePath {
                            strokeWidth: -1
                            fillColor: root.ground
                            PathSvg { path: root.player?.isPlaying ? "M5 4h3.5v12H5zM11.5 4H15v12h-3.5z" : "M6 3.5l10.5 6.5L6 16.5z" }
                        }
                    }
                    TapHandler { onTapped: root.player.togglePlaying(); gesturePolicy: TapHandler.ReleaseWithinBounds }
                }
            }
        }
    }
}

pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell.Bluetooth
import Quickshell.Networking
import Quickshell.Services.Pipewire
import Quickshell.Services.UPower
import qs

Rectangle {
    id: root

    property color ground: Theme.ground
    property color ink: Theme.ink
    property color accent: Theme.accent

    readonly property var wifi: Networking.devices.values.find(d => d.type === DeviceType.Wifi) ?? null
    readonly property string network: wifi?.networks.values.find(n => n.connected)?.name ?? ""
    readonly property BluetoothAdapter adapter: Bluetooth.defaultAdapter
    readonly property var paired: Bluetooth.devices.values.filter(d => d.connected)
    readonly property PwNodeAudio audio: Pipewire.defaultAudioSink?.audio ?? null

    implicitWidth: 352
    implicitHeight: 164
    radius: 32
    color: ground

    PwObjectTracker { objects: [Pipewire.defaultAudioSink] }

    component Tile: Rectangle {
        id: tile
        property string name
        property string note
        property string icon
        property bool on: false
        property bool available: true
        readonly property color face: on ? root.ground : root.ink
        signal tapped

        width: 159
        height: 65
        radius: on ? 32.5 : 16
        color: on ? root.accent : Qt.alpha(root.ink, hover.hovered ? 0.14 : 0.09)
        opacity: available ? 1 : 0.4
        scale: press.pressed ? 0.96 : 1

        Behavior on radius { NumberAnimation { duration: 240; easing.type: Easing.OutCubic } }
        Behavior on color { ColorAnimation { duration: 180 } }
        Behavior on scale { NumberAnimation { duration: 100 } }

        Shape {
            x: 18
            anchors.verticalCenter: parent.verticalCenter
            width: 20
            height: 20
            preferredRendererType: Shape.CurveRenderer
            ShapePath {
                strokeWidth: 1.8
                strokeColor: tile.face
                fillColor: "transparent"
                capStyle: ShapePath.RoundCap
                joinStyle: ShapePath.RoundJoin
                PathSvg { path: tile.icon }
            }
        }
        Column {
            x: 50
            width: parent.width - x - 14
            anchors.verticalCenter: parent.verticalCenter
            Text { width: parent.width; elide: Text.ElideRight; text: tile.name; color: tile.face; font { pixelSize: 14; weight: Font.DemiBold } }
            Text { width: parent.width; elide: Text.ElideRight; text: tile.note; color: Qt.alpha(tile.face, 0.75); font.pixelSize: 12 }
        }
        HoverHandler { id: hover }
        TapHandler { id: press; enabled: tile.available; onTapped: tile.tapped() }
    }

    Grid {
        x: 12
        y: 12
        columns: 2
        spacing: 10

        Tile {
            name: "Wi-Fi"
            available: root.wifi !== null
            on: available && Networking.wifiEnabled
            note: !available ? "Not found" : !on ? "Off" : root.network || "Not connected"
            icon: "M2.5 8A10.5 10.5 0 0 1 17.5 8M5.5 11.4A6.2 6.2 0 0 1 14.5 11.4M8.5 14.6A2.2 2.2 0 0 1 11.5 14.6"
            onTapped: Networking.wifiEnabled = !Networking.wifiEnabled
        }
        Tile {
            name: "Bluetooth"
            available: root.adapter !== null
            on: root.adapter?.enabled ?? false
            note: !available ? "Not found" : !on ? "Off" : root.paired.length === 1 ? root.paired[0].name : root.paired.length ? root.paired.length + " devices" : "On"
            icon: "M5.5 6.5L14.5 13.5L10 17V3L14.5 6.5L5.5 13.5"
            onTapped: root.adapter.enabled = !root.adapter.enabled
        }
        Tile {
            name: "Sound"
            available: root.audio !== null
            on: available && !root.audio.muted
            note: !available ? "No speakers" : on ? Math.round(root.audio.volume * 100) + "%" : "Muted"
            icon: on ? "M3 8h3l4-3.5v11L6 12H3zM13.5 7.5a3.5 3.5 0 0 1 0 5M16 5.5a6.5 6.5 0 0 1 0 9" : "M3 8h3l4-3.5v11L6 12H3zM13.5 8l4 4M17.5 8l-4 4"
            onTapped: root.audio.muted = !root.audio.muted
        }
        Tile {
            name: "Power mode"
            on: PowerProfiles.profile !== PowerProfile.Balanced
            note: PowerProfiles.profile === PowerProfile.PowerSaver ? "Saver" : PowerProfiles.profile === PowerProfile.Performance ? "Performance" : "Balanced"
            icon: "M3.5 15A8 8 0 1 1 16.5 15M10 11L13.5 7"
            onTapped: PowerProfiles.profile = PowerProfiles.profile === PowerProfile.Balanced ? PowerProfiles.hasPerformanceProfile ? PowerProfile.Performance : PowerProfile.PowerSaver : PowerProfiles.profile === PowerProfile.Performance ? PowerProfile.PowerSaver : PowerProfile.Balanced
        }
    }
}

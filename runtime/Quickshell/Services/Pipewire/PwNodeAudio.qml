import QtQml
import Bridge

QtObject {
    property bool muted: false
    property real volume: 0.45
    readonly property var volumes: [volume, volume]

    readonly property bool wantMuted: config.muted ?? false
    readonly property int wantVolume: config.volume ?? 45
    onWantMutedChanged: muted = wantMuted
    onWantVolumeChanged: if (Math.round(volume * 100) !== wantVolume) volume = wantVolume / 100
    onMutedChanged: Bridge.changed("muted", muted)
    onVolumeChanged: Bridge.changed("volume", Math.round(volume * 100))
    Component.onCompleted: { muted = wantMuted; volume = wantVolume / 100; }
}

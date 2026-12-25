import QtQml
import Bridge

QtObject {
    // The preview's volume and mute are those of the speakers. A microphone keeps its own.
    property bool shared: true
    property bool muted: false
    property real volume: 0.45
    readonly property var volumes: [volume, volume]

    readonly property bool wantMuted: shared && (config.muted ?? false)
    readonly property int wantVolume: shared ? config.volume ?? 45 : 70
    onWantMutedChanged: muted = wantMuted
    onWantVolumeChanged: if (Math.round(volume * 100) !== wantVolume) volume = wantVolume / 100
    onMutedChanged: if (shared) Bridge.changed("muted", muted)
    onVolumeChanged: if (shared) Bridge.changed("volume", Math.round(volume * 100))
    Component.onCompleted: { muted = wantMuted; volume = wantVolume / 100; }
}

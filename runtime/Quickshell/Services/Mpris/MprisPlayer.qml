import QtQml
import Bridge

QtObject {
    id: root
    readonly property string identity: "Fake player"
    readonly property string trackTitle: config.title ?? "Test track"
    readonly property string trackArtist: config.artist ?? "Test artist"
    readonly property string trackAlbum: ""
    readonly property string trackArtUrl: ""
    property bool isPlaying: true
    readonly property int playbackState: isPlaying ? MprisPlaybackState.Playing : MprisPlaybackState.Paused
    readonly property bool canControl: true
    readonly property bool canPlay: true
    readonly property bool canPause: true
    readonly property bool canTogglePlaying: true
    readonly property bool canGoNext: true
    readonly property bool canGoPrevious: true
    readonly property bool canSeek: true
    readonly property bool lengthSupported: true
    readonly property bool positionSupported: true
    readonly property real length: 200
    property real position: 76

    readonly property bool wantPlaying: config.playing ?? true
    onWantPlayingChanged: isPlaying = wantPlaying
    onIsPlayingChanged: Bridge.changed("playing", isPlaying)
    Component.onCompleted: isPlaying = wantPlaying
    property Timer ticker: Timer { interval: 1000; repeat: true; running: root.isPlaying; onTriggered: root.position = (root.position + 1) % root.length }

    function togglePlaying() { isPlaying = !isPlaying; }
    function play() { isPlaying = true; }
    function pause() { isPlaying = false; }
    function stop() { isPlaying = false; position = 0; }
    function next() { position = 0; }
    function previous() { position = 0; }
    function seek(offset) { position = Math.max(0, Math.min(length, position + offset)); }
}

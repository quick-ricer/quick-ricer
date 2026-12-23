import QtQml

QtObject {
    property string trackTitle: "Test track"
    property string trackArtist: "Test artist"
    property string trackAlbum: ""
    property string trackArtUrl: ""
    property bool isPlaying: true
    property bool canTogglePlaying: true
    property bool canGoNext: true
    property bool canGoPrevious: true
    property bool lengthSupported: true
    property bool positionSupported: true
    property real length: 200
    property real position: 76
    function togglePlaying() { isPlaying = !isPlaying; }
    function play() { isPlaying = true; }
    function pause() { isPlaying = false; }
    function next() { position = 0; }
    function previous() { position = 0; }
}

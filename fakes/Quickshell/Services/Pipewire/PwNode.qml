import QtQml

QtObject {
    property string name: "fake-speakers"
    property string description: "Fake speakers"
    property bool isSink: true
    property bool ready: true
    property PwNodeAudio audio: PwNodeAudio {}
}

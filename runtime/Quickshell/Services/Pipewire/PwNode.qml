import QtQml

QtObject {
    id: root
    property string name: "fake-speakers"
    property string description: "Fake speakers"
    property string nickname: description
    property bool isSink: true
    property bool isStream: false
    property bool ready: true
    property var properties: ({})
    readonly property PwNodeAudio audio: PwNodeAudio { shared: root.isSink }
}

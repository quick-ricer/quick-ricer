pragma Singleton
import QtQml
import Bridge

QtObject {
    id: root
    readonly property bool ready: true
    readonly property PwNode sink: PwNode {}
    readonly property PwNode source: PwNode { isSink: false; name: "fake-microphone"; description: "Fake microphone" }
    readonly property PwNode defaultAudioSink: (config.hasSpeakers ?? true) ? sink : null
    readonly property PwNode defaultAudioSource: (config.hasMic ?? config.hasSpeakers ?? true) ? source : null
    readonly property ObjectModel nodes: ObjectModel { values: [root.sink, root.source] }
}

pragma Singleton
import QtQml

QtObject {
    property bool ready: true
    property PwNode defaultAudioSink: PwNode {}
    property PwNode defaultAudioSource: PwNode { isSink: false }
}

import QtQml

QtObject {
    property string name
    property bool connected: false
    property bool known: false
    property real signalStrength: 0.8
    readonly property int state: connected ? ConnectionState.Connected : ConnectionState.Disconnected
}

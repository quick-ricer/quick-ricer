import QtQml
import Bridge

QtObject {
    id: root
    property int type: DeviceType.None
    property string name
    property string address: "00:00:00:00:00:00"
    property bool connected: false
    property bool autoconnect: true
    readonly property int state: connected ? ConnectionState.Connected : ConnectionState.Disconnected
    property ObjectModel networks: ObjectModel { values: [] }
}

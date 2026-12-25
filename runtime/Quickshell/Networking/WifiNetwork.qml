import QtQml

QtObject {
    id: root
    property string name
    property WifiDevice device: null
    property bool known: false
    property real signalStrength: 0.8
    property int security: WifiSecurityType.Wpa2Psk
    readonly property bool connected: device !== null && device.radio && device.joined === root
    readonly property bool stateChanging: false
    readonly property int state: connected ? ConnectionState.Connected : ConnectionState.Disconnected
    signal connectionFailed(int reason)

    function connect() {
        if (known || security === WifiSecurityType.Open) connectWithPsk("");
        else connectionFailed(ConnectionFailReason.NoSecrets);
    }
    function connectWithPsk(psk) { known = true; device.joined = root; }
    function disconnect() { if (connected) device.joined = null; }
    function forget() { disconnect(); known = false; }
}

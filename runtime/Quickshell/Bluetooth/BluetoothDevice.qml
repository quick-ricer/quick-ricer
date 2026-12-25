import QtQml

QtObject {
    id: root
    property string address: "00:00:00:00:00:00"
    property string name
    property string deviceName: name
    property string icon
    property BluetoothAdapter adapter: null
    property bool connected: false
    property bool paired: false
    property bool bonded: paired
    property bool pairing: false
    property bool trusted: paired
    property bool blocked: false
    property bool batteryAvailable: true
    property real battery: 0.8
    readonly property int state: connected ? BluetoothDeviceState.Connected : BluetoothDeviceState.Disconnected

    // Turning the adapter off drops the connection, and turning it on brings it back.
    property bool joined: false
    readonly property bool wantConnected: joined && (adapter?.enabled ?? false)
    onWantConnectedChanged: connected = wantConnected
    onConnectedChanged: if (connected !== wantConnected) joined = connected

    function connect() { joined = true; }
    function disconnect() { joined = false; }
    function pair() { paired = true; }
    function cancelPair() { pairing = false; }
    function forget() { joined = false; paired = false; }
}

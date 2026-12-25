import QtQml

QtObject {
    property string address: "00:00:00:00:00:00"
    property string name
    property string deviceName: name
    property string icon
    property bool connected: false
    property bool paired: false
    property bool bonded: paired
    property bool pairing: false
    property bool trusted: paired
    property bool blocked: false
    property bool batteryAvailable: true
    property real battery: 0.8
}

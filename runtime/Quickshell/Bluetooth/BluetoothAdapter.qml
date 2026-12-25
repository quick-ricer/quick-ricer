import QtQml
import Bridge

QtObject {
    readonly property string name: "Test computer"
    property bool enabled: true
    property bool discoverable: false
    property bool discovering: false
    property bool pairable: true
    readonly property bool wantEnabled: config.bluetooth ?? true
    onWantEnabledChanged: enabled = wantEnabled
    onEnabledChanged: Bridge.changed("bluetooth", enabled)
    Component.onCompleted: enabled = wantEnabled
}

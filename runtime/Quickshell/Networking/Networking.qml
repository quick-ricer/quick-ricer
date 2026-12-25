pragma Singleton
import QtQml
import Bridge

QtObject {
    id: root
    property bool wifiEnabled: true
    readonly property bool wifiHardwareEnabled: true
    readonly property bool wantWifi: config.wifi ?? true
    onWantWifiChanged: wifiEnabled = wantWifi
    onWifiEnabledChanged: Bridge.changed("wifi", wifiEnabled)
    Component.onCompleted: wifiEnabled = wantWifi
    readonly property WifiDevice wifi: WifiDevice { connected: root.wifiEnabled }
    readonly property ObjectModel devices: ObjectModel { values: (config.hasWifi ?? true) ? [root.wifi] : [] }
}

import QtQml
import Bridge

NetworkDevice {
    id: root
    type: DeviceType.Wifi
    name: "wlan0"
    property bool scannerEnabled: false
    readonly property WifiNetwork current: WifiNetwork { name: config.wifiName ?? "Test network"; connected: root.connected; known: true }
    readonly property WifiNetwork other: WifiNetwork { name: "Other network"; signalStrength: 0.4 }
    networks: ObjectModel { values: root.connected ? [root.current, root.other] : [] }
}

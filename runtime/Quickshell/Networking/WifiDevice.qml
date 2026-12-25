import QtQml
import Bridge

NetworkDevice {
    id: root
    type: DeviceType.Wifi
    name: "wlan0"
    connected: radio && joined !== null
    property bool scannerEnabled: false
    property bool radio: true
    property WifiNetwork joined: current
    readonly property WifiNetwork current: WifiNetwork { device: root; name: config.wifiName ?? "Test network"; known: true }
    readonly property WifiNetwork second: WifiNetwork { device: root; name: "Other network"; signalStrength: 0.6; known: true }
    readonly property WifiNetwork third: WifiNetwork { device: root; name: "Locked network"; signalStrength: 0.45 }
    readonly property WifiNetwork fourth: WifiNetwork { device: root; name: "Open network"; signalStrength: 0.2; security: WifiSecurityType.Open }
    networks: ObjectModel { values: root.radio ? [root.current, root.second, root.third, root.fourth] : [] }
    function disconnect() { joined = null; }
}

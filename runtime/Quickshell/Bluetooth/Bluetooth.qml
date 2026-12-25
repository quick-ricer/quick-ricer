pragma Singleton
import QtQml
import Bridge

QtObject {
    id: root
    readonly property BluetoothAdapter adapter: BluetoothAdapter {}
    readonly property BluetoothAdapter defaultAdapter: (config.hasBluetooth ?? true) ? adapter : null
    readonly property BluetoothDevice headphones: BluetoothDevice { name: "Test headphones"; icon: "audio-headphones"; paired: true; connected: root.adapter.enabled }
    readonly property ObjectModel adapters: ObjectModel { values: root.defaultAdapter ? [root.adapter] : [] }
    readonly property ObjectModel devices: ObjectModel { values: root.defaultAdapter ? [root.headphones] : [] }
}

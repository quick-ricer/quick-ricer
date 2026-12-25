pragma Singleton
import QtQml
import Bridge

QtObject {
    id: root
    readonly property BluetoothAdapter adapter: BluetoothAdapter {}
    readonly property BluetoothAdapter defaultAdapter: (config.hasBluetooth ?? true) ? adapter : null
    readonly property BluetoothDevice headphones: BluetoothDevice { adapter: root.adapter; name: "Test headphones"; icon: "audio-headphones"; paired: true; joined: true }
    readonly property BluetoothDevice keyboard: BluetoothDevice { adapter: root.adapter; address: "00:00:00:00:00:01"; name: "Test keyboard"; icon: "input-keyboard"; paired: true; battery: 0.35 }
    readonly property BluetoothDevice phone: BluetoothDevice { adapter: root.adapter; address: "00:00:00:00:00:02"; name: "Test phone"; icon: "phone"; paired: true; batteryAvailable: false }
    readonly property ObjectModel adapters: ObjectModel { values: root.defaultAdapter ? [root.adapter] : [] }
    readonly property ObjectModel devices: ObjectModel { values: root.defaultAdapter ? [root.headphones, root.keyboard, root.phone] : [] }
}

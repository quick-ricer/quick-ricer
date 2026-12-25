pragma Singleton
import QtQml
import Bridge

QtObject {
    readonly property UPowerDevice displayDevice: UPowerDevice {}
    readonly property ObjectModel devices: ObjectModel { values: [displayDevice] }
    readonly property bool onBattery: displayDevice.state === UPowerDeviceState.Discharging
}

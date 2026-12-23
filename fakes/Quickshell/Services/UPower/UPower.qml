pragma Singleton
import QtQml

QtObject {
    property UPowerDevice displayDevice: UPowerDevice {}
    readonly property bool onBattery: displayDevice?.state === UPowerDeviceState.Discharging
}

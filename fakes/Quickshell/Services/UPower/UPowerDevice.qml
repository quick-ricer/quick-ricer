import QtQml

QtObject {
    property bool ready: true
    property bool isPresent: true
    property bool isLaptopBattery: true
    property real percentage: 0.68
    property int state: UPowerDeviceState.Discharging
    property real timeToEmpty: 9000
    property real timeToFull: 0
}

import QtQml

QtObject {
    readonly property bool ready: isLaptopBattery
    readonly property bool isPresent: isLaptopBattery
    readonly property bool isLaptopBattery: config.hasBattery ?? true
    readonly property bool powerSupply: isLaptopBattery
    readonly property real percentage: isLaptopBattery ? (config.battery ?? 68) / 100 : 0
    readonly property int state: !isLaptopBattery ? UPowerDeviceState.Unknown : config.charging ? (percentage >= 1 ? UPowerDeviceState.FullyCharged : UPowerDeviceState.Charging) : UPowerDeviceState.Discharging
    readonly property real energyCapacity: 60
    readonly property real energy: energyCapacity * percentage
    readonly property real changeRate: config.charging ? 45 : -12
    readonly property real timeToEmpty: config.charging ? 0 : energy / 12 * 3600
    readonly property real timeToFull: config.charging ? (energyCapacity - energy) / 45 * 3600 : 0
    readonly property real healthPercentage: 92
    readonly property bool healthSupported: true
    readonly property string iconName: "battery"
    readonly property string model: "Fake battery"
    readonly property string nativePath: "BAT0"
}

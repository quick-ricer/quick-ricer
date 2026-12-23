import QtQml

QtObject {
    enum Enum { Hours = 1, Minutes = 2, Seconds = 3 }
    property bool enabled: true
    property int precision: SystemClock.Seconds
    property date date: new Date(2026, 0, 5, 19, 42)
    readonly property int hours: date.getHours()
    readonly property int minutes: date.getMinutes()
    readonly property int seconds: date.getSeconds()
}

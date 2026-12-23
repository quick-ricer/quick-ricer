import QtQml

QtObject {
    id: root
    enum Enum { Hours = 1, Minutes = 2, Seconds = 3 }
    property bool enabled: true
    property int precision: SystemClock.Seconds
    property date date: new Date()
    readonly property int hours: date.getHours()
    readonly property int minutes: date.getMinutes()
    readonly property int seconds: date.getSeconds()
    property Timer ticker: Timer {
        interval: 1000
        repeat: true
        running: root.enabled
        onTriggered: root.date = new Date()
    }
}

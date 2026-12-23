pragma ComponentBehavior: Bound

import QtQuick
import Quickshell
import qs

Rectangle {
    id: root

    property color ground: Theme.ground
    property color ink: Theme.ink
    property color accent: Theme.accent
    // Hours, so 6.5 is half past six.
    property real sunrise: 6.5
    property real sunset: 18.5
    property string timeFormat: "HH:mm"
    property int marks: 41

    readonly property real hour: clock.hours + clock.minutes / 60
    readonly property bool day: hour >= sunrise && hour < sunset
    readonly property real progress: day ? (hour - sunrise) / (sunset - sunrise) : ((hour - sunset + 24) % 24) / (24 - (sunset - sunrise))
    readonly property real reach: 132

    function clockTime(value: real): string {
        return Qt.formatTime(new Date(2000, 0, 1, Math.floor(value), Math.round(value % 1 * 60)), root.timeFormat);
    }
    function along(t: real, distance: real): point {
        const a = Math.PI * (1 - t);
        return Qt.point(implicitWidth / 2 + Math.cos(a) * distance, 158 - Math.sin(a) * distance);
    }

    implicitWidth: 336
    implicitHeight: 204
    radius: 36
    color: ground

    SystemClock { id: clock; precision: SystemClock.Minutes }

    Repeater {
        model: root.marks

        Rectangle {
            required property int index
            readonly property real t: index / (root.marks - 1)
            readonly property point at: root.along(t, root.reach)
            readonly property real near: Math.max(0, 1 - Math.abs(t - root.progress) * 9)

            x: at.x - width / 2
            y: at.y - height / 2
            width: 3
            height: 9 + 7 * near
            radius: 1.5
            rotation: 180 * t - 90
            color: t <= root.progress ? root.accent : Qt.alpha(root.ink, 0.24)
        }
    }

    Rectangle {
        id: body
        readonly property point at: root.along(root.progress, root.reach - 26)
        x: at.x - width / 2
        y: at.y - height / 2
        width: 22
        height: 22
        radius: 11
        color: root.day ? root.accent : root.ink

        // A bite out of the disc makes the moon.
        Rectangle {
            visible: !root.day
            x: 8
            y: -3
            width: 20
            height: 20
            radius: 10
            color: root.ground
        }
    }

    Text {
        anchors.horizontalCenter: parent.horizontalCenter
        y: 98
        text: Qt.formatDateTime(clock.date, root.timeFormat)
        color: root.ink
        font { pixelSize: 50; weight: Font.DemiBold; letterSpacing: -1.5; features: { "tnum": 1 } }
    }
    Text {
        x: 20
        y: 172
        text: root.clockTime(root.day ? root.sunrise : root.sunset)
        color: Qt.alpha(root.ink, 0.72)
        font.pixelSize: 13
    }
    Text {
        anchors { right: parent.right; rightMargin: 20 }
        y: 172
        text: root.clockTime(root.day ? root.sunset : root.sunrise)
        color: Qt.alpha(root.ink, 0.72)
        font.pixelSize: 13
    }
}

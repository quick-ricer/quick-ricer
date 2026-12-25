import QtQuick
import QtQuick.Shapes
import Quickshell

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    // South of the equator the moon is seen the other way up.
    property bool south: false

    readonly property real month: 29.530588853
    // Days since a new moon: 6 January 2000, 18:14 UTC. Good to about half a day.
    readonly property real age: (((clock.date.getTime() - 947182440000) / 86400000) % month + month) % month
    readonly property real phase: age / month
    readonly property real lit: (1 - Math.cos(phase * 2 * Math.PI)) / 2
    readonly property string name: ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"][Math.floor(phase * 8 + 0.5) % 8]

    function outline(p: real, r: real): string {
        const bulge = Math.max(0.01, Math.abs(Math.cos(p * 2 * Math.PI)) * r);
        const waxing = p < 0.5;
        const crescent = Math.cos(p * 2 * Math.PI) > 0;
        return `M${r} 0A${r} ${r} 0 0 ${waxing ? 1 : 0} ${r} ${2 * r}A${bulge} ${r} 0 0 ${waxing === crescent ? 0 : 1} ${r} 0Z`;
    }
    function until(target: real): string {
        const days = Math.round(((target - phase + 1) % 1) * month);
        return days === 0 || days >= 29 ? "today" : days === 1 ? "tomorrow" : "in " + days + " days";
    }

    implicitWidth: 340
    implicitHeight: 140
    radius: 34
    color: ground

    SystemClock { id: clock; precision: SystemClock.Hours }

    Item {
        x: 22
        y: 22
        width: 96
        height: 96
        rotation: root.south ? 180 : 0

        Rectangle { anchors.fill: parent; radius: 48; color: Qt.alpha(root.ink, 0.12) }
        Shape {
            anchors.fill: parent
            preferredRendererType: Shape.CurveRenderer
            ShapePath {
                strokeWidth: 0
                strokeColor: "transparent"
                fillColor: root.accent
                PathSvg { path: root.outline(root.phase, 48) }
            }
        }
        // Three seas, faint on both the light and the dark side.
        Repeater {
            model: [[28, 24, 22], [52, 34, 13], [38, 58, 16]]
            Rectangle {
                required property var modelData
                x: modelData[0]
                y: modelData[1]
                width: modelData[2]
                height: width
                radius: width / 2
                color: Qt.alpha(root.ground, 0.16)
            }
        }
    }

    Column {
        x: 140
        width: parent.width - x - 20
        anchors.verticalCenter: parent.verticalCenter
        spacing: 5

        Text {
            width: parent.width
            text: root.name
            color: root.ink
            fontSizeMode: Text.HorizontalFit
            minimumPixelSize: 15
            font { pixelSize: 21; weight: Font.DemiBold; letterSpacing: -0.3 }
        }
        Text {
            text: Math.round(root.lit * 100) + "% lit"
            color: Qt.alpha(root.ink, 0.78)
            font { pixelSize: 14; features: { "tnum": 1 } }
        }
        Text {
            readonly property bool fullNext: root.phase < 0.5
            text: (fullNext ? "Full " : "New ") + root.until(fullNext ? 0.5 : 0)
            color: Qt.alpha(root.ink, 0.78)
            font.pixelSize: 14
        }
    }
}

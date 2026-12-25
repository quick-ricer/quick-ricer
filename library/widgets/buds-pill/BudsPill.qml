import QtQuick
import QtQuick.Shapes
import Quickshell.Bluetooth

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property color alert: "#F07A5E"
    property int lowAt: 20
    property int longest: 170

    readonly property BluetoothDevice device: Bluetooth.devices.values.find(d => d.connected && d.batteryAvailable) ?? null
    readonly property real level: Math.max(0, Math.min(1, device?.battery ?? 0))
    readonly property int percent: Math.round(level * 100)
    readonly property color tone: percent <= lowAt ? alert : accent

    visible: device !== null
    implicitWidth: words.x + words.width + 16
    implicitHeight: 38
    radius: height / 2
    color: ground

    Shape {
        x: 4
        y: 4
        width: 30
        height: 30
        preferredRendererType: Shape.CurveRenderer

        ShapePath {
            strokeWidth: 3
            strokeColor: Qt.alpha(root.ink, 0.18)
            fillColor: "transparent"
            PathAngleArc { centerX: 15; centerY: 15; radiusX: 13; radiusY: 13; startAngle: 0; sweepAngle: 360 }
        }
        ShapePath {
            strokeWidth: 3
            strokeColor: root.tone
            fillColor: "transparent"
            capStyle: ShapePath.RoundCap
            PathAngleArc { centerX: 15; centerY: 15; radiusX: 13; radiusY: 13; startAngle: -90; sweepAngle: Math.max(0.1, 360 * root.level) }
        }
        ShapePath {
            strokeWidth: 1.7
            strokeColor: root.ink
            fillColor: "transparent"
            capStyle: ShapePath.RoundCap
            joinStyle: ShapePath.RoundJoin
            PathSvg { path: "M9.5 17V14.8A5.5 5.5 0 0 1 20.5 14.8V17M9.5 15.6V19.4H11.4V15.6ZM20.5 15.6V19.4H18.6V15.6Z" }
        }
    }

    // Room for either text, so the pill doesn't change size under the pointer.
    Item {
        id: words
        x: 44
        width: Math.max(name.width + 10 + amount.width, leave.implicitWidth)
        height: parent.height

        Text {
            id: name
            anchors.verticalCenter: parent.verticalCenter
            width: Math.min(implicitWidth, root.longest)
            text: root.device?.name ?? ""
            elide: Text.ElideRight
            color: root.ink
            opacity: hover.hovered ? 0 : 1
            font { pixelSize: 14; weight: Font.Medium }

            Behavior on opacity { NumberAnimation { duration: 140 } }
        }
        Text {
            id: amount
            anchors { right: parent.right; verticalCenter: parent.verticalCenter }
            text: root.percent + "%"
            color: root.tone
            opacity: name.opacity
            font { pixelSize: 14; weight: Font.DemiBold; features: { "tnum": 1 } }
        }
        Text {
            id: leave
            anchors.verticalCenter: parent.verticalCenter
            text: "Disconnect"
            color: root.ink
            opacity: 1 - name.opacity
            font { pixelSize: 14; weight: Font.DemiBold }
        }
    }

    HoverHandler { id: hover }
    TapHandler { onTapped: root.device?.disconnect() }
}

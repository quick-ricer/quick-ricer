pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell.Services.UPower

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    readonly property var modes: [
        { profile: PowerProfile.PowerSaver, icon: "M4 16C4 8 8 4 16.5 3.5C17 12 13 16 6.5 14.5M4 16C6 12 8.5 9.5 12 8" },
        { profile: PowerProfile.Balanced, icon: "M3.5 7.5H16.5M3.5 12.5H16.5" },
        { profile: PowerProfile.Performance, icon: "M11 2.5L4.5 11.5H10L9 17.5L15.5 8.5H10Z" }
    ].filter(mode => mode.profile !== PowerProfile.Performance || PowerProfiles.hasPerformanceProfile)
    readonly property int chosen: Math.max(0, modes.findIndex(mode => mode.profile === PowerProfiles.profile))

    implicitWidth: modes.length * 40 + 8
    implicitHeight: 36
    radius: height / 2
    color: ground

    // The front edge leaves first and the back edge follows, so the thumb stretches on its way.
    Rectangle {
        id: thumb
        property real from: root.chosen * 40
        property real to: from + 40
        property bool forward: true

        x: 4 + from
        y: 4
        width: to - from
        height: 28
        radius: 14
        color: root.accent

        Behavior on from { NumberAnimation { duration: thumb.forward ? 320 : 170; easing.type: Easing.OutCubic } }
        Behavior on to { NumberAnimation { duration: thumb.forward ? 170 : 320; easing.type: Easing.OutCubic } }
    }

    Row {
        x: 4
        y: 4

        Repeater {
            model: root.modes

            Item {
                id: mode
                required property var modelData
                required property int index
                readonly property bool on: index === root.chosen

                width: 40
                height: 28

                Shape {
                    anchors.centerIn: parent
                    width: 20
                    height: 20
                    scale: press.pressed ? 0.85 : 0.9
                    preferredRendererType: Shape.CurveRenderer
                    ShapePath {
                        strokeWidth: 1.9
                        strokeColor: mode.on ? root.ground : Qt.alpha(root.ink, hover.hovered ? 1 : 0.7)
                        fillColor: "transparent"
                        capStyle: ShapePath.RoundCap
                        joinStyle: ShapePath.RoundJoin
                        PathSvg { path: mode.modelData.icon }
                    }
                    Behavior on scale { NumberAnimation { duration: 100 } }
                }
                HoverHandler { id: hover }
                TapHandler {
                    id: press
                    onTapped: {
                        thumb.forward = mode.index > root.chosen;
                        PowerProfiles.profile = mode.modelData.profile;
                    }
                }
            }
        }
    }
}

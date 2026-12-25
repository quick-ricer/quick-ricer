pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Quickshell.Networking

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property int rows: 5

    readonly property var wifi: Networking.devices.values.find(d => d.type === DeviceType.Wifi) ?? null
    readonly property var found: [...wifi?.networks.values ?? []].filter(n => n.name).sort((a, b) => b.connected - a.connected || b.known - a.known || bars(b) - bars(a) || a.name.localeCompare(b.name))
    property var networks: []
    readonly property bool on: wifi !== null && Networking.wifiEnabled
    // The network whose password is being typed.
    property var asking: null

    onFoundChanged: refresh()
    onAskingChanged: refresh()
    Component.onCompleted: refresh()

    function bars(network: var): int {
        return Math.ceil(network.signalStrength * 4);
    }
    // Signals change all the time. The rows stay put unless their order did, and always while a password is typed.
    function refresh(): void {
        if (asking && found.includes(asking))
            return;
        asking = null;
        if (found.length !== networks.length || found.some((network, n) => network !== networks[n]))
            networks = found;
    }
    function choose(network: var): void {
        if (network.connected)
            network.disconnect();
        else if (network.known || network.security === WifiSecurityType.Open)
            network.connect();
        else
            asking = asking === network ? null : network;
    }

    implicitWidth: 320
    implicitHeight: 60 + (on && networks.length ? list.height + 10 : 44)
    radius: 26
    color: ground
    clip: true

    Behavior on implicitHeight { NumberAnimation { duration: 200; easing.type: Easing.OutCubic } }

    // Looks for new networks only while the list can be seen.
    Binding { target: root.wifi; property: "scannerEnabled"; value: root.visible && root.on; when: root.wifi !== null }

    Text {
        x: 22
        height: 60
        verticalAlignment: Text.AlignVCenter
        text: "Wi-Fi"
        color: root.ink
        font { pixelSize: 18; weight: Font.DemiBold }
    }

    Rectangle {
        anchors { right: parent.right; rightMargin: 20 }
        y: 18
        width: 42
        height: 24
        radius: 12
        opacity: root.wifi ? 1 : 0.4
        color: root.on ? root.accent : Qt.alpha(root.ink, 0.2)

        Behavior on color { ColorAnimation { duration: 160 } }

        Rectangle {
            x: root.on ? 21 : 3
            y: 3
            width: 18
            height: 18
            radius: 9
            color: root.on ? root.ground : root.ink

            Behavior on x { NumberAnimation { duration: 180; easing.type: Easing.OutCubic } }
        }
        TapHandler { enabled: root.wifi !== null; onTapped: Networking.wifiEnabled = !Networking.wifiEnabled }
    }

    Text {
        x: 22
        y: 60
        visible: !root.on || root.networks.length === 0
        text: !root.wifi ? "No Wi-Fi adapter" : !root.on ? "Wi-Fi is off" : "Looking for networks"
        color: Qt.alpha(root.ink, 0.74)
        font.pixelSize: 14
    }

    ListView {
        id: list
        x: 10
        y: 60
        width: parent.width - 20
        height: Math.min(root.rows * 44, contentHeight)
        visible: root.on
        clip: true
        boundsBehavior: Flickable.StopAtBounds
        model: root.networks

        delegate: Rectangle {
            id: row
            required property var modelData
            readonly property bool open: root.asking === modelData

            width: list.width
            height: open ? 88 : 44
            radius: 16
            color: modelData.connected ? Qt.alpha(root.accent, 0.2) : hover.hovered || open ? Qt.alpha(root.ink, 0.08) : "transparent"

            Behavior on height { NumberAnimation { duration: 180; easing.type: Easing.OutCubic } }

            Item {
                width: parent.width
                height: 44

                Row {
                    x: 12
                    y: 14
                    height: 16
                    spacing: 2

                    Repeater {
                        model: 4
                        Rectangle {
                            required property int index
                            y: 16 - height
                            width: 4
                            height: 4 + index * 4
                            radius: 1.5
                            color: index < root.bars(row.modelData) ? row.modelData.connected ? root.accent : root.ink : Qt.alpha(root.ink, 0.25)
                        }
                    }
                }
                Text {
                    x: 46
                    width: parent.width - x - 44 - (note.visible ? note.width : 0)
                    anchors.verticalCenter: parent.verticalCenter
                    text: row.modelData.name
                    elide: Text.ElideRight
                    color: root.ink
                    font { pixelSize: 15; weight: row.modelData.connected ? Font.DemiBold : Font.Normal }
                }
                Text {
                    id: note
                    anchors { right: parent.right; rightMargin: 14; verticalCenter: parent.verticalCenter }
                    visible: row.modelData.connected
                    text: hover.hovered ? "Disconnect" : "Connected"
                    color: Qt.alpha(root.ink, 0.8)
                    font.pixelSize: 13
                }
                Shape {
                    anchors { right: parent.right; rightMargin: 14; verticalCenter: parent.verticalCenter }
                    width: 16
                    height: 16
                    visible: !row.modelData.known && row.modelData.security !== WifiSecurityType.Open
                    preferredRendererType: Shape.CurveRenderer
                    ShapePath {
                        strokeWidth: 1.6
                        strokeColor: Qt.alpha(root.ink, 0.74)
                        fillColor: "transparent"
                        joinStyle: ShapePath.RoundJoin
                        PathSvg { path: "M3.5 7.5H12.5V13.5H3.5ZM5.5 7.5V5A2.5 2.5 0 0 1 10.5 5V7.5" }
                    }
                }
                HoverHandler { id: hover }
                TapHandler { onTapped: root.choose(row.modelData) }
            }

            Rectangle {
                x: 10
                y: 44
                width: parent.width - 20
                height: 34
                radius: 11
                visible: row.open
                color: Qt.alpha(root.ink, 0.1)

                TextInput {
                    id: password
                    anchors { fill: parent; leftMargin: 12; rightMargin: 12 }
                    verticalAlignment: Text.AlignVCenter
                    focus: row.open
                    clip: true
                    echoMode: TextInput.Password
                    color: root.ink
                    selectionColor: root.accent
                    selectedTextColor: root.ground
                    font.pixelSize: 14
                    onVisibleChanged: { clear(); if (visible) forceActiveFocus(); }
                    Keys.onEscapePressed: root.asking = null
                    onAccepted: if (text) {
                        row.modelData.connectWithPsk(text);
                        root.asking = null;
                    }

                    Text {
                        anchors.verticalCenter: parent.verticalCenter
                        visible: password.text === ""
                        text: "Password"
                        color: Qt.alpha(root.ink, 0.7)
                        font.pixelSize: 14
                    }
                }
            }
        }
    }
}

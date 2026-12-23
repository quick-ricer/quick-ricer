pragma ComponentBehavior: Bound

import QtQuick
import Quickshell.Services.Notifications
import qs

Item {
    id: root

    property color ground: Theme.ground
    property color ink: Theme.ink
    property color accent: Theme.accent
    property int longest: 5
    property int peek: 9

    // Newest first.
    readonly property var list: [...server.trackedNotifications.values].reverse().slice(0, longest)
    readonly property bool spread: hover.hovered

    // Card heights, newest first. Cards report their own as they are laid out.
    property var heights: []
    function measure(): void {
        const all = [];
        for (let i = 0; i < cards.count; i++) all.push(cards.itemAt(i)?.full ?? 0);
        heights = all;
    }
    function above(index: int): real {
        return heights.slice(0, index).reduce((sum, height) => sum + height + 8, 0);
    }

    implicitWidth: 352
    implicitHeight: !list.length ? 0 : spread ? above(list.length) - 8 : (heights[0] ?? 0) + Math.min(list.length - 1, 2) * peek

    NotificationServer {
        id: server
        bodySupported: true
        actionsSupported: true
        onNotification: notification => notification.tracked = true
    }

    HoverHandler { id: hover }

    Repeater {
        id: cards
        model: root.list
        onCountChanged: Qt.callLater(root.measure)

        Rectangle {
            id: card
            required property Notification modelData
            required property int index
            readonly property bool urgent: modelData?.urgency === NotificationUrgency.Critical
            readonly property real full: content.height + 30
            readonly property color back: urgent ? root.accent : root.ground
            readonly property color front: urgent ? root.ground : root.ink
            z: -index
            // While piled up, the cards behind line up with the bottom of the front one.
            y: root.spread ? root.above(index) : index === 0 ? 0 : (root.heights[0] ?? 0) - height + Math.min(index, 2) * root.peek
            width: root.width
            height: root.spread || index === 0 ? full : Math.min(full, root.heights[0] ?? full)
            clip: true
            radius: 24
            scale: root.spread ? 1 : 1 - Math.min(index, 2) * 0.05
            transformOrigin: Item.Bottom
            opacity: root.spread || index < 3 ? 1 : 0
            color: root.spread || index === 0 ? back : Qt.tint(back, Qt.alpha(front, 0.09 * Math.min(index, 2)))

            onFullChanged: root.measure()
            Component.onCompleted: root.measure()

            Behavior on y { NumberAnimation { duration: 240; easing.type: Easing.OutCubic } }
            Behavior on scale { NumberAnimation { duration: 240; easing.type: Easing.OutCubic } }
            Behavior on opacity { NumberAnimation { duration: 180 } }

            TapHandler { onTapped: card.modelData.dismiss() }

            Column {
                id: content
                x: 20
                y: 14
                width: parent.width - 40
                spacing: 2
                opacity: root.spread || card.index === 0 ? 1 : 0

                Text {
                    width: parent.width
                    text: card.modelData?.appName ?? ""
                    visible: text !== ""
                    elide: Text.ElideRight
                    color: Qt.alpha(card.front, 0.72)
                    font.pixelSize: 12
                }
                Text {
                    width: parent.width
                    text: card.modelData?.summary ?? ""
                    textFormat: Text.PlainText
                    wrapMode: Text.Wrap
                    maximumLineCount: 2
                    elide: Text.ElideRight
                    color: card.front
                    font { pixelSize: 16; weight: Font.DemiBold }
                }
                Text {
                    width: parent.width
                    text: card.modelData?.body ?? ""
                    visible: text !== ""
                    textFormat: Text.PlainText
                    wrapMode: Text.Wrap
                    maximumLineCount: 4
                    elide: Text.ElideRight
                    color: Qt.alpha(card.front, 0.85)
                    font.pixelSize: 14
                }
                Item { width: 1; height: 8; visible: actions.visible }
                Row {
                    id: actions
                    visible: (card.modelData?.actions.length ?? 0) > 0
                    spacing: 8

                    Repeater {
                        model: card.modelData?.actions ?? []

                        Rectangle {
                            id: button
                            required property NotificationAction modelData
                            width: label.implicitWidth + 28
                            height: 32
                            radius: 16
                            color: Qt.alpha(card.front, press.pressed ? 0.24 : 0.13)
                            Text { id: label; anchors.centerIn: parent; text: button.modelData.text; color: card.front; font { pixelSize: 13; weight: Font.DemiBold } }
                            TapHandler { id: press; gesturePolicy: TapHandler.ReleaseWithinBounds; onTapped: button.modelData.invoke() }
                        }
                    }
                }
            }
        }
    }
}

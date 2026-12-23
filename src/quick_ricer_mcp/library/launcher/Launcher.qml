pragma ComponentBehavior: Bound

import QtQuick
import Quickshell

Rectangle {
    id: root

    property color ground: "#15181C"
    property color ink: "#ECE9E2"
    property color accent: "#E8A857"
    property int rows: 6
    readonly property var results: find(input.text)

    // Hide your window here.
    signal closed

    function rank(entry: var, words: string): int {
        const name = entry.name.toLowerCase();
        if (name.startsWith(words)) return 0;
        if (name.split(/[\s-]+/).some(part => part.startsWith(words))) return 1;
        if (name.includes(words)) return 2;
        return [entry.genericName, ...entry.keywords].some(text => text.toLowerCase().includes(words)) ? 3 : -1;
    }
    function find(text: string): var {
        const words = text.trim().toLowerCase();
        return [...DesktopEntries.applications.values]
            .filter(entry => !entry.noDisplay)
            .map(entry => ({ entry, rank: words ? rank(entry, words) : 0 }))
            .filter(found => found.rank >= 0)
            .sort((a, b) => a.rank - b.rank || a.entry.name.localeCompare(b.entry.name))
            .map(found => found.entry);
    }
    function launch(entry: var): void {
        if (!entry)
            return;
        entry.execute();
        input.clear();
        closed();
    }

    implicitWidth: 440
    implicitHeight: 64 + (list.count ? Math.min(rows, list.count) * 48 + 12 : 48)
    radius: 30
    color: ground
    clip: true

    Behavior on implicitHeight { NumberAnimation { duration: 180; easing.type: Easing.OutCubic } }

    TextInput {
        id: input
        x: 26
        width: parent.width - 52
        height: 64
        verticalAlignment: Text.AlignVCenter
        focus: true
        clip: true
        color: root.ink
        selectionColor: root.accent
        selectedTextColor: root.ground
        font { family: hint.font.family; pixelSize: 20 }
        onTextChanged: list.currentIndex = 0
        Keys.onDownPressed: list.incrementCurrentIndex()
        Keys.onUpPressed: list.decrementCurrentIndex()
        Keys.onReturnPressed: root.launch(root.results[list.currentIndex])
        Keys.onEnterPressed: root.launch(root.results[list.currentIndex])
        Keys.onEscapePressed: text ? clear() : root.closed()

        Text {
            id: hint
            anchors.verticalCenter: parent.verticalCenter
            visible: input.text === ""
            text: "Open an app"
            color: Qt.alpha(root.ink, 0.6)
            font.pixelSize: 20
        }
    }

    Text {
        x: 26
        y: 70
        visible: list.count === 0
        text: "No app matches"
        color: Qt.alpha(root.ink, 0.7)
        font.pixelSize: 15
    }

    ListView {
        id: list
        x: 12
        y: 64
        width: parent.width - 24
        height: Math.min(root.rows, count) * 48
        clip: true
        model: root.results
        keyNavigationWraps: true
        highlightMoveDuration: 110
        highlight: Rectangle { radius: 18; color: Qt.alpha(root.ink, 0.12) }

        delegate: Item {
            id: row
            required property var modelData
            required property int index
            readonly property string picture: Quickshell.iconPath(modelData.icon, true)

            width: list.width
            height: 48

            Rectangle {
                x: 8
                anchors.verticalCenter: parent.verticalCenter
                width: 32
                height: 32
                radius: 11
                color: row.picture ? "transparent" : row.index === list.currentIndex ? root.accent : Qt.alpha(root.ink, 0.14)

                Text {
                    anchors.centerIn: parent
                    visible: !row.picture
                    text: row.modelData.name[0].toUpperCase()
                    color: row.index === list.currentIndex ? root.ground : root.ink
                    font { pixelSize: 15; weight: Font.DemiBold }
                }
                Image {
                    anchors.fill: parent
                    source: row.picture
                    sourceSize: Qt.size(32, 32)
                    asynchronous: true
                }
            }
            Text {
                x: 54
                width: parent.width - 72
                anchors.verticalCenter: parent.verticalCenter
                text: row.modelData.name
                elide: Text.ElideRight
                color: root.ink
                font { pixelSize: 16; weight: row.index === list.currentIndex ? Font.DemiBold : Font.Normal }
            }

            HoverHandler { onPointChanged: if (hovered) list.currentIndex = row.index }
            TapHandler { onTapped: root.launch(row.modelData) }
        }
    }
}

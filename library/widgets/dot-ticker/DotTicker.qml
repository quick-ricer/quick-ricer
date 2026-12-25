pragma ComponentBehavior: Bound

import QtQuick
import Quickshell.Services.Mpris

Rectangle {
    id: root

    property color ground: "#0B0B0C"
    property color ink: "#F4F4F2"
    property color accent: "#F2383C"
    property int across: 38

    readonly property MprisPlayer player: Mpris.players.values.find(p => p.isPlaying) ?? Mpris.players.values[0] ?? null
    readonly property bool playing: player?.isPlaying ?? false
    readonly property string words: [player?.trackTitle, player?.trackArtist].filter(Boolean).join(" - ") || "Untitled"
    // Seven rows of five dots for each letter. One character is one row, in base 32.
    readonly property var letters: ({
        A: "EHHVHHH", B: "UHHUHHU", C: "EHGGGHE", D: "SIHHHIS", E: "VGGUGGV", F: "VGGUGGG", G: "EHGNHHF", H: "HHHVHHH", I: "E44444E", J: "72222IC", K: "HIKOKIH", L: "GGGGGGV", M: "HRLLHHH",
        N: "HHPLJHH", O: "EHHHHHE", P: "UHHUGGG", Q: "EHHHLID", R: "UHHUKIH", S: "FGGE11U", T: "V444444", U: "HHHHHHE", V: "HHHHHA4", W: "HHHLLLA", X: "HHA4AHH", Y: "HHHA444", Z: "V1248GV",
        0: "EHJLPHE", 1: "4C4444E", 2: "EH1248V", 3: "V2421HE", 4: "26AIV22", 5: "VGU11HE", 6: "68GUHHE", 7: "V124888", 8: "EHHEHHE", 9: "EHHF12C",
        " ": "0000000", ".": "00000CC", ",": "0000C48", "-": "000V000", "'": "4480000", ":": "0CC0CC0", "!": "4444404", "?": "EH12404", "&": "CIK8LID", "/": "01248G0", "(": "2488842", ")": "8422248", "+": "044V440"
    })
    readonly property var strip: {
        const columns = [];
        for (const letter of words.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").toUpperCase()) {
            const rows = Array.from(letters[letter] ?? "V00000V", row => parseInt(row, 32));
            for (let bit = 4; bit >= 0; bit--)
                columns.push(rows.reduce((all, row, n) => all | (row >> bit & 1) << n, 0));
            columns.push(0);
        }
        return columns;
    }
    readonly property bool moves: strip.length - 1 > across
    property int tick: 0
    // Waits at the start of the title, so it can be read.
    readonly property int step: Math.max(0, tick - 16)

    onWordsChanged: tick = 0

    // A long title goes round with a gap. A short one stays still.
    function column(at: int): int {
        return moves ? strip[(at + step) % (strip.length + 12)] ?? 0 : strip[at] ?? 0;
    }

    visible: player !== null
    implicitWidth: across * 5 + 50
    implicitHeight: 46
    radius: height / 2
    color: ground

    Timer { interval: 95; repeat: true; running: root.playing && root.moves && root.visible; onTriggered: root.tick = (root.tick + 1) % (root.strip.length + 28) }

    Rectangle {
        x: 16
        anchors.verticalCenter: parent.verticalCenter
        width: 8
        height: 8
        radius: root.playing ? 4 : 1.5
        color: root.playing ? root.accent : Qt.alpha(root.ink, 0.6)

        Behavior on radius { NumberAnimation { duration: 180 } }
        Behavior on color { ColorAnimation { duration: 180 } }
    }

    Row {
        x: 32
        anchors.verticalCenter: parent.verticalCenter

        Repeater {
            model: root.across

            Column {
                id: line
                required property int index
                readonly property int bits: root.column(index)

                Repeater {
                    model: 7

                    Item {
                        id: cell
                        required property int index
                        width: 5
                        height: 5
                        Rectangle { width: 4; height: 4; radius: 2; color: line.bits >> cell.index & 1 ? root.ink : Qt.alpha(root.ink, 0.13) }
                    }
                }
            }
        }
    }

    TapHandler { onTapped: if (root.player?.canTogglePlaying) root.player.togglePlaying() }
}

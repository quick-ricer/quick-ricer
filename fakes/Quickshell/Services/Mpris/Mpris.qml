pragma Singleton
import QtQml

QtObject {
    id: root
    readonly property MprisPlayer player: MprisPlayer {}
    readonly property QtObject players: QtObject { property var values: [root.player] }
}

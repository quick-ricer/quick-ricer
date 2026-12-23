pragma Singleton
import QtQml
import Bridge

QtObject {
    id: root
    readonly property MprisPlayer player: MprisPlayer {}
    readonly property ObjectModel players: ObjectModel { values: (config.hasPlayer ?? true) ? [root.player] : [] }
}

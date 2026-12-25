pragma Singleton
import QtQml
import Bridge

QtObject {
    id: root
    property Component maker: Component { SystemTrayItem {} }
    property var made: []
    readonly property ObjectModel items: ObjectModel { values: (config.trayIcons ?? true) ? root.made : [] }
    Component.onCompleted: made = [["Chat", Status.NeedsAttention], ["Files", Status.Active], ["Notes", Status.Active], ["Updates", Status.Passive]]
        .map(([title, status]) => maker.createObject(root, { title, status, icon: Qt.resolvedUrl("tray-" + title.toLowerCase() + ".png") }))
}

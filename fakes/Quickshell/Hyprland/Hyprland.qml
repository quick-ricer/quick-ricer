pragma Singleton
import QtQml

QtObject {
    id: root
    property string focusedName: "1"
    readonly property QtObject workspaces: QtObject {
        property var values: [1, 2, 3, 4, 5].map(n => maker.createObject(root, { name: String(n) }))
    }
    readonly property HyprlandWorkspace focusedWorkspace: workspaces.values.find(w => w.focused) ?? null
    property Component maker: Component { HyprlandWorkspace { hub: root } }
}

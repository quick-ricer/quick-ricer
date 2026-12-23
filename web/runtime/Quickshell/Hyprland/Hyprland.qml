pragma Singleton
import QtQml
import Bridge

QtObject {
    id: root
    property string focusedName: String(config.workspace ?? 1)
    readonly property string wantWorkspace: String(config.workspace ?? 1)
    onWantWorkspaceChanged: focusedName = wantWorkspace
    onFocusedNameChanged: Bridge.changed("workspace", Number(focusedName))
    property list<QtObject> made
    readonly property ObjectModel workspaces: ObjectModel { values: [] }
    readonly property ObjectModel monitors: ObjectModel { values: [] }
    readonly property ObjectModel toplevels: ObjectModel { values: [] }
    readonly property HyprlandWorkspace focusedWorkspace: workspaces.values.find(w => w.focused) ?? null
    readonly property var activeToplevel: null
    readonly property var focusedMonitor: null
    readonly property bool usingLua: false
    property Component maker: Component { HyprlandWorkspace { hub: root } }
    function dispatch(request) {
        Bridge.command(["hyprctl", "dispatch", request]);
        const m = /^workspace (\d+)$/.exec(request);
        if (m) focusedName = m[1];
    }
    function monitorFor(screen) { return null; }
    function refreshWorkspaces() {}
    function refreshMonitors() {}
    function refreshToplevels() {}
    Component.onCompleted: workspaces.values = ((config.hasWorkspaces ?? true) ? [1, 2, 3, 4, 5].map(n => maker.createObject(root, { name: String(n) })) : [])
}

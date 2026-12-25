pragma Singleton
import QtQml
import Bridge

QtObject {
    id: root
    property Component maker: Component { DesktopEntry {} }
    readonly property ObjectModel applications: ObjectModel { values: [] }
    function byId(id) { return applications.values.find(e => e.name.toLowerCase() === id.replace(/\.desktop$/, "").toLowerCase()) ?? null; }
    function heuristicLookup(name) { return byId(name); }
    Component.onCompleted: applications.values = [
        ["Browser", "Web browser", ["web", "internet"]], ["Calculator", "Calculator", ["math"]], ["Calendar", "Calendar", ["events"]], ["Camera", "Camera", []],
        ["Files", "File manager", ["folder"]], ["Image viewer", "Image viewer", ["photo", "picture"]], ["Mail", "Mail client", ["email"]], ["Music", "Music player", ["audio", "songs"]],
        ["Settings", "System settings", ["preferences"]], ["Terminal", "Terminal", ["shell", "console"]], ["Text editor", "Text editor", ["notes"]], ["Video player", "Video player", ["film"]]
    ].map(([name, genericName, keywords]) => maker.createObject(root, { name, genericName, keywords, command: [name.toLowerCase().replace(/ /g, "-")] }))
}

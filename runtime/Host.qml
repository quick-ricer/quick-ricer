import QtQuick
import Bridge

Item {
    id: host
    readonly property bool shell: config.scope === "shell"
    readonly property real zoom: config.zoom ?? 1

    FontLoader { source: "Inter-Regular.otf" }
    FontLoader { source: "Inter-Bold.otf" }

    Rectangle { anchors.fill: parent; color: config.backdrop ?? "#e8e8e8" }
    Wallpaper { visible: !host.shell }

    Item {
        id: stage
        width: host.shell ? (config.screenWidth ?? 1280) : host.width / host.zoom
        height: host.shell ? (config.screenHeight ?? 720) : host.height / host.zoom
        scale: host.zoom
        transformOrigin: Item.TopLeft
        clip: true
        onWidthChanged: Bridge.screenWidth = width
        onHeightChanged: Bridge.screenHeight = height

        Rectangle { anchors.fill: parent; visible: host.shell; color: config.wallpaper ?? "#5b6b73" }
        Wallpaper { visible: host.shell }

        Loader {
            id: loader
            objectName: "loader"
            // Taking the keyboard has to wait until someone clicks here, or it would leave the editor.
            focus: config.focus ?? false
            // A widget keeps its own size and sits in the middle. Windows and shells fill the screen.
            readonly property bool fills: host.shell || (item && item.edges !== undefined) || (item && item.settings !== undefined)
            x: fills ? 0 : Math.round((parent.width - width) / 2)
            y: fills ? 0 : Math.round((parent.height - height) / 2)
            width: fills ? parent.width : (item ? item.implicitWidth || item.width : 0)
            height: fills ? parent.height : (item ? item.implicitHeight || item.height : 0)
            source: (config.root ?? "") + "qs/" + config.entry
            opacity: 0
            onLoaded: { host.dress(item); opacity = 1; Bridge.send("loaded", [Math.round(item.implicitWidth), Math.round(item.implicitHeight)]); }
            onStatusChanged: if (status === Loader.Error) Bridge.send("failed", true)
        }
    }

    component Wallpaper: Image {
        anchors.fill: parent
        source: visible && config.picture ? Qt.resolvedUrl(config.picture) : ""
        fillMode: Image.PreserveAspectCrop
        mipmap: true
    }

    // The runtime's built-in font is DejaVu. Use Inter wherever a widget didn't choose a font.
    function dress(item) {
        if (!item) return;
        if (item.font !== undefined && item.text !== undefined && item.font.family === Qt.application.font.family) item.font.family = "Inter";
        for (let i = 0; i < (item.children?.length ?? 0); i++) dress(item.children[i]);
    }
    Timer { interval: 400; repeat: true; running: loader.status === Loader.Ready; onTriggered: host.dress(loader.item) }

    readonly property int shot: config.shot ?? 0
    onShotChanged: if (shot > 0 && loader.item) {
        const target = host.shell ? stage : loader;
        target.grabToImage(result => Bridge.send("shot", result.saveToFile("/shot.png")), Qt.size(Math.ceil(target.width * 2), Math.ceil(target.height * 2)));
    }
}

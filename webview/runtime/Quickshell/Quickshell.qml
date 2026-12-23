pragma Singleton
import QtQml
import Bridge

QtObject {
    readonly property var screens: [({ name: "DP-1", width: Bridge.screenWidth, height: Bridge.screenHeight, x: 0, y: 0 })]
    readonly property string shellDir: ""
    function execDetached(command) { Bridge.command(command); }
    function env(name) { return ({ HOME: "/home/user", USER: "user", XDG_CURRENT_DESKTOP: "Hyprland" })[name] ?? ""; }
    function iconPath(name) { return ""; }
    function hasThemeIcon(name) { return false; }
    function shellPath(path) { return config.root ? config.root + "qs/" + path : Qt.resolvedUrl("../qs/" + path); }
    function configPath(path) { return shellPath(path); }
    function reload(hard) { Bridge.send("reload", true); }
}

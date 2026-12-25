import QtQml
import Bridge

QtObject {
    property string title
    property int status: Status.Active
    property string icon
    property string tooltipTitle: title
    property string tooltipDescription
    property bool hasMenu: true
    property bool onlyMenu: false
    property var menu: null
    function activate() { Bridge.command(["tray: open", title]); }
    function secondaryActivate() { Bridge.command(["tray: secondary", title]); }
    function scroll(delta, horizontal) {}
    function display(window, x, y) { Bridge.command(["tray: menu", title]); }
}

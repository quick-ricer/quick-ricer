import QtQuick

FloatingWindow {
    property var anchor
    property var parentWindow
    property int relativeX
    property int relativeY
    property bool grabFocus: false
    visible: false
    color: "transparent"
}

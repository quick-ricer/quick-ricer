import QtQml

QtObject {
    property var hub
    property string name: "1"
    property bool urgent: false
    readonly property bool focused: hub ? hub.focusedName === name : false
    readonly property bool active: focused
    function activate() { hub.focusedName = name; }
}

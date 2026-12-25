import QtQml
import Bridge

QtObject {
    property string name
    property string genericName
    property string comment
    property string icon
    property string execString
    property string startupClass
    property bool noDisplay: false
    property bool runInTerminal: false
    property var command: []
    property var categories: []
    property var keywords: []
    property var actions: []
    function execute() { Bridge.command(command); }
}

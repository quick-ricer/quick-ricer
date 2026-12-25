import QtQml
import Bridge

QtObject {
    property var owner
    property string identifier
    property string text
    function invoke() { Bridge.command(["notification action:", text]); if (!owner.resident) owner.dismiss(); }
}

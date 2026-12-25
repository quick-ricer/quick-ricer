pragma Singleton
import QtQml

QtObject {
    property var quiet: ({})
    property int barTop: 0
    property int barBottom: 0
    property real screenWidth: 1280
    property real screenHeight: 720

    function send(kind, value) { console.info("qr:" + JSON.stringify([kind, value])); }
    function command(list) { send("command", Array.from(list?.command ?? list ?? []).map(String)); }
    function changed(key, value) { if (config[key] !== value) send("set", [key, value]); }
}

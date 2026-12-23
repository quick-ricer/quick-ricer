import QtQml
import Bridge

QtObject {
    id: root
    property var command: []
    property bool running: false
    property var environment: ({})
    property string workingDirectory
    property bool stdinEnabled: false
    property QtObject stdout
    property QtObject stderr
    signal started
    signal exited(int exitCode, int exitStatus)
    onRunningChanged: if (running) { Bridge.command(command); Qt.callLater(() => { running = false; exited(1, 0); }); }
    Component.onCompleted: if (running) Bridge.command(command)
    function startDetached() { Bridge.command(command); }
    function exec(list) { command = list?.command ?? list; running = true; }
    function write(text) {}
    function signal_(number) {}
}

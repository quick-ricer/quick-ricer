import QtQml
import Bridge

// Knows the few system files that meters read. Any other path fails to load.
QtObject {
    id: root
    property string path
    property bool blockLoading: false
    property bool blockAllReads: false
    property bool preload: true
    property bool watchChanges: false
    property bool printErrors: true
    signal loaded
    signal loadFailed(int error)
    signal saved
    signal fileChanged
    function text() { return Machine.read(String(path).replace("file://", "")) ?? ""; }
    function reload() { Qt.callLater(announce); }
    function waitForJob() { return true; }
    function setText(value) { Bridge.command(["write", path]); }
    function announce() { if (path) Machine.read(String(path).replace("file://", "")) === null ? loadFailed(2) : loaded(); }
    onPathChanged: reload()
}

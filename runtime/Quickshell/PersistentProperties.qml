import QtQml

QtObject {
    property string reloadableId
    signal loaded
    signal reloaded
    Component.onCompleted: loaded()
}

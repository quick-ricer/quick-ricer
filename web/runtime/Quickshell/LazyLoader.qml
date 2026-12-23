import QtQuick

Loader {
    property bool loading: false
    default property alias component: root.sourceComponent
    id: root
    active: loading
    anchors.fill: parent
}

import QtQuick

Item {
    property string title
    property alias color: background.color
    property var screen
    property size minimumSize
    property size maximumSize
    default property alias content: holder.data

    anchors.centerIn: parent
    implicitWidth: 400
    implicitHeight: 300
    width: implicitWidth
    height: implicitHeight

    Rectangle { id: background; anchors.fill: parent; color: "white" }
    Item { id: holder; anchors.fill: parent }
}

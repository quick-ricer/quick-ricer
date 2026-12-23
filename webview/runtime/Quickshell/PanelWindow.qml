import QtQuick
import Bridge

// `anchors` can't be redeclared on an Item, so the app renames it to `edges` when it loads the file.
Item {
    id: root

    property WindowEdges edges: WindowEdges {}
    property WindowMargins margins: WindowMargins {}
    property alias color: background.color
    property var screen
    property int exclusiveZone: 0
    property int exclusionMode: ExclusionMode.Auto
    property bool focusable: false
    property bool aboveWindows: true
    property var mask
    default property alias content: holder.data

    readonly property bool wide: edges.left && edges.right
    readonly property bool tall: edges.top && edges.bottom
    readonly property bool bar: wide && !tall && exclusionMode !== ExclusionMode.Ignore
    readonly property int above: bar || exclusionMode === ExclusionMode.Ignore ? 0 : Bridge.barTop
    readonly property int below: bar || exclusionMode === ExclusionMode.Ignore ? 0 : Bridge.barBottom

    implicitWidth: 100
    implicitHeight: 100
    width: wide ? (parent?.width ?? 0) - margins.left - margins.right : implicitWidth
    height: tall ? (parent?.height ?? 0) - above - below - margins.top - margins.bottom : implicitHeight
    x: edges.left ? margins.left : edges.right ? (parent?.width ?? 0) - width - margins.right : ((parent?.width ?? 0) - width) / 2
    y: edges.top ? above + margins.top : edges.bottom ? (parent?.height ?? 0) - below - height - margins.bottom : ((parent?.height ?? 0) - height) / 2

    Binding { when: root.bar && root.visible && root.edges.top; target: Bridge; property: "barTop"; value: root.height + root.margins.top }
    Binding { when: root.bar && root.visible && root.edges.bottom; target: Bridge; property: "barBottom"; value: root.height + root.margins.bottom }

    Rectangle { id: background; anchors.fill: parent; color: "white" }
    Item { id: holder; anchors.fill: parent }
}

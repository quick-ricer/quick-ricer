import QtQml.Models

// Quickshell's lists are models that also have `.values`.
ListModel {
    id: root
    property var values: []
    function refill() { clear(); for (const modelData of values) append({ modelData }); }
    onValuesChanged: refill()
}

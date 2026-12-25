import QtQml

QtObject {
    id: root
    property var server
    property bool tracked: false
    property bool lastGeneration: false
    property string appName: "Test app"
    property string appIcon
    property string summary
    property string body
    property string image
    property string desktopEntry
    property int urgency: NotificationUrgency.Normal
    property real expireTimeout: -1
    property bool resident: false
    property bool transient_: false
    property var actions: []
    property var hints: ({})
    signal closed(int reason)
    onTrackedChanged: server.track(root, tracked)
    function finish(reason) { closed(reason); tracked = false; }
    function dismiss() { finish(NotificationCloseReason.Dismissed); }
    function expire() { finish(NotificationCloseReason.Expired); }
}

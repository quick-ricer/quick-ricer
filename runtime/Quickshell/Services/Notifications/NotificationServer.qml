import QtQml
import Bridge

QtObject {
    id: root
    property bool keepOnReload: true
    property bool persistenceSupported: false
    property bool bodySupported: true
    property bool bodyMarkupSupported: false
    property bool bodyHyperlinksSupported: false
    property bool bodyImagesSupported: false
    property bool actionsSupported: false
    property bool actionIconsSupported: false
    property bool imageSupported: false
    property bool inlineReplySupported: false
    property var extraHints: []
    readonly property ObjectModel trackedNotifications: ObjectModel { values: [] }
    signal notification(Notification notification)

    property Component maker: Component { Notification { server: root } }
    property Component actionMaker: Component { NotificationAction {} }
    function track(n, on) {
        const rest = trackedNotifications.values.filter(x => x !== n);
        trackedNotifications.values = on ? [...rest, n] : rest;
    }
    function deliver(values, actions) {
        const n = maker.createObject(root, values);
        n.actions = actions.map(text => actionMaker.createObject(n, { owner: n, text, identifier: text.toLowerCase() }));
        notification(n);
    }

    // The app raises this number to send another one.
    readonly property int sent: config.sent ?? 0
    property int seen: 0
    onSentChanged: if (sent > seen) {
        seen = sent;
        deliver({ summary: config.notifyTitle ?? "Test message", body: config.notifyBody ?? "", urgency: config.notifyUrgent ? NotificationUrgency.Critical : NotificationUrgency.Normal }, ["Open"]);
    }
    Component.onCompleted: {
        seen = sent;
        const first = [["Backup", "Backup finished", "1,204 files copied."], ["Calendar", "Test event in 10 minutes", "Room 2"], ["Mail", "Test sender", "Can you look at this before lunch?"], ["Updates", "12 updates available", ""]];
        for (let i = 0; i < Math.min(first.length, config.notifications ?? 2); i++) deliver({ appName: first[i][0], summary: first[i][1], body: first[i][2] }, i === 1 ? ["Snooze", "Open"] : []);
    }
}

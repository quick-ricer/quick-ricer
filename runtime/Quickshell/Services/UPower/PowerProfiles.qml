pragma Singleton
import QtQml
import Bridge

QtObject {
    property int profile: 1
    readonly property bool hasPerformanceProfile: true
    readonly property int degradationReason: 0
    readonly property int wantProfile: config.profile ?? 1
    onWantProfileChanged: profile = wantProfile
    onProfileChanged: Bridge.changed("profile", profile)
    Component.onCompleted: profile = wantProfile
}

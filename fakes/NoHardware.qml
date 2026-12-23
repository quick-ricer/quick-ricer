import QtQml
import Quickshell.Hyprland
import Quickshell.Services.Mpris
import Quickshell.Services.Pipewire
import Quickshell.Services.UPower

// A desktop PC with nothing playing: widgets must survive every service being empty.
QtObject {
    Component.onCompleted: {
        UPower.displayDevice.isLaptopBattery = false;
        UPower.displayDevice.ready = false;
        Pipewire.defaultAudioSink = null;
        Mpris.players.values = [];
        Hyprland.workspaces.values = [];
    }
}

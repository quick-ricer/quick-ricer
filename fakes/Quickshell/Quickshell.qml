pragma Singleton
import QtQml

QtObject {
    property var commands: []
    function execDetached(command) { commands = commands.concat([Array.from(command.command ?? command).join(" ")]); }
}

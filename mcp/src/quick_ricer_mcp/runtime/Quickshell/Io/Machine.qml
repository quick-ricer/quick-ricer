pragma Singleton
import QtQml

// A made-up computer whose processor and memory use follow the app's sliders.
QtObject {
    property real busy: 0
    property real idle: 0
    property double last: 0
    function read(path) {
        if (path === "/proc/stat") {
            const now = Date.now();
            if (now - last > 50) {
                const used = Math.max(0, Math.min(100, (config.cpu ?? 32) + (Math.random() - 0.5) * 14));
                busy += used; idle += 100 - used; last = now;
            }
            return `cpu  ${Math.round(busy)} 0 0 ${Math.round(idle)} 0 0 0 0 0 0\n`;
        }
        if (path === "/proc/meminfo") {
            const total = 16000000, free = Math.round(total * (1 - (config.memory ?? 54) / 100));
            return `MemTotal:       ${total} kB\nMemFree:        ${free} kB\nMemAvailable:   ${free} kB\n`;
        }
        if (path === "/proc/loadavg") return ((config.cpu ?? 32) / 12.5).toFixed(2) + " 0.50 0.40 1/900 4242\n";
        if (path === "/proc/uptime") return "19324.21 90211.40\n";
        if (/^\/sys\/class\/(thermal|hwmon)\/.*temp/.test(path)) return String(38000 + (config.cpu ?? 32) * 400) + "\n";
        return null;
    }
}

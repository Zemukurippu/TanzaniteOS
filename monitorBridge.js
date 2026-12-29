/* ========================================
   Tanzanite Monitor Bridge
======================================== */

const TanzaniteBridge = (() => {

    const PROTOCOL = "TanzaniteBridge";
    const VERSION = 1;

    const CONFIG = {
        handshakeTimeout: 5000,
        heartbeatInterval: 5000,
        heartbeatTimeout: 15000
    };

    let monitorFrame = null;
    let status = "disconnected";
    let lastHeartbeat = null;

    let heartbeatTimer = null;
    let timeoutTimer = null;

    const logs = [];
    const MAX_LOGS = 100;

    function log(level, message) {
        logs.unshift({
            time: Date.now(),
            level,
            message
        });

        if (logs.length > MAX_LOGS) {
            logs.length = MAX_LOGS;
        }

        console.log(
            "[TanzaniteBridge]",
            message
        );
    }

    function clearTimers() {
        if (heartbeatTimer !== null) {
            clearInterval(heartbeatTimer);
            heartbeatTimer = null;
        }

        if (timeoutTimer !== null) {
            clearTimeout(timeoutTimer);
            timeoutTimer = null;
        }
    }

    function registerMonitor(frame) {
        if (!(frame instanceof HTMLIFrameElement)) {
            return false;
        }

        unregisterMonitor();

        monitorFrame = frame;
        status = "connecting";

        log("info", "Monitor登録・接続待機");

        timeoutTimer = setTimeout(() => {
            if (status !== "connected") {
                status = "disconnected";
                log("error", "ハンドシェイクタイムアウト");
            }
        }, CONFIG.handshakeTimeout);

        return true;
    }

    function unregisterMonitor() {
        clearTimers();

        monitorFrame = null;
        status = "disconnected";
        lastHeartbeat = null;
    }

    function send(type, payload = null) {
        if (
            !monitorFrame ||
            !monitorFrame.contentWindow
        ) {
            return false;
        }

        monitorFrame.contentWindow.postMessage(
            {
                protocol: PROTOCOL,
                version: VERSION,
                type,
                payload
            },
            window.location.origin
        );

        return true;
    }

    function startHeartbeat() {
        if (heartbeatTimer !== null) {
            clearInterval(heartbeatTimer);
        }

        heartbeatTimer = setInterval(() => {

            if (status !== "connected") return;

            const now = Date.now();

            if (
                lastHeartbeat !== null &&
                now - lastHeartbeat >
                    CONFIG.heartbeatTimeout
            ) {
                status = "disconnected";

                log(
                    "error",
                    "Monitor応答タイムアウト"
                );

                clearTimers();
                return;
            }

            send("PING", {
                time: now
            });

        }, CONFIG.heartbeatInterval);
    }

    function receive(event) {
        if (event.origin !== window.location.origin) {
            return;
        }

        if (!monitorFrame) return;

        if (event.source !== monitorFrame.contentWindow) {
            return;
        }

        const data = event.data;

        if (
            !data ||
            data.protocol !== PROTOCOL ||
            data.version !== VERSION
        ) {
            return;
        }

        if (data.type === "HELLO") {

            if (status !== "connecting") return;

            status = "connected";
            lastHeartbeat = Date.now();

            if (timeoutTimer !== null) {
                clearTimeout(timeoutTimer);
                timeoutTimer = null;
            }

            send("WELCOME", {
                services: ["p2p", "wolfx"],
                time: Date.now()
            });

            log("info", "Monitor接続確立");

            startHeartbeat();
            return;
        }

        if (data.type === "PONG") {
            if (status !== "connected") return;

            lastHeartbeat = Date.now();
        }
    }

    /* ========================================
     P2Pデータ転送
    ======================================== */

    function forwardP2P(data) {

        if (status !== "connected") {
            return false;
        }

        return send("P2P_DATA", data);
    }

    function getStatus() {
        return {
            status,
            registered: monitorFrame !== null,
            lastHeartbeat,
            logs: [...logs]
        };
    }

    window.addEventListener("message", receive);

    return {
        registerMonitor,
        unregisterMonitor,
        send,
        forwardP2P,
        getStatus
    };

})();
/* ========================================
   Tanzanite Network Service
======================================== */

const TanzaniteNetwork = (() => {

    const services = new Map();

    const listeners = new Map();

    function subscribe(id, callback) {
        if (!listeners.has(id)) {
            listeners.set(id, new Set());
        }

        listeners.get(id).add(callback);

        return () => {
            listeners.get(id)?.delete(callback);
        };
    }

    function publish(id, data) {
        const callbacks = listeners.get(id);
        if (!callbacks) return;

        for (const callback of callbacks) {
            try {
                callback(data);
            } catch (err) {
                console.error(
                    "[TanzaniteNetwork] 配信先エラー",
                    id,
                    err
                );
            }
        }
    }

    const CONFIG = {
        reconnectBase: 3000,
        reconnectMax: 30000,
        watchdogInterval: 5000,
        staleTimeout: 30000
    };

    function registerWebSocket(id, url) {
        if (services.has(id)) return;

        const service = {
            id,
            type: "websocket",
            url,
            socket: null,
            status: "disconnected",
            lastMessageAt: null,
            reconnectAttempts: 0,
            reconnectTimer: null,
            enabled: true
        };

        services.set(id, service);
        connect(service);
    }

    function connect(service) {
        if (!service.enabled) return;

        if (
            service.socket &&
            (
                service.socket.readyState === WebSocket.OPEN ||
                service.socket.readyState === WebSocket.CONNECTING
            )
        ) {
            return;
        }

        service.status = "connecting";

        let ws;

        try {
            ws = new WebSocket(service.url);
        } catch (err) {
            console.error("[TanzaniteNetwork] 接続失敗", service.id, err);
            scheduleReconnect(service);
            return;
        }

        service.socket = ws;

        ws.onopen = () => {
            if (service.socket !== ws) return;

            service.status = "connected";
            service.reconnectAttempts = 0;

            console.log("[TanzaniteNetwork] 接続成功", service.id);
        };

        ws.onmessage = event => {
        if (service.socket !== ws) return;

        service.lastMessageAt = Date.now();
        service.status = "connected";

        let data;

        try {
            data = JSON.parse(event.data);
        } catch (err) {
            console.warn(
                "[TanzaniteNetwork] JSON解析失敗",
                service.id
            );
            return;
        }

        // ========================================
        // Wolfx Heartbeat処理
        // ========================================

        if (
            service.id === "wolfx" &&
            data !== null &&
            typeof data === "object" &&
            !Array.isArray(data) &&
            data.type === "heartbeat"
        ) {

            // Heartbeatの基本検証
            const validHeartbeat =
                Number.isInteger(data.ver) &&
                typeof data.id === "string" &&
                /^\d{1,32}$/.test(data.id) &&
                Number.isFinite(data.timestamp) &&
                data.timestamp > 0;

            if (!validHeartbeat) {
                console.warn(
                    "[TanzaniteNetwork] 不正なHeartbeat",
                    data
                );
                return;
            }

            // HeartbeatはEEW検証・配信の対象外
            return;
        }

        // ========================================
        // Tanzanite Security 検証
        // ========================================

        if (typeof TanzaniteSecurity !== "undefined") {

            let valid = false;

            try {
                valid = TanzaniteSecurity.inspect(
                    service.id,
                    data
                );

            } catch (err) {

                console.error(
                    "[TanzaniteNetwork] セキュリティ検証例外",
                    service.id,
                    err
                );

                return;
            }

            if (!valid) {

                console.warn(
                    "[TanzaniteNetwork] データ検証失敗",
                    {
                        service: service.id,
                        dataType: typeof data,
                        isArray: Array.isArray(data),
                        keys:
                            data !== null &&
                            typeof data === "object"
                                ? Object.keys(data)
                                : [],
                        data: data
                    }
                );

                return;
            }
        }

        
        console.log(
            "[TanzaniteNetwork] 検証済みデータ",
            service.id,
            data
        );
        // 検証済みデータを購読先へ配信
        publish(service.id, data);
    };

        ws.onerror = err => {
            if (service.socket !== ws) return;

            console.error("[TanzaniteNetwork] 通信エラー", service.id, err);
            service.status = "error";
        };

        ws.onclose = () => {
            if (service.socket !== ws) return;

            service.socket = null;
            service.status = "disconnected";

            scheduleReconnect(service);
        };
    }


    function scheduleReconnect(service) {
        if (!service.enabled || service.reconnectTimer !== null) {
            return;
        }

        service.reconnectAttempts++;

        const delay = Math.min(
            CONFIG.reconnectMax,
            CONFIG.reconnectBase *
            Math.pow(2, Math.min(service.reconnectAttempts - 1, 4))
        );

        service.reconnectTimer = setTimeout(() => {
            service.reconnectTimer = null;
            connect(service);
        }, delay);
    }

    function watchdog() {
        const now = Date.now();

        for (const service of services.values()) {
            if (service.type !== "websocket") continue;
            if (!service.enabled) continue;

            // WebSocketの実際の接続状態を確認
            const socket = service.socket;

            if (!socket) continue;

            if (socket.readyState === WebSocket.OPEN) {
                service.status = "connected";

                // 無通信は正常な場合もあるため警告しない
                continue;
            }

            if (socket.readyState === WebSocket.CONNECTING) {
                service.status = "connecting";
                continue;
            }

            if (
                socket.readyState === WebSocket.CLOSING ||
                socket.readyState === WebSocket.CLOSED
            ) {
                service.status = "disconnected";
            }
        }
    }

    function getStatus() {
        const now = Date.now();

        return [...services.values()].map(service => ({
            id: service.id,
            type: service.type,
            status: service.status,
            lastMessageAt: service.lastMessageAt,

            // 最終受信からの経過秒数
            silenceSeconds: service.lastMessageAt === null
                ? null
                : Math.floor(
                    (now - service.lastMessageAt) / 1000
                ),

            reconnectAttempts: service.reconnectAttempts
        }));
    }

    function stopAll() {

        // Watchdogを停止
        if (watchdogTimer !== null) {
            clearInterval(watchdogTimer);
            watchdogTimer = null;
        }

        for (const service of services.values()) {
            service.enabled = false;

            if (service.reconnectTimer !== null) {
                clearTimeout(service.reconnectTimer);
                service.reconnectTimer = null;
            }

            if (service.socket) {
                service.socket.close();
                service.socket = null;
            }

            service.status = "stopped";
        }
    }

    let watchdogTimer = setInterval(
        watchdog,
        CONFIG.watchdogInterval
    );

    return {
        registerWebSocket,
        subscribe,
        getStatus,
        stopAll
    };

})();
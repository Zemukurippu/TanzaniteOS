/* ========================================
   Tanzanite Service Manager
======================================== */

const TanzaniteServices = (() => {

    const services = new Map();
    const logs = [];

    const MAX_LOGS = 200;

    const CONFIG = {
        checkInterval: 5000,
        maxFailures: 3,
        recoveryCooldown: 30000
    };

    function addLog(service, level, message) {
        logs.unshift({
            time: Date.now(),
            service,
            level,
            message
        });

        if (logs.length > MAX_LOGS) {
            logs.length = MAX_LOGS;
        }
    }

    function register(id, options) {
        if (services.has(id)) return false;

        services.set(id, {
            id,
            healthCheck: options.healthCheck,
            recover: options.recover,
            status: "healthy",
            failures: 0,
            lastCheck: null,
            lastRecovery: null,
            circuitOpen: false
        });

        addLog(id, "info", "サービス登録");
        return true;
    }

    async function checkService(service) {
        if (stopped || service.circuitOpen) return;

        service.lastCheck = Date.now();

        let healthy = false;

        try {
            healthy = await service.healthCheck();
        } catch (err) {
            healthy = false;
            addLog(
                service.id,
                "error",
                "HealthCheck例外: " + err.message
            );
        }

        // シャットダウン後の結果は反映しない
        if (stopped) return;

        if (healthy) {
            service.status = "healthy";
            service.failures = 0;
            return;
        }

        service.failures++;
        service.status = "unhealthy";

        addLog(
            service.id,
            "warn",
            "HealthCheck失敗 " + service.failures
        );

        if (service.failures >= CONFIG.maxFailures) {
            service.circuitOpen = true;
            service.status = "circuit_open";

            addLog(
                service.id,
                "error",
                "Circuit Breaker作動"
            );

            return;
        }

        const now = Date.now();

        if (
            service.lastRecovery !== null &&
            now - service.lastRecovery <
                CONFIG.recoveryCooldown
        ) {
            return;
        }

        service.lastRecovery = now;
        service.status = "recovering";

        try {
            await service.recover();

            addLog(
                service.id,
                "info",
                "復旧処理を実行"
            );
        } catch (err) {
            addLog(
                service.id,
                "error",
                "復旧失敗: " + err.message
            );
        }
    }

    async function checkAll() {
        for (const service of services.values()) {
            await checkService(service);
        }
    }

    function getStatus() {
        return {
            services: [...services.values()].map(s => ({
                id: s.id,
                status: s.status,
                failures: s.failures,
                circuitOpen: s.circuitOpen,
                lastCheck: s.lastCheck,
                lastRecovery: s.lastRecovery
            })),
            logs: [...logs]
        };
    }

        let monitorTimer = setInterval(
        checkAll,
        CONFIG.checkInterval
    );

    let stopped = false;

    function stopAll() {
        if (stopped) return;

        stopped = true;

        if (monitorTimer !== null) {
            clearInterval(monitorTimer);
            monitorTimer = null;
        }

        for (const service of services.values()) {
            service.status = "stopped";
            service.circuitOpen = false;
        }

        addLog(
            "system",
            "info",
            "サービス監視を停止"
        );
    }

    return {
        register,
        getStatus,
        stopAll
    };

})();
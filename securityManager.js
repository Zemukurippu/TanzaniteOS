/* ========================================
   Tanzanite Security Manager
======================================== */

const TanzaniteSecurity = (() => {

    const logs = [];
    const MAX_LOGS = 200;

    const eventCache = new Map();
    const MAX_EVENTS = 500;

    const stats = {
        accepted: 0,
        rejected: 0,
        duplicates: 0
    };

    function addLog(level, source, message) {
        logs.unshift({
            time: Date.now(),
            level,
            source,
            message
        });

        if (logs.length > MAX_LOGS) {
            logs.length = MAX_LOGS;
        }
    }

    function validateJSON(data) {
        return (
            data !== null &&
            typeof data === "object" &&
            !Array.isArray(data)
        );
    }

    function validateP2P(data) {
        if (!validateJSON(data)) return false;

        if (!Number.isInteger(data.code)) return false;

        const allowedCodes = [551, 554, 556];

        if (!allowedCodes.includes(data.code)) {
            return false;
        }

        return true;
    }

    function validateWolfx(data) {
        if (!validateJSON(data)) return false;

        if (data.type !== "jma_eew") return false;

        if (
            data.EventID === null ||
            data.EventID === undefined ||
            String(data.EventID).trim() === ""
        ) {
            return false;
        }

        const serial = Number(data.Serial);

        if (
            !Number.isSafeInteger(serial) ||
            serial < 1 ||
            serial > 10000
        ) {
            return false;
        }

        return true;
    }

    function validate(source, data) {
        if (source === "p2p") {
            return validateP2P(data);
        }

        if (source === "wolfx") {
            return validateWolfx(data);
        }

        return false;
    }

    function isDuplicate(source, data) {
        let key;

        if (source === "wolfx") {
            key =
                `${source}_${data.EventID}_${data.Serial}_${data.isCancel}`;
        } else {
            key =
                `${source}_${data.id}_${data.code}`;
        }

        if (eventCache.has(key)) {
            return true;
        }

        eventCache.set(key, Date.now());

        if (eventCache.size > MAX_EVENTS) {
            const oldest = eventCache.keys().next().value;
            eventCache.delete(oldest);
        }

        return false;
    }

    function inspect(source, data) {
        if (!validate(source, data)) {
            stats.rejected++;

            addLog(
                "error",
                source,
                "不正なデータを破棄"
            );

            return false;
        }

        if (isDuplicate(source, data)) {
            stats.duplicates++;

            return false;
        }

        stats.accepted++;
        return true;
    }

    function getStatus() {
        return {
            ...stats,
            logs: [...logs]
        };
    }

    return {
        inspect,
        getStatus
    };

})();
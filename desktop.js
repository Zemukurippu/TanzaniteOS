const windowLayer = document.getElementById("windowLayer");
const taskbarApps = document.getElementById("taskbarApps");
const startMenu = document.getElementById("startMenu");

const OS = {
    windows: new Map(),
    nextZIndex: 100,
    startedAt: Date.now()
};

const apps = {

    browser: {
        title: "Tanzanite Browser",
        render: renderBrowserApp
    },

    workshop: {
        title: "WorkShop",
        render: renderWorkShopApp
    },
    settings: {
        title: "Settings",
        render: renderSettingsApp
    },
    system: {
        title: "System Monitor",
        render: renderSystemMonitor
    },
    network: {
        title: "Network Monitor",
        render: renderNetworkMonitor
    },
    security: {
        title: "Security Center",
        render: renderSecurityCenter
    },
    services: {
        title: "Service Center",
        render: renderServiceCenter
    }

};

// WorkShop ZIPアプリ: インストール記録と仮想ファイルを利用して起動
const WORKSHOP_STORE = "Tanzanite_WorkShop_Installed_v1";
const workshopIdOK = id => typeof id === "string" && /^[a-z0-9-]{1,64}$/.test(id);
const workshopKey = id => "workshop:" + id;
function workshopRecords() {
    try { const value = JSON.parse(localStorage.getItem(WORKSHOP_STORE) || "{}"); return value && typeof value === "object" && !Array.isArray(value) ? value : {}; }
    catch { return {}; }
}
function refreshWorkShopApps() {
    const records = workshopRecords();
    for (const key of Object.keys(apps)) {
        if (key.startsWith("workshop:") && !records[key.slice(9)]) delete apps[key];
    }
    for (const [id, record] of Object.entries(records)) {
        if (!workshopIdOK(id) || !record || typeof record.name !== "string") continue;
        const key = workshopKey(id);
        apps[key] = {
            title: record.name.slice(0, 100) + " (WorkShop)",
            render(container) {
                container.style.padding = "0";
                container.style.overflow = "hidden";
                const frame = document.createElement("iframe");
                frame.title = record.name.slice(0, 100);
                frame.setAttribute("sandbox", "allow-scripts");
                frame.referrerPolicy = "no-referrer";
                const appURL = new URL(
                    "./__tanzanite_files__/" + id + "/index.html",
                    location.href
                );

                (async () => {
                    try {
                        const cache = await caches.open(
                            "Tanzanite_WorkShop_Files_v1"
                        );

                        const response = await cache.match(appURL.href);

                        if (!response) {
                            throw new Error("index.htmlが見つかりません");
                        }

                        const html = await response.text();

                        const baseURL = appURL.href.replace(/[^/]+$/, "");

                        const baseTag = document.createElement("base");
                        baseTag.href = baseURL;

                        const parsed = new DOMParser().parseFromString(
                            html,
                            "text/html"
                        );

                        parsed.head.prepend(baseTag);
                        // WorkShop静的ファイルの準備
                        await TanzaniteStaticAssets.prepare(parsed, id);

                        // WorkShop環境であることをアプリに通知
                        const workshopEnvironment = document.createElement("script");

                        workshopEnvironment.textContent = `
                            window.TANZANITE_WORKSHOP = true;
                            window.TANZANITE_APP_ID = ${JSON.stringify(id)};
                        `;

                        parsed.head.prepend(workshopEnvironment);

                        // WorkShop Runtime Bridgeを最初に実行
                        parsed.head.insertAdjacentHTML(
                            "afterbegin",
                            TanzaniteRuntimeBridge.bootstrap(id)
                        );

                        // このiframeにアプリIDを関連付ける
                        TanzaniteRuntimeBridge.attach(frame, id);

                        // WorkShop 動的SVGマーカー修復
                        const dynamicImageBridge = document.createElement("script");

                        dynamicImageBridge.textContent = `
                        (() => {
                            const fixedImages = new WeakSet();
                            let markerDataURL = null;
                            let loadingPromise = null;

                            async function loadMarker() {
                                if (markerDataURL) return markerDataURL;
                                if (loadingPromise) return loadingPromise;

                                loadingPromise = (async () => {
                                    const url = new URL(
                                        "QW_UI/EQINFOhypo.svg",
                                        document.baseURI
                                    );

                                    const response = await fetch(url);

                                    if (!response.ok) {
                                        throw new Error("SVG取得失敗: " + response.status);
                                    }

                                    const blob = await response.blob();

                                    return await new Promise((resolve, reject) => {
                                        const reader = new FileReader();

                                        reader.onload = () => resolve(reader.result);
                                        reader.onerror = reject;

                                        reader.readAsDataURL(blob);
                                    });
                                })();

                                try {
                                    markerDataURL = await loadingPromise;
                                    return markerDataURL;
                                } finally {
                                    loadingPromise = null;
                                }
                            }

                            async function fixMarkers() {
                                const markers = [...document.querySelectorAll("img")]
                                    .filter(img =>
                                        img.alt === "Marker" &&
                                        img.complete &&
                                        img.naturalWidth === 0 &&
                                        !fixedImages.has(img)
                                    );

                                if (markers.length === 0) return;

                                try {
                                    const dataURL = await loadMarker();

                                    for (const img of markers) {
                                        if (!img.isConnected) continue;

                                        img.src = dataURL;
                                        fixedImages.add(img);
                                    }

                                    console.log(
                                        "[WorkShop] 震源マーカーSVG修復:",
                                        markers.length
                                    );

                                } catch (error) {
                                    console.error(
                                        "[WorkShop] SVG修復失敗:",
                                        error
                                    );
                                }
                            }

                            const observer = new MutationObserver(() => {
                                fixMarkers();
                            });

                            function start() {
                                observer.observe(document.documentElement, {
                                    childList: true,
                                    subtree: true
                                });

                                fixMarkers();
                                setInterval(fixMarkers, 1000);
                            }

                            if (document.readyState === "loading") {
                                document.addEventListener("DOMContentLoaded", start, {
                                    once: true
                                });
                            } else {
                                start();
                            }
                        })();
                        `;

                        parsed.head.insertBefore(
                            dynamicImageBridge,
                            parsed.head.firstElementChild?.nextSibling ?? null
                        );
                        

                        frame.srcdoc = "<!DOCTYPE html>\n" +
                            parsed.documentElement.outerHTML;

                        console.log(
                            "[WorkShop] HTML読み込み成功:",
                            id
                        );

                    } catch (error) {
                        console.error(
                            "[WorkShop] 起動失敗:",
                            error
                        );

                        container.textContent =
                            "アプリを起動できません: " + error.message;
                    }
                })();

                frame.style.cssText = "width:100%;height:100%;border:0;display:block";
                container.append(frame);
            }
        };
    }
}
async function launchWorkShopApp(id) {
    if (!workshopIdOK(id) || !workshopRecords()[id]) throw Error("アプリがインストールされていません");
    if (!('serviceWorker' in navigator)) throw Error("Service Worker非対応です");
    const root = new URL('./', location.href);
    await navigator.serviceWorker.register(new URL('workshopServiceWorker.js', root).href, {scope:root.pathname});
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) throw Error("初回登録が完了しました。Tanzaniteを再読み込みしてください");
    const url = new URL('./__tanzanite_files__/' + id + '/index.html', root);
    const response = await fetch(url, {cache:'no-store'});
    if (!response.ok) throw Error("index.htmlを取得できません (HTTP " + response.status + ")");
    refreshWorkShopApps();
    openApp(workshopKey(id));
}
window.TanzaniteWorkShopLaunch = launchWorkShopApp;
window.addEventListener("message", event => {
    const frame = document.querySelector('.os-window iframe[src="./workshop/workshop.html"]');
    if (event.origin !== location.origin || event.source !== frame?.contentWindow) return;
    const msg = event.data;
    if (msg?.source !== "TanzaniteWorkShop") return;
    if (msg.type === "APP_INSTALLED" || msg.type === "APP_REMOVED") refreshWorkShopApps();
    if (msg.type === "LAUNCH_INSTALLED" && workshopIdOK(msg.id)) {
        launchWorkShopApp(msg.id).catch(err => alert("起動できません: " + err.message));
    }
});
refreshWorkShopApps();
function focusWindow(win) {
    OS.nextZIndex++;
    win.style.zIndex = OS.nextZIndex;
}

/* ========================================
   Tanzanite Mobile Orientation Manager
======================================== */

function isMobileTanzanite() {
    return window.matchMedia("(max-width: 768px)").matches;
}

async function requestLandscape() {
    if (!isMobileTanzanite()) return;

    try {
        if (!document.fullscreenElement) {
            await document.documentElement.requestFullscreen();
        }

        if (screen.orientation?.lock) {
            await screen.orientation.lock("landscape");
            console.log("[Tanzanite] 横画面へ切り替え成功");
        }
    } catch (error) {
        console.warn(
            "[Tanzanite] 横画面への切り替え不可:",
            error
        );
    }
}

async function releaseLandscape() {
    if (!isMobileTanzanite()) return;

    try {
        screen.orientation?.unlock?.();

        if (document.fullscreenElement) {
            await document.exitFullscreen();
        }
    } catch (error) {
        console.warn(
            "[Tanzanite] 画面方向の復元失敗:",
            error
        );
    }
}

function openApp(appId) {
    const app = apps[appId];
    if (!app) return;

    if (appId !== "workshop") {
        requestLandscape();
    }

    if (OS.windows.has(appId)) {
        const existing = OS.windows.get(appId);
        existing.style.display = "block";
        focusWindow(existing);
        return;
    }

    const win = document.createElement("section");
    win.className = "os-window";

    // iPhone版：WorkShopアプリを横画面表示
    if (
        /iPhone/i.test(navigator.userAgent) &&
        appId.startsWith("workshop:")
    ) {
        win.classList.add("mobile-landscape");
    }

    win.style.left = (150 + OS.windows.size * 30) + "px";
    win.style.top = (70 + OS.windows.size * 30) + "px";

    // QuakeWide Monitorは大きめのウィンドウで起動
    if (
        appId === "workshop" ||
        appId === "workshopMonitor" ||
        appId.startsWith("workshop:")
    ) {
        win.style.width = "min(1100px, 90vw)";
        win.style.height = "min(750px, 85vh)";
    }

    const header = document.createElement("div");
    header.className = "window-header";

    const title = document.createElement("strong");
    title.textContent = app.title;

    const controls = document.createElement("div");
    controls.className = "window-controls";

    const minimize = document.createElement("button");
    minimize.textContent = "−";
    minimize.title = "最小化";

    const maximize = document.createElement("button");
    maximize.textContent = "□";
    maximize.title = "最大化";

    const close = document.createElement("button");
    close.textContent = "×";
    close.title = "閉じる";

    controls.append(minimize, maximize, close);
    header.append(title, controls);

    const content = document.createElement("div");
    content.className = "window-content";

    // アプリ専用UIを生成
    if (typeof app.render === "function") {
        app.render(content);
    } else {
        content.textContent = app.content || "";
    }

    win.append(header, content);
    windowLayer.appendChild(win);

    OS.windows.set(appId, win);
    focusWindow(win);

    const taskButton = document.createElement("button");
    taskButton.textContent = app.title;
    taskbarApps.appendChild(taskButton);

    taskButton.onclick = () => {
        win.style.display = "block";
        focusWindow(win);
    };

    minimize.onclick = () => {
        win.style.display = "none";
    };

    maximize.onclick = () => {
        if (win.dataset.maximized === "true") {
            win.style.width = "min(650px, 80vw)";
            win.style.height = "min(420px, 70vh)";
            win.style.left = "150px";
            win.style.top = "70px";
            win.dataset.maximized = "false";
        } else {
            win.style.left = "0";
            win.style.top = "0";
            win.style.width = "100%";
            win.style.height = "100%";
            win.dataset.maximized = "true";
        }
        focusWindow(win);
    };

    close.onclick = () => {
        win.remove();
        taskButton.remove();
        OS.windows.delete(appId);

        if (OS.windows.size === 0) {
            releaseLandscape();
        }
    };

    win.addEventListener("pointerdown", () => {
        focusWindow(win);
    });

    enableDragging(win, header);
}

function enableDragging(win, header) {
    if (win.classList.contains("mobile-landscape")) {
        return;
    }

    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;

    header.addEventListener("pointerdown", event => {
        if (event.target.closest("button")) return;
        if (win.dataset.maximized === "true") return;

        dragging = true;

        const rect = win.getBoundingClientRect();
        offsetX = event.clientX - rect.left;
        offsetY = event.clientY - rect.top;

        header.setPointerCapture(event.pointerId);
    });

    header.addEventListener("pointermove", event => {
        if (!dragging) return;

        const maxX = Math.max(
            0,
            windowLayer.clientWidth - win.offsetWidth
        );

        const maxY = Math.max(
            0,
            windowLayer.clientHeight - win.offsetHeight
        );

        win.style.left =
            Math.max(0, Math.min(maxX, event.clientX - offsetX)) + "px";

        win.style.top =
            Math.max(0, Math.min(maxY, event.clientY - offsetY)) + "px";
    });

    header.addEventListener("pointerup", () => {
        dragging = false;
    });

    header.addEventListener("pointercancel", () => {
        dragging = false;
    });
}

document.querySelectorAll("[data-app]").forEach(button => {
    button.addEventListener("click", () => {
        openApp(button.dataset.app);
        startMenu.hidden = true;
    });
});

document.getElementById("startButton").onclick = () => {
    startMenu.hidden = !startMenu.hidden;
};

function updateClock() {
    const now = new Date();

    document.getElementById("clock").textContent =
        now.toLocaleString("ja-JP", {
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
        });
}

updateClock();
setInterval(updateClock, 1000);

/* ========================================
   Tanzanite
   Settings / Application Manager
======================================== */

const OS_SETTINGS_KEY = "Tanzanite_Settings";
const LEGACY_OS_SETTINGS_KEY = "QuakeWide_OS_Settings";

const OS_DEFAULT_SETTINGS = {
    accentColor: "#6366f1",
    animations: true
};

let osSettings = {
    ...OS_DEFAULT_SETTINGS
};

// 設定適用
function applyOSSettings() {
    document.documentElement.style.setProperty(
        "--os-accent",
        osSettings.accentColor
    );

    document.documentElement.classList.toggle(
        "os-no-animation",
        !osSettings.animations
    );
}

// 設定読み込み
function loadOSSettings() {
    try {
        const saved = localStorage.getItem(OS_SETTINGS_KEY) ?? localStorage.getItem(LEGACY_OS_SETTINGS_KEY);

        if (saved) {
            const parsed = JSON.parse(saved);

            if (
                parsed &&
                typeof parsed === "object" &&
                !Array.isArray(parsed)
            ) {
                const allowedColors = [
                    "#6366f1",
                    "#0088ff",
                    "#22c55e",
                    "#ef4444"
                ];

                if (allowedColors.includes(parsed.accentColor)) {
                    osSettings.accentColor = parsed.accentColor;
                }

                if (typeof parsed.animations === "boolean") {
                    osSettings.animations = parsed.animations;
                }
            }
        }
    } catch (err) {
        console.error("OS設定読み込み失敗", err);
    }

    applyOSSettings();
}

// 設定保存
function saveOSSettings() {
    try {
        localStorage.setItem(
            OS_SETTINGS_KEY,
            JSON.stringify(osSettings)
        );
    } catch (err) {
        console.error("OS設定保存失敗", err);
    }

    applyOSSettings();
}

// Settingsアプリ
function renderSettingsApp(container) {
    container.innerHTML = `
        <div class="os-settings">
            <div class="os-setting-card">
                <div class="os-setting-title">テーマカラー</div>
                <div class="os-setting-description">
                    Tanzaniteのアクセントカラーを変更します。
                </div>
                <select id="osAccentSelect">
                    <option value="#6366f1">青紫（標準）</option>
                    <option value="#0088ff">ブルー</option>
                    <option value="#22c55e">グリーン</option>
                    <option value="#ef4444">レッド</option>
                </select>
            </div>

            <div class="os-setting-card">
                <div class="os-setting-title">
                    ウィンドウアニメーション
                </div>
                <div class="os-setting-description">
                    ウィンドウのアニメーションを有効にします。
                </div>
                <label>
                    <input type="checkbox" id="osAnimationToggle">
                    アニメーションを有効にする
                </label>
            </div>

            <div class="os-setting-card">
                <button id="osResetSettings">
                    初期設定に戻す
                </button>
            </div>
        </div>
    `;

    const accentSelect =
        container.querySelector("#osAccentSelect");

    const animationToggle =
        container.querySelector("#osAnimationToggle");

    accentSelect.value = osSettings.accentColor;
    animationToggle.checked = osSettings.animations;

    accentSelect.addEventListener("change", () => {
        osSettings.accentColor = accentSelect.value;
        saveOSSettings();
    });

    animationToggle.addEventListener("change", () => {
        osSettings.animations = animationToggle.checked;
        saveOSSettings();
    });

    container.querySelector("#osResetSettings")
        .addEventListener("click", () => {
            osSettings = {
                ...OS_DEFAULT_SETTINGS
            };

            saveOSSettings();

            accentSelect.value = osSettings.accentColor;
            animationToggle.checked = osSettings.animations;
        });
}

/* ========================================
   Tanzanite Monitor Bridge
======================================== */
  // Tanzanite WorkShop
  function renderWorkShopApp(container) {
      container.style.padding = "0";
      container.style.overflow = "hidden";
      const frame = document.createElement("iframe");
      frame.src = "./workshop/workshop.html";
      frame.title = "Tanzanite WorkShop";
      frame.style.width = "100%";
      frame.style.height = "100%";
      frame.style.border = "none";
      container.appendChild(frame);
  }
// System Monitor
function renderSystemMonitor(container) {
    container.innerHTML = `
        <div class="os-system-info">
            <div class="os-system-item">
                <div class="os-system-label">OS稼働時間</div>
                <div class="os-system-value" id="osUptime">0秒</div>
            </div>

            <div class="os-system-item">
                <div class="os-system-label">起動中のアプリ数</div>
                <div class="os-system-value" id="osAppCount">0</div>
            </div>

            <div class="os-system-item">
                <div class="os-system-label">起動中のアプリ</div>
                <div id="osAppList"></div>
            </div>
        </div>
    `;

    function update() {
        if (!container.isConnected) return;

        const uptime =
            Math.floor((Date.now() - OS.startedAt) / 1000);

        container.querySelector("#osUptime").textContent =
            uptime + "秒";

        container.querySelector("#osAppCount").textContent =
            OS.windows.size;

        const list = container.querySelector("#osAppList");
        list.replaceChildren();

        for (const appId of OS.windows.keys()) {
            const item = document.createElement("div");
            item.textContent = apps[appId]?.title || appId;
            list.appendChild(item);
        }
    }

    update();

    const timer = setInterval(() => {
        if (!container.isConnected) {
            clearInterval(timer);
            return;
        }

        update();
    }, 1000);
}

// OS起動時に設定を復元
loadOSSettings();

/* ========================================
   Tanzanite Network Initialization
======================================== */

TanzaniteNetwork.registerWebSocket(
    "p2p",
    "wss://api.p2pquake.net/v2/ws"
);

TanzaniteNetwork.registerWebSocket(
    "wolfx",
    "wss://ws-api.wolfx.jp/jma_eew"
);

/* ========================================
   Tanzanite Network Monitor
======================================== */

function renderNetworkMonitor(container) {

    container.innerHTML = `
        <div class="os-system-info">
            <div class="os-system-item">
                <div class="os-system-label">通信サービス</div>
                <div id="networkServiceList"></div>
            </div>
        </div>
    `;

    function update() {
        if (!container.isConnected) return;

        const list =
            container.querySelector("#networkServiceList");

        list.replaceChildren();

        const statuses = TanzaniteNetwork.getStatus();

        for (const service of statuses) {
            const item = document.createElement("div");
            item.className = "os-system-item";

            const lastMessage = service.lastMessageAt
                ? new Date(service.lastMessageAt)
                    .toLocaleTimeString("ja-JP")
                : "未受信";

            item.textContent =
                `${service.id.toUpperCase()} | ` +
                `状態: ${service.status} | ` +
                `最終受信: ${lastMessage} | ` +
                `再接続回数: ${service.reconnectAttempts}`;

            list.appendChild(item);
        }
    }

    update();

    const timer = setInterval(() => {
        if (!container.isConnected) {
            clearInterval(timer);
            return;
        }

        update();
    }, 1000);
}

/* ========================================
   Tanzanite Security Center
======================================== */

function renderSecurityCenter(container) {

    container.innerHTML = `
        <div class="os-system-info">
            <div class="os-system-item">
                <div class="os-system-label">受信データ検証</div>
                <div class="os-system-value" id="securityAccepted">0</div>
            </div>

            <div class="os-system-item">
                <div class="os-system-label">破棄したデータ</div>
                <div class="os-system-value" id="securityRejected">0</div>
            </div>

            <div class="os-system-item">
                <div class="os-system-label">重複データ</div>
                <div class="os-system-value" id="securityDuplicates">0</div>
            </div>

            <div class="os-system-item">
                <div class="os-system-label">セキュリティログ</div>
                <div id="securityLogs"></div>
            </div>
        </div>
    `;

    function update() {
        if (!container.isConnected) return;

        const status = TanzaniteSecurity.getStatus();

        container.querySelector("#securityAccepted").textContent =
            status.accepted;

        container.querySelector("#securityRejected").textContent =
            status.rejected;

        container.querySelector("#securityDuplicates").textContent =
            status.duplicates;

        const list = container.querySelector("#securityLogs");
        list.replaceChildren();

        for (const log of status.logs.slice(0, 20)) {
            const item = document.createElement("div");

            const time = new Date(log.time)
                .toLocaleTimeString("ja-JP");

            item.textContent =
                `[${time}] ${log.source}: ${log.message}`;

            list.appendChild(item);
        }
    }

    update();

    const timer = setInterval(() => {
        if (!container.isConnected) {
            clearInterval(timer);
            return;
        }

        update();
    }, 1000);
}

/* ========================================
   Tanzanite Service Registration
======================================== */

TanzaniteServices.register("network", {
    healthCheck: async () => {
        const statuses = TanzaniteNetwork.getStatus();

        return statuses.every(service =>
            service.status === "connected" ||
            service.status === "connecting"
        );
    },

    recover: async () => {
        console.warn(
            "[TanzaniteServices] Network復旧要求"
        );

        // 現段階では自動再接続はNetwork Managerに任せる
    }
});

TanzaniteServices.register("security", {
    healthCheck: async () => {
        return (
            typeof TanzaniteSecurity !== "undefined" &&
            typeof TanzaniteSecurity.inspect === "function" &&
            typeof TanzaniteSecurity.getStatus === "function"
        );
    },

    recover: async () => {
        console.warn(
            "[TanzaniteServices] Security復旧要求"
        );

        // Security Managerは自動再生成しない
    }
});

/* ========================================
   Tanzanite Service Center
======================================== */

function renderServiceCenter(container) {

    container.innerHTML = `
        <div class="os-system-info">
            <div class="os-system-item">
                <div class="os-system-label">サービス状態</div>
                <div id="serviceStatusList"></div>
            </div>

            <div class="os-system-item">
                <div class="os-system-label">障害ログ</div>
                <div id="serviceLogs"></div>
            </div>
        </div>
    `;

    function update() {
        if (!container.isConnected) return;

        const status = TanzaniteServices.getStatus();

        const list = container.querySelector("#serviceStatusList");
        list.replaceChildren();

        for (const service of status.services) {
            const item = document.createElement("div");
            item.className = "os-system-item";

            item.textContent =
                `${service.id.toUpperCase()} | ` +
                `状態: ${service.status} | ` +
                `失敗回数: ${service.failures}`;

            list.appendChild(item);
        }

        const logs = container.querySelector("#serviceLogs");
        logs.replaceChildren();

        for (const log of status.logs.slice(0, 20)) {
            const item = document.createElement("div");

            const time = new Date(log.time)
                .toLocaleTimeString("ja-JP");

            item.textContent =
                `[${time}] ${log.service}: ${log.message}`;

            logs.appendChild(item);
        }
    }

    update();

    const timer = setInterval(() => {
        if (!container.isConnected) {
            clearInterval(timer);
            return;
        }

        update();
    }, 1000);
}

/* ========================================
   Tanzanite Shutdown Manager
======================================== */

let osShutdownStarted = false;

function waitOS(ms) {
    return new Promise(resolve =>
        setTimeout(resolve, ms)
    );
}

async function shutdownOS() {
    if (osShutdownStarted) return;

    osShutdownStarted = true;

    const screen =
        document.getElementById("osShutdownScreen");

    const status =
        document.getElementById("osShutdownStatus");

    screen.hidden = false;
    startMenu.hidden = true;

    try {
        status.textContent =
            "ネットワークサービスを停止しています...";

        if (typeof TanzaniteNetwork !== "undefined") {
            TanzaniteNetwork.stopAll();
        }

        await waitOS(500);

        status.textContent =
            "システムサービスを停止しています...";

        if (typeof TanzaniteServices !== "undefined") {
            TanzaniteServices.stopAll();
        }

        await waitOS(500);

        status.textContent =
            "アプリケーションを終了しています...";

        for (const win of OS.windows.values()) {
            win.remove();
        }

        OS.windows.clear();
        taskbarApps.replaceChildren();

        await waitOS(500);

        status.textContent =
            "シャットダウンしています...";

        await waitOS(700);

        // シャットダウン完了
        screen.classList.add("os-powered-off");

        status.textContent =
            "シャットダウンが完了しました";

        // 終了専用ページへ移動
        window.location.replace("./shutdown.html");

    } catch (err) {
        console.error(
            "[Tanzanite] シャットダウン失敗",
            err
        );

        status.textContent =
            "シャットダウン中にエラーが発生しました";
    }
}

document.getElementById("osShutdownButton")
    .addEventListener("click", shutdownOS);

/* ========================================
   Tanzanite P2P Bridge Integration
======================================== */

TanzaniteNetwork.subscribe(
    "p2p",
    data => {
        TanzaniteBridge.forwardP2P(data);
    }
);

/* ========================================
   Tanzanite Browser Application
======================================== */

function renderBrowserApp(container) {

    container.style.padding = "0";
    container.style.overflow = "hidden";

    const root = document.createElement("div");
    root.className = "tz-browser";

    root.innerHTML = `
        <div class="tz-browser-toolbar">
            <button id="tzBack" title="戻る">←</button>
            <button id="tzForward" title="進む">→</button>
            <button id="tzReload" title="再読み込み">⟳</button>

            <input
                id="tzAddress"
                class="tz-browser-address"
                type="text"
                placeholder="URLを入力"
                autocomplete="off"
            >

            <button id="tzGo">移動</button>
            <button id="tzExternal" title="外部ブラウザーで開く">↗</button>
        </div>

        <iframe
            id="tzBrowserFrame"
            class="tz-browser-frame"
            title="Web Browser"
            referrerpolicy="no-referrer"
        ></iframe>

        <div class="tz-browser-message" id="tzBrowserMessage">
            URLを入力してください。
        </div>
    `;

    container.appendChild(root);

    const address = root.querySelector("#tzAddress");
    const frame = root.querySelector("#tzBrowserFrame");
    const message = root.querySelector("#tzBrowserMessage");

    const history = [];
    let historyIndex = -1;

    function normalizeURL(value) {
        let url = value.trim();

        if (!url) return null;

        if (!/^https?:\/\//i.test(url)) {
            url = "https://" + url;
        }

        try {
            const parsed = new URL(url);

            if (
                parsed.protocol !== "http:" &&
                parsed.protocol !== "https:"
            ) {
                return null;
            }

            return parsed.href;
        } catch {
            return null;
        }
    }

    function navigate(url, addHistory = true) {
        const normalized = normalizeURL(url);

        if (!normalized) {
            message.textContent = "有効なURLを入力してください。";
            return;
        }

        address.value = normalized;
        frame.src = normalized;

        message.textContent =
            "読み込み中...";

        if (addHistory) {
            history.splice(historyIndex + 1);
            history.push(normalized);
            historyIndex = history.length - 1;
        }
    }

    root.querySelector("#tzGo").onclick = () => {
        navigate(address.value);
    };

    address.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            navigate(address.value);
        }
    });

    root.querySelector("#tzBack").onclick = () => {
        if (historyIndex <= 0) return;

        historyIndex--;
        navigate(history[historyIndex], false);
    };

    root.querySelector("#tzForward").onclick = () => {
        if (historyIndex >= history.length - 1) return;

        historyIndex++;
        navigate(history[historyIndex], false);
    };

    root.querySelector("#tzReload").onclick = () => {
        if (historyIndex < 0) return;

        frame.src = history[historyIndex];
    };

    root.querySelector("#tzExternal").onclick = () => {
        const normalized = normalizeURL(address.value);

        if (!normalized) return;

        window.open(
            normalized,
            "_blank",
            "noopener,noreferrer"
        );
    };

    frame.addEventListener("load", () => {
        message.textContent =
            "読み込みが完了しました。表示されない場合は外部ブラウザーで開いてください。";
    });
}
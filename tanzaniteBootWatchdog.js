/* Tanzanite standalone boot watchdog. Load before all OS scripts. */
(() => {
  'use strict';
  const LOG_KEY = 'Tanzanite_CriticalErrorLogs_v1';
  const WINDOW_MS = 5 * 60 * 1000;
  const LIMIT = 3;
  const TIMEOUT_MS = 15000;
  const core = new Set(['desktop.js', 'securityManager.js', 'serviceManager.js', 'networkManager.js', 'monitorBridge.js', 'workshopRuntimeBridge.js', 'workshopStaticAssets.js']);
  const startedAt = Date.now();
  let completed = false;
  let failed = false;
  let timer;
  const safeText = v => String(v ?? 'UNKNOWN').slice(0, 500);
  function readLogs() {
    try { const logs = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); return Array.isArray(logs) ? logs : []; }
    catch { return []; }
  }
  function recentCount() {
    const now = Date.now();
    return readLogs().filter(x => {
      const t = Date.parse(x.timestamp);
      return Number.isFinite(t) && t <= now && now - t < WINDOW_MS;
    }).length;
  }
  function save(code, message) {
    try {
      const logs = readLogs();
      logs.unshift({ timestamp: new Date().toISOString(), code, message, uptimeMs: Date.now() - startedAt, path: location.pathname, userAgent: navigator.userAgent });
      localStorage.setItem(LOG_KEY, JSON.stringify(logs.slice(0, 50)));
    } catch (e) { console.error('[Tanzanite Boot] Log storage unavailable', e); }
  }
  function fail(code, message) {
    if (completed || failed) return;
    failed = true;
    clearTimeout(timer);
    const c = safeText(code), m = safeText(message);
    console.error('[Tanzanite BOOT CRITICAL]', c, m);
    save(c, m);
    let overlay = document.getElementById('tzBootFailureScreen');
    if (!overlay) {
      overlay = document.createElement('section');
      overlay.id = 'tzBootFailureScreen';
      overlay.setAttribute('role', 'alertdialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#820b17;color:white;font:16px system-ui,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;overflow:auto';
      overlay.innerHTML = '<div style="max-width:640px;width:100%"><h1 style="font-size:clamp(24px,5vw,38px)">Tanzanite 起動エラー</h1><p>OSの初期化が完了しませんでした。</p><pre id="tzBootFailureDetail" style="white-space:pre-wrap;overflow-wrap:anywhere;background:#500610;padding:16px;border-radius:8px"></pre><p id="tzBootFailureNotice"></p><button id="tzBootRestart" type="button" style="padding:12px 20px;border:0;border-radius:8px;cursor:pointer">再起動</button></div>';
      (document.body || document.documentElement).appendChild(overlay);
    }
    overlay.querySelector('#tzBootFailureDetail').textContent = c + '\n' + m;
    const button = overlay.querySelector('#tzBootRestart');
    const blocked = recentCount() >= LIMIT;
    button.disabled = blocked;
    overlay.querySelector('#tzBootFailureNotice').textContent = blocked ? '5分以内に重大エラーが3回発生したため再起動を制限しています。' : '';
    button.onclick = () => { if (recentCount() < LIMIT) location.reload(); };
    button.focus();
    try { const sound = new Audio('./sounds/Critical.wav'); sound.play().catch(() => {}); } catch {}
  }
  const matchesCore = file => {
    try { return core.has(new URL(file, location.href).pathname.split('/').pop()); }
    catch { return false; }
  };
  window.addEventListener('error', e => {
    if (e instanceof ErrorEvent && matchesCore(e.filename)) {
      fail('BOOT_SCRIPT_ERROR', `${e.message} (${e.filename}:${e.lineno}:${e.colno})`);
    } else if (e.target instanceof HTMLScriptElement && matchesCore(e.target.src)) {
      fail('BOOT_SCRIPT_LOAD_FAILED', e.target.src);
    }
  }, true);
  timer = setTimeout(() => fail('BOOT_TIMEOUT', 'OS起動完了通知が15秒以内にありませんでした。'), TIMEOUT_MS);
  window.TanzaniteBoot = Object.freeze({
    get completed() { return completed; },
    get failed() { return failed; },
    complete() { if (!failed) { completed = true; clearTimeout(timer); console.info('[Tanzanite Boot] Completed'); } },
    fail
  });
})();

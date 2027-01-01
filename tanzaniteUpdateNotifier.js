/* Tanzanite WorkShop update notifications (OS-side catalog metadata only) */
(() => {
  'use strict';
  const DEFAULT = 'https://zemukurippu.github.io/TanzaniteOS_WorkShop/apps.json';
  const SOURCES = 'Tanzanite_WorkShop_Catalogs_v1';
  const INSTALLED = 'Tanzanite_WorkShop_Installed_v1';
  const INTERVAL = 30 * 60 * 1000;
  const DISMISSED = 'Tanzanite_WorkShop_DismissedUpdates_v1';
  const dismissed = new Set();
  let checking = false;
  let timer = null;
  let retryTimer = null;
  let current = [];
  let lastFailures = 0;
  let currentInstalled = {};
  const persistDismissed = () => {
    try { localStorage.setItem(DISMISSED, JSON.stringify(Object.fromEntries([...dismissed].map(x => [x, true])))); }
    catch (e) { console.warn('[Tanzanite Updates] 通知状態の保存失敗', e); }
  };
  const getJSON = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  };
  for (const key of Object.keys(getJSON(DISMISSED, {}))) dismissed.add(key);
  function parts(value) {
    const m = String(value).match(/^(\d+(?:\.\d+)*)(?:[_-](OPENBETA|ALPHA|BETA|RC)[_-]?(\d+))?$/i);
    if (!m) return null;
    return { numbers: m[1].split('.').map(Number), stage: (m[2] || 'STABLE').toUpperCase(), revision: Number(m[3] || 0) };
  }
  function newer(a, b) {
    a = parts(a); b = parts(b);
    if (!a || !b) return false;
    for (let i = 0; i < Math.max(a.numbers.length, b.numbers.length); i++) {
      const x = a.numbers[i] || 0, y = b.numbers[i] || 0;
      if (x !== y) return x > y;
    }
    const ranks = {ALPHA: 0, BETA: 1, OPENBETA: 1, RC: 2, STABLE: 3};
    if (ranks[a.stage] !== ranks[b.stage]) return ranks[a.stage] > ranks[b.stage];
    return a.revision > b.revision;
  }
  function ensureUI() {
    let root = document.getElementById('tzUpdateNotice');
    if (root) return root;
    root = document.createElement('aside');
    root.id = 'tzUpdateNotice';
    root.hidden = true;
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
    root.style.cssText = 'position:absolute;right:16px;bottom:72px;z-index:9999;max-width:min(370px,calc(100% - 32px));background:#17223b;color:#edf1ff;border:1px solid #6366f1;border-radius:12px;padding:16px;box-shadow:0 8px 28px #0008;font:14px system-ui,sans-serif';
    const title = document.createElement('strong'); title.id = 'tzUpdateNoticeTitle';
    const details = document.createElement('p'); details.id = 'tzUpdateNoticeDetails';
    details.style.cssText = 'color:#cbd5f5;white-space:pre-line';
    const open = document.createElement('button'); open.type = 'button'; open.textContent = 'WorkShopを開く';
    const dismiss = document.createElement('button'); dismiss.type = 'button'; dismiss.textContent = '後で';
    for (const btn of [open, dismiss]) btn.style.cssText = 'background:#6059d5;color:white;border:0;border-radius:7px;padding:9px;margin-right:8px;cursor:pointer';
    open.addEventListener('click', () => {
      document.querySelector('[data-app="workshop"]')?.click();
      root.hidden = true;
    });
    dismiss.addEventListener('click', () => {
      for (const app of current) dismissed.add(app.id + ':' + app.version);
      persistDismissed();
      root.hidden = true;
    });
    root.append(title, details, open, dismiss);
    document.body.append(root);
    return root;
  }
  async function check() {
    if (checking) return;
    checking = true;
    try {
      const installed = getJSON(INSTALLED, {});
      if (!installed || typeof installed !== 'object' || Array.isArray(installed)) return;
      const extra = getJSON(SOURCES, []);
      const urls = [DEFAULT, ...(Array.isArray(extra) ? extra.slice(0, 20) : [])];
      const updates = new Map();
      let successes = 0, failures = 0;
      for (const value of new Set(urls)) {
        try {
          const url = new URL(value);
          if (url.protocol !== 'https:' || url.username || url.password) continue;
          const response = await fetch(url.href, {cache:'no-store', mode:'cors'});
          if (!response.ok) throw Error('HTTP ' + response.status);
          const text = await response.text();
          if (text.length > 500000) throw Error('カタログが大きすぎます');
          const data = JSON.parse(text);
          if (!Array.isArray(data.apps) || data.apps.length > 100) throw Error('カタログ形式が不正');
          successes++;
          for (const app of data.apps) {
            if (!app || typeof app.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(app.id)) continue;
            if (!Object.prototype.hasOwnProperty.call(installed, app.id)) continue;
            if (newer(app.version, installed[app.id]?.version) && (!updates.has(app.id) || newer(app.version, updates.get(app.id).version))) {
              updates.set(app.id, {name:String(app.name || app.id).slice(0,100), version:String(app.version).slice(0,50), id:app.id});
            }
          }
        } catch (error) { failures++; console.warn('[Tanzanite Updates] カタログ確認失敗:', error); }
      }
      lastFailures = failures;
      if (successes === 0) {
        // Do not hide an existing notice when all catalogs are unavailable.
        console.warn('[Tanzanite Updates] 全配布元の確認に失敗しました');
        if (!retryTimer) retryTimer = setTimeout(() => {
          retryTimer = null;
          check().catch(console.error);
        }, 60000);
        return;
      }
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      currentInstalled = installed;
      current = [...updates.values()].sort((a,b) => a.name.localeCompare(b.name, 'ja'));
      // Dismissal is version-specific; a newer release can notify again.
      const fresh = current.filter(app => !dismissed.has(app.id + ':' + app.version));
      const root = ensureUI();
      if (!fresh.length) { root.hidden = true; return; }
      document.getElementById('tzUpdateNoticeTitle').textContent = `🔔 ${fresh.length}件のアプリ更新があります`;
      document.getElementById('tzUpdateNoticeDetails').textContent = fresh.map(a => `${a.name}: ${installed[a.id].version} → ${a.version}`).join('\n');
      root.hidden = false;
    } finally { checking = false; }
  }
  function start() {
    ensureUI();
    check().catch(console.error);
    timer = setInterval(() => check().catch(console.error), INTERVAL);
    // Recheck after returning from WorkShop, or when another tab changes installation state.
    window.addEventListener('focus', () => check().catch(console.error));
    window.addEventListener('storage', event => {
      if ([INSTALLED, SOURCES, DISMISSED].includes(event.key)) {
        if (event.key === DISMISSED) {
          dismissed.clear();
          for (const key of Object.keys(getJSON(DISMISSED, {}))) dismissed.add(key);
        }
        check().catch(console.error);
      }
    });
    window.addEventListener('message', event => {
      if (event.origin !== location.origin || event.data?.source !== 'TanzaniteWorkShop') return;
      if (event.data.type === 'APP_INSTALLED' || event.data.type === 'APP_REMOVED') {
        setTimeout(() => check().catch(console.error), 100);
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
  window.TanzaniteUpdateNotifier = Object.freeze({check, getStatus: () => ({checking, available: current.length, failedSources: lastFailures, dismissed: dismissed.size})});
})();

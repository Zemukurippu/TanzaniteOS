/* Tanzanite local screen lock. Not a security boundary against browser profile access. */
(() => {
  'use strict';
  const KEY = 'Tanzanite_LoginVerifier_v1';
  const ITERATIONS = 310000;
  const enc = new TextEncoder();
  const b64 = bytes => btoa(String.fromCharCode(...bytes));
  const unb64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
  let unlocked = false;
  let resolveReady;
  const ready = new Promise(resolve => { resolveReady = resolve; });
  let overlay;

  async function derive(password, salt, iterations) {
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', salt, iterations}, key, 256);
    return new Uint8Array(bits);
  }
  function record() {
    try {
      const r = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (r && r.version === 1 && typeof r.salt === 'string' && typeof r.hash === 'string' &&
          Number.isInteger(r.iterations) && r.iterations >= 100000 && r.iterations <= 1000000) return r;
    } catch {}
    return null;
  }
  function hasPassword() { return localStorage.getItem(KEY) !== null; }
  async function verify(password) {
    const r = record();
    if (!r) return false;
    const expected = unb64(r.hash);
    const actual = await derive(password, unb64(r.salt), r.iterations);
    if (expected.length !== actual.length) return false;
    let diff = 0;
    for (let i=0;i<expected.length;i++) diff |= expected[i] ^ actual[i];
    return diff === 0;
  }
  async function setPassword(password) {
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw Error('パスワードは8〜128文字にしてください');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await derive(password, salt, ITERATIONS);
    localStorage.setItem(KEY, JSON.stringify({version:1, salt:b64(salt), hash:b64(hash), iterations:ITERATIONS}));
  }
  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'tzLoginOverlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:#080e22;color:#f8fafc;display:flex;align-items:center;justify-content:center;padding:20px;font:16px system-ui,sans-serif';
    overlay.innerHTML = '<form id="tzLoginForm" style="width:min(380px,100%);padding:26px;background:#151b32;border:1px solid #39446c;border-radius:16px"><h2>Tanzanite ログイン</h2><label for="tzLoginPassword">パスワード</label><input id="tzLoginPassword" type="password" autocomplete="current-password" required style="display:block;width:100%;padding:12px;margin:12px 0;background:#0b1122;color:white;border:1px solid #64748b;border-radius:8px"><p id="tzLoginMessage" role="status" aria-live="polite"></p><button type="submit" style="padding:11px 20px;background:#6366f1;border:0;border-radius:8px;color:white">ログイン</button></form>';
    document.body.append(overlay);
    const form = overlay.querySelector('form');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const input = overlay.querySelector('#tzLoginPassword');
      const msg = overlay.querySelector('#tzLoginMessage');
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        if (await verify(input.value)) {
          unlocked = true;
          resolveReady();
          input.value = '';
          overlay.remove(); overlay = null;
          return;
        }
        msg.textContent = 'パスワードが正しくありません';
        input.value = '';
      } catch { msg.textContent = '認証処理に失敗しました'; }
      finally { button.disabled = false; }
    });
    overlay.querySelector('input').focus();
    return overlay;
  }
  function lock() {
    if (!hasPassword()) return;
    unlocked = false;
    ensureOverlay();
  }
  function renderSettings(container) {
    const section = document.createElement('section');
    section.className = 'os-setting-card';
    section.innerHTML = '<div class="os-setting-title">ログインパスワード</div><p>8文字以上。パスワードを忘れると、この画面からは復旧できません。</p><form id="tzPasswordForm"><input type="password" id="tzOldPassword" placeholder="現在のパスワード" autocomplete="current-password"><input type="password" id="tzNewPassword" placeholder="新しいパスワード（解除する場合は空欄）" autocomplete="new-password"><input type="password" id="tzConfirmPassword" placeholder="新しいパスワードを再入力" autocomplete="new-password"><button type="submit">保存 / 解除</button></form><p id="tzPasswordStatus" role="status" aria-live="polite"></p>';
    container.append(section);
    const old = section.querySelector('#tzOldPassword');
    old.hidden = !hasPassword();
    const form = section.querySelector('form');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const msg = section.querySelector('#tzPasswordStatus');
      const next = section.querySelector('#tzNewPassword').value;
      const confirm = section.querySelector('#tzConfirmPassword').value;
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        if (hasPassword() && !(await verify(old.value))) throw Error('現在のパスワードが違います');
        if (next !== confirm) throw Error('新しいパスワードが一致しません');
        if (next) await setPassword(next);
        else if (hasPassword()) localStorage.removeItem(KEY);
        else throw Error('新しいパスワードを入力してください');
        msg.textContent = next ? 'パスワードを設定しました' : 'パスワードを解除しました';
        form.reset(); old.hidden = !hasPassword();
      } catch(err) { msg.textContent = err.message; }
      finally { button.disabled = false; }
    });
  }
  window.TanzaniteAuth = Object.freeze({lock,renderSettings,hasPassword,ready});
  document.addEventListener('DOMContentLoaded', () => { if (hasPassword()) lock(); else { unlocked = true; resolveReady(); } }, {once:true});
})();

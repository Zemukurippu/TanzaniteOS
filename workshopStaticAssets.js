/* Tanzanite WorkShop static asset preparation v3.
   Runs in trusted Desktop before sandboxed srcdoc is assigned.
   No same-origin privilege is granted to the app frame. */
(() => {
  'use strict';
  const CACHE = 'Tanzanite_WorkShop_Files_v1';
  const MAX_TOTAL = 80 * 1024 * 1024;
  const MAX_SINGLE = 25 * 1024 * 1024;
  const allowed = /^[a-z0-9-]{1,64}$/;
  const root = new URL('./', location.href);
  const mime = {svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',wav:'audio/wav',mp3:'audio/mpeg',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',ico:'image/x-icon'};
  const bytesToBase64 = bytes => {
    let str = '';
    for (let i=0;i<bytes.length;i+=0x4000) str += String.fromCharCode(...bytes.subarray(i,i+0x4000));
    return btoa(str);
  };
  async function prepare(parsed,id) {
    if (!allowed.test(id) || !parsed?.head || !parsed?.body) throw Error('Invalid WorkShop document');
    const base = new URL('__tanzanite_files__/' + id + '/',root);
    const cache = await caches.open(CACHE);
    let total = 0;
    const loaded = new Map();
    const inApp = u => u.origin === base.origin && u.pathname.startsWith(base.pathname);
    async function read(raw,context=base.href) {
      const url = new URL(raw,context);
      if (!inApp(url) || url.search || url.hash) return null;
      const path = url.pathname.slice(base.pathname.length);
      if (!path || path.split('/').some(s=>!s || s==='.' || s==='..')) throw Error('Invalid resource path');
      if (loaded.has(url.href)) return loaded.get(url.href);
      const response = await cache.match(url.href);
      if (!response) throw Error('Missing app asset: '+path);
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > MAX_SINGLE || (total += buffer.byteLength) > MAX_TOTAL) throw Error('Asset limit exceeded');
      const item = {url,buffer, text:()=>new TextDecoder().decode(buffer)};
      loaded.set(url.href,item);
      return item;
    }
    const dataURL = (item,type) => 'data:'+type+';base64,'+bytesToBase64(new Uint8Array(item.buffer));
    // Rewrite relative CSS url(...) references using the CSS file as base.
    async function rewriteCSS(text,cssURL) {
      const matches = [...text.matchAll(/url\(\s*(['"]?)([^)'"\s]+)\1\s*\)/gi)];
      for (const m of matches) {
        const raw=m[2];
        if (/^(data:|blob:|#)/i.test(raw)) continue;
        const item=await read(raw,cssURL);
        if (!item) continue;
        const ext=item.url.pathname.split('.').pop().toLowerCase();
        text=text.replace(m[0],'url("'+dataURL(item,mime[ext] || 'application/octet-stream')+'")');
      }
      return text;
    }
    // Convert stylesheet links in-place, preserving their order.
    for (const link of [...parsed.querySelectorAll('link[rel~="stylesheet"][href]')]) {
      const item=await read(link.getAttribute('href'));
      if (!item) continue;
      const style=parsed.createElement('style');
      style.textContent=await rewriteCSS(item.text(),item.url.href);
      link.replaceWith(style);
    }
    // External app-local scripts become inline scripts, in the same document order.
    for (const script of [...parsed.querySelectorAll('script[src]')]) {
      const item=await read(script.getAttribute('src'));
      if (!item) continue;
      if (script.type === 'module') throw Error('Local module scripts are not supported yet');
      const replacement=parsed.createElement('script');
      replacement.textContent=item.text().replace(/<\/script/gi,'<\\/script');
      script.replaceWith(replacement);
    }
    // Rewrite media and icon URLs to data URLs.
    for (const el of [...parsed.querySelectorAll('img[src],audio[src],video[poster],source[src],link[rel~="icon"][href]')]) {
      const attr=el.hasAttribute('src')?'src':el.hasAttribute('poster')?'poster':'href';
      const item=await read(el.getAttribute(attr));
      if (!item) continue;
      const ext=item.url.pathname.split('.').pop().toLowerCase();
      el.setAttribute(attr,dataURL(item,mime[ext] || 'application/octet-stream'));
    }
    console.info('[WorkShop Assets] Prepared',id,loaded.size,'files');
    return parsed;
  }
  window.TanzaniteStaticAssets=Object.freeze({prepare});
})();

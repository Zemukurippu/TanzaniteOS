/* Tanzanite WorkShop Runtime Bridge v2: sandboxed fetch + isolated Storage shim. */
(() => {
  'use strict';
  const CACHE = 'Tanzanite_WorkShop_Files_v1';
  const STORE_PREFIX = 'Tanzanite_WorkShop_AppStorage_v1:';
  const MAX_STORAGE = 1024 * 1024;
  const MAX_FILE = 25 * 1024 * 1024;
  const frames = new WeakMap();
  const validId = id => typeof id === 'string' && /^[a-z0-9-]{1,64}$/.test(id);
  const root = new URL('./', location.href);
  const filesPath = new URL('__tanzanite_files__/', root).pathname;
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  function getStorage(id) {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORE_PREFIX + id) || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      return Object.fromEntries(Object.entries(parsed).filter(([k,v]) => typeof v === 'string'));
    } catch { return {}; }
  }
  function attach(frame,id) {
    if (!(frame instanceof HTMLIFrameElement) || !validId(id)) throw Error('Invalid app frame');
    frames.set(frame,id);
  }
  window.addEventListener('message', async event => {
    const frame = [...document.querySelectorAll('iframe')].find(f => f.contentWindow === event.source);
    const id = frame && frames.get(frame);
    if (!id || event.origin !== 'null' || event.data?.bridge !== 'TanzaniteWorkShopRuntime') return;
    const msg = event.data;
    if (msg.type === 'STORE') {
      try {
        const current = getStorage(id);
        if (msg.op === 'set' && typeof msg.key === 'string' && typeof msg.value === 'string') current[msg.key] = msg.value;
        else if (msg.op === 'remove' && typeof msg.key === 'string') delete current[msg.key];
        else if (msg.op === 'clear') Object.keys(current).forEach(k => delete current[k]);
        else return;
        const encoded = JSON.stringify(current);
        if (encoded.length > MAX_STORAGE) { console.warn('[WorkShop] Storage quota exceeded:',id); return; }
        localStorage.setItem(STORE_PREFIX + id, encoded);
      } catch (err) { console.warn('[WorkShop] Storage write failed:',err); }
      return;
    }
    if (msg.type !== 'FETCH' || !event.ports?.[0]) return;
    const port = event.ports[0];
    try {
      const url = new URL(msg.url);
      const prefix = filesPath + id + '/';
      if (url.origin !== location.origin || !url.pathname.startsWith(prefix) || url.search || url.hash ||
          url.pathname.slice(prefix.length).split('/').some(s => !s || s === '.' || s === '..')) throw Error('Access denied');
      const cache = await caches.open(CACHE);
      const response = await cache.match(url.href);
      if (!response) { port.postMessage({status:404,body:new ArrayBuffer(0)}); return; }
      const data = await response.arrayBuffer();
      if (data.byteLength > MAX_FILE) throw Error('File too large');
      port.postMessage({status:200,type:response.headers.get('Content-Type') || 'application/octet-stream',body:data},[data]);
    } catch(err) { port.postMessage({error:String(err.message || err)}); }
    finally { port.close(); }
  });
  function bootstrap(id) {
    if (!validId(id)) throw Error('Invalid app id');
    const prefix = new URL('__tanzanite_files__/' + id + '/', root).href;
    const snapshot = getStorage(id);
    const setup = function(prefix,initial) {
      const data = Object.assign(Object.create(null),initial);
      const notify = (op,key,value) => parent.postMessage({bridge:'TanzaniteWorkShopRuntime',type:'STORE',op,key,value},'*');
      const storage = {
        get length() { return Object.keys(data).length; },
        key(n) { return Object.keys(data)[n] ?? null; },
        getItem(k) { k=String(k); return Object.prototype.hasOwnProperty.call(data,k) ? data[k] : null; },
        setItem(k,v) { k=String(k); v=String(v); data[k]=v; notify('set',k,v); },
        removeItem(k) { k=String(k); delete data[k]; notify('remove',k); },
        clear() { for(const k of Object.keys(data)) delete data[k]; notify('clear'); }
      };
      const proxy = new Proxy(storage,{
        get(t,k) { if(k in t) return Reflect.get(t,k,t); return data[k]; },
        set(t,k,v) { t.setItem(k,v); return true; },
        deleteProperty(t,k) { t.removeItem(k); return true; },
        ownKeys(t) { return Object.keys(data); },
        getOwnPropertyDescriptor(t,k) { return Object.prototype.hasOwnProperty.call(data,k) ? {configurable:true,enumerable:true,writable:true,value:data[k]} : undefined; }
      });
      try { Object.defineProperty(window,'localStorage',{configurable:true,get:()=>proxy}); }
      catch(e) { console.warn('[WorkShop] localStorage shim unavailable',e); }
      const originalFetch = window.fetch.bind(window);
      window.fetch = (input,init) => {
        const raw = typeof input === 'string' || input instanceof URL ? String(input) : input?.url;
        let url;
        try { url = new URL(raw,document.baseURI); } catch { return originalFetch(input,init); }
        if (!url.href.startsWith(prefix)) return originalFetch(input,init);
        if (init?.method && init.method.toUpperCase() !== 'GET') return Promise.reject(Error('Only GET supported'));
        return new Promise((resolve,reject) => {
          const channel = new MessageChannel();
          const timer = setTimeout(()=>{channel.port1.close();reject(Error('WorkShop fetch timeout'));},15000);
          channel.port1.onmessage = e => {
            clearTimeout(timer);channel.port1.close();const msg=e.data;
            if(msg.error) return reject(Error(msg.error));
            resolve(new Response(msg.body,{status:msg.status,headers:{'Content-Type':msg.type || 'application/octet-stream'}}));
          };
          parent.postMessage({bridge:'TanzaniteWorkShopRuntime',type:'FETCH',url:url.href},'*',[channel.port2]);
        });
      };
    };
    return '<script>(' + setup.toString() + ')(' + JSON.stringify(prefix) + ',' + JSON.stringify(snapshot).replace(/</g,'\\u003c') + ');<\\/script>'.replace('<\\/script>','</script>');
  }
  window.TanzaniteRuntimeBridge = Object.freeze({attach,bootstrap,getStorage});
})();

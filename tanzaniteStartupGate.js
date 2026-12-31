/* Load OS scripts only after TanzaniteAuth.ready resolves. */
(() => {
  'use strict';
  const scripts = [
    './tanzaniteBootWatchdog.js',
    './securityManager.js',
    './networkManager.js',
    './serviceManager.js',
    './monitorBridge.js',
    './workshopRuntimeBridge.js',
    './workshopStaticAssets.js',
    './desktop.js',
    './workshopBridge.js',
    './workshopLauncher.js'
  ];
  function load(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Script load failed: ' + src));
      document.body.append(script);
    });
  }
  async function start() {
    try {
      if (!window.TanzaniteAuth?.ready) throw Error('Auth module unavailable');
      await window.TanzaniteAuth.ready;
      for (const src of scripts) await load(src);
      console.info('[Tanzanite] Authenticated startup finished');
    } catch (error) {
      console.error('[Tanzanite] Startup failure', error);
      if (window.TanzaniteBoot?.fail) window.TanzaniteBoot.fail('STARTUP_LOAD_FAILURE', error.message);
      else {
        const notice = document.createElement('p');
        notice.textContent = 'Tanzaniteの起動に失敗しました: ' + error.message;
        notice.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#820b17;color:white;padding:40px';
        document.body.append(notice);
      }
    }
  }
  start();
})();

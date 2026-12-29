/* Tanzanite Phase 9 WorkShop P2P relay v1.1 */
(() => {
  'use strict';
  // Top-level const bindings need not be properties of window.
  if (typeof TanzaniteNetwork === 'undefined' ||
      typeof TanzaniteNetwork.subscribe !== 'function') {
    console.warn('[WorkShop Phase9] Network Manager unavailable');
    return;
  }
  const APP_KEY = 'workshop:quakewide-monitor';
  TanzaniteNetwork.subscribe('p2p', data => {
    const win = typeof OS !== 'undefined' ? OS.windows.get(APP_KEY) : null;
    const frame = win?.querySelector('iframe[sandbox]');
    if (!frame?.contentWindow || !frame.isConnected) return;
    if (frame.getAttribute('sandbox') !== 'allow-scripts') return;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    try {
      frame.contentWindow.postMessage({source:'Tanzanite',type:'P2P_DATA',payload:data}, '*');
    } catch (error) {
      console.warn('[WorkShop Phase9] Relay failed', error);
    }
  });
  console.info('[WorkShop Phase9] Public P2P relay registered');
})();

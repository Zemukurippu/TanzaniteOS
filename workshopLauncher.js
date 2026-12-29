/* WorkShop launcher compatibility API. Desktop handles WorkShop messages. */
(() => {
  window.TanzaniteInstalledApps = Object.freeze({
    launch(id) {
      if (typeof window.TanzaniteWorkShopLaunch !== 'function')
        return Promise.reject(Error('desktop.jsのWorkShop起動機能がありません'));
      return window.TanzaniteWorkShopLaunch(id);
    },
    launchMonitor() { return this.launch('quakewide-monitor'); }
  });
})();

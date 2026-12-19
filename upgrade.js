// This new entry point also works while a 1.1.2 service worker controls the main URL.
(async () => {
  const status = document.querySelector('[role=status]');
  let error = await window.aptekiConnection.initial;
  if (error) sessionStorage.setItem('apteki:connection-message', error);
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', {
      scope: './',
      updateViaCache: 'none',
    });
    await reg.update();
    const worker = reg.installing || reg.waiting;
    if (worker) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error()), 30000);
        function check() {
          switch (worker.state) {
            case 'installed':
              worker.postMessage('apteki:activate');
              break;
            case 'activated':
              clearTimeout(timer);
              resolve();
              break;
            case 'redundant':
              clearTimeout(timer);
              reject(new Error());
              break;
          }
        }
        worker.addEventListener('statechange', check);
        check();
      });
    }
    await navigator.serviceWorker.ready;
    location.replace('./');
  } catch {
    status.textContent =
      'Закройте остальные окна «Аптеки» и откройте приложение снова. Сохранённый профиль останется на устройстве.';
    document.querySelector('a').hidden = false;
  }
})();

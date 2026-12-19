// Runs synchronously in the document head, before any UI reads the URL.
(() => {
  'use strict';
  let fragment = location.hash;
  if (fragment) {
    history.replaceState(null, '', location.pathname + location.search);
  }
  const root = new URL('./', location.href);
  const store = 'apteki:device:' + root.pathname;
  const invalid = () =>
    new Error('Вставьте полную личную ссылку из файла доступа.');
  function endpoint(text) {
    if (
      typeof text !== 'string' ||
      !/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){2}ts\.net:8443$/
        .test(text)
    ) throw invalid();
    return text;
  }
  function readInvite(hash) {
    const params = new URLSearchParams(hash.slice(1));
    if (
      [...params].length !== 2 || !params.has('server') || !params.has('key') ||
      !/^[\w-]{43}$/.test(params.get('key'))
    ) throw invalid();
    return { server: endpoint(params.get('server')), key: params.get('key') };
  }
  function current() {
    try {
      const value = JSON.parse(localStorage.getItem(store));
      if (
        value && endpoint(value.server) && /^[a-f0-9]{64}$/.test(value.device)
      ) return value;
    } catch {}
    return null;
  }
  async function trusted(server) {
    const bytes = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(endpoint(server)),
    );
    const printed = Array.from(
      new Uint8Array(bytes),
      (v) => v.toString(16).padStart(2, '0'),
    ).join('');
    if (printed !== '2749653f088676f4354b0256e0e838dfc16667e3ee7760d1b0020b29b757ed61') {
      throw new Error(
        'Ссылка ведёт к другому серверу. Используйте свой файл доступа.',
      );
    }
    return server;
  }
  async function send(server, op, key, payload) {
    const base = await trusted(server);
    const ctl = new AbortController(),
      timer = setTimeout(() => ctl.abort(), 30000);
    try {
      return await fetch(base + '/apteki/api/' + op, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: ctl.signal,
        headers: {
          Authorization: 'Bearer ' + key,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new Error(
        'Не удалось связаться с личным сервером. Проверьте интернет и повторите.',
      );
    } finally {
      clearTimeout(timer);
    }
  }
  async function pair(hash) {
    const { server, key } = readInvite(hash);
    const before = current();
    if (
      before && before.server !== server &&
      !confirm('Подключить другой личный сервер для поиска и проверки адресов?')
    ) throw invalid();
    const r = await send(server, 'pair', key, {});
    if (!r.ok) {
      throw new Error(
        r.status === 401
          ? 'Ссылка уже использована или отозвана. Выберите запасной QR или вставьте строку повторного подключения из файла доступа.'
          : 'Подключение не удалось. Повторите позже.',
      );
    }
    const data = await r.json();
    if (!/^[a-f0-9]{64}$/.test(data.device)) throw invalid();
    localStorage.setItem(
      store,
      JSON.stringify({ server, device: data.device }),
    );
  }
  const initial = fragment
    ? pair(fragment).then(() => '', (e) => e.message)
    : Promise.resolve('');
  fragment = '';
  window.aptekiConnection = {
    initial,
    connected: () => Boolean(current()),
    async paste(text) {
      let url;
      try {
        url = new URL(text.trim());
      } catch {
        throw invalid();
      }
      const manual = url.protocol === 'apteki:' && url.host === 'connect' &&
        !url.pathname;
      const web = url.origin === root.origin &&
        [root.pathname, root.pathname + 'connect.html'].includes(url.pathname);
      if ((!manual && !web) || url.search || url.username || url.password) {
        throw invalid();
      }
      await pair(url.hash);
    },
    async api(op, value) {
      const cred = current();
      if (!cred) {
        throw new Error(
          'Для поиска и проверки адреса подключите личный сервер.',
        );
      }
      if (!['search', 'stock', 'address', 'position'].includes(op)) {
        throw invalid();
      }
      const r = await send(cred.server, op, cred.device, { value });
      if (r.status === 401) {
        localStorage.removeItem(store);
        window.dispatchEvent(new Event('apteki-disconnected'));
        throw new Error('Доступ отозван. Подключитесь по новой личной ссылке.');
      }
      if (r.status === 429) {
        throw new Error('Слишком много запросов. Повторите через минуту.');
      }
      return r;
    },
    clear: () => localStorage.removeItem(store),
  };
})();

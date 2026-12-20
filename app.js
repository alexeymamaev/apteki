import { avatar, B, blueArt, esc, I, plumArt, R } from './art.js';
import { clearLocal, readLocal, storageKey, writeLocal } from './storage.js';
import { profile } from './profile.js';
import { links, meters } from './kazan.js';

const app = document.querySelector('#app');
const connection = window.aptekiConnection;
let returnFromConnect = 'welcome';
let s = profile(readLocal());
let page = s.places.length ? 'home' : 'welcome',
  note = '',
  busy = '',
  generation = 0;
let editor,
  confirmed = [],
  hits = [],
  details = [],
  target = null,
  batch = false,
  lookup = '',
  selectedId = '',
  comparison = [],
  planner;
let feed = Object.create(null);
const save = () => writeLocal(s);
const cur = () => s.places.find((p) => p.id === s.chosen) || s.places[0];
const display = (row) => row.pack?.label || row.raw;
const money = (n) =>
  Number(n).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ₽';
const km = (m) =>
  (m / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' км';
const button = (act, text, cls = 'outline') => B(act, text, cls);
const primary = (act, text) => button(act, text, 'primary');
const heading = (t) => '<h1>' + esc(t) + '</h1>';
const description = (t) => '<p class="sub">' + esc(t) + '</p>';
const body = (html) => '<div class="body">' + html + '</div>';
const low = (html) => '<div class="low">' + html + '</div>';
const top = (back = 'home') =>
  '<div class="top">' + B(back, I('back'), 'round', 'Назад') +
  '<small>Казань</small></div>';
const row = (name, sub, buttons = '') =>
  '<article class="record"><b>' + esc(name) + '</b><small>' + esc(sub) +
  '</small>' + buttons + '</article>';
const group = (list) => '<div class="listbox">' + list.join('') + '</div>';
const dock = () =>
  '<nav class="dock">' +
  [['home', 'house', 'Главная'], ['cart', 'list', 'Покупки'], [
    'favs',
    'heart',
    'Избранное',
  ], ['history', 'clock', 'История']].map(([act, icon, title]) =>
    B(act, I(icon), page === act ? 'selected' : '', title)
  ).join('') + '</nav>';
const labelField = (id, label, value, placeholder = '') =>
  '<div class="ctrl"><label for="' + id + '">' + label +
  '</label><div class="field"><input id="' + id + '" value="' +
  esc(value || '') + '" placeholder="' + esc(placeholder) +
  '" autocomplete="off"></div></div>';
const offline = () =>
  navigator.onLine
    ? '<small class="network-note">Для нового поиска нужна сеть.</small>'
    : '<p class="alert">Вы офлайн. Для поиска лекарств и проверки адреса нужна сеть.</p>';
const samePack = (a, b) => a && b && a.id === b.id && a.label === b.label;
function go(next) {
  generation++;
  busy = '';
  note = '';
  planner?.terminate();
  planner = null;
  page =
    s.places.length || ['edit', 'confirm', 'welcome', 'connect'].includes(next)
      ? next
      : 'welcome';
  render();
}
function invalidate() {
  s.trip = null;
  comparison = [];
}
function addItem(item, qty = 1) {
  const old = s.cart.find((x) =>
    samePack(x.pack, item.pack) || (!x.pack && !item.pack && x.raw === item.raw)
  );
  if (old) old.qty += qty;
  else s.cart.push({ raw: item.raw, pack: item.pack || null, qty });
  invalidate();
  save();
}
async function api(op, value) {
  const res = connection
    ? await connection.api(op, value)
    : await fetch('./api/' + op, {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    });
  const data = await res.json().catch(() => {
    throw new Error('Сервер вернул неполный ответ. Повторите поиск.');
  });
  if (!res.ok) throw new Error(data.error || 'Не удалось получить ответ.');
  return data;
}
async function run(message, action) {
  const id = ++generation;
  busy = message;
  note = '';
  render();
  try {
    await action(() => id === generation);
  } catch (e) {
    if (id === generation) {
      note = e instanceof TypeError
        ? 'Нет связи с локальным сервером. Откройте приложение на Mac и повторите.'
        : e.message;
    }
  } finally {
    if (id === generation) {
      busy = '';
      render();
    }
  }
}
function connectionButton() {
  return connection && !connection.connected()
    ? description('Для проверки дома и поиска лекарств нужна личная ссылка.') +
      button('openConnect', 'Подключить личный сервер')
    : '';
}
function connect() {
  return top(returnFromConnect) + heading('Личный доступ') + body(
    description(
      'Вставьте строку «Повторное подключение» из личного файла или новую личную ссылку. Адреса и покупки сохранятся.',
    ) +
      '<div class="field"><input id="invite" aria-label="Личная ссылка" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></div>',
  ) +
    low(primary('connectNow', 'Подключить'));
}
function welcome() {
  return '<div class="top">' + avatar + '<small>Казань</small></div>' +
    body(
      heading('Где искать аптеки?') +
        description(
          'Добавьте адрес, от которого удобно начать путь. Можно сохранить несколько мест и сравнить маршруты.',
        ) +
        B(
          'new',
          R('pin') + 'Добавить адрес' + blueArt,
          'tile sage welcome-add',
        ),
    ) + low(connectionButton() + primary('new', 'Добавить адрес'));
}
function home() {
  const p = cur();
  return '<div class="top">' +
    B(
      'addresses',
      avatar + '<span><span class="headline"><b>' + esc(p.name || p.addr) +
        '</b>' + I('down') + '</span><small>' + esc(p.addr) + '</small></span>',
      'homebar',
      'Мои адреса',
    ) + B('settings', I('profile'), 'round', 'Настройки') + '</div>' +
    body(
      '<h1 class="homeq">Что нужно<br>купить?</h1>' +
        B('search', I('search') + 'Название лекарства', 'lookup white') +
        '<div class="tiles">' +
        B('paste', R('list') + 'Вставить<br>список' + blueArt, 'tile sky') +
        B('favs', R('heart') + 'Избранное' + plumArt, 'tile lilac') + '</div>' +
        button('cart', 'Покупки · ' + s.cart.length) + ' ' +
        (s.trip ? button('route', 'Открыть сохранённый маршрут') : '') +
        connectionButton() + offline(),
    ) + dock();
}
function settings() {
  const ready = navigator.serviceWorker?.controller;
  return top() + heading('Настройки') + body(
    row(
      connection ? 'Аптеки · 1.3.3' : 'Аптеки · 1.3.3 local',
      ready ? 'Оболочка доступна офлайн' : 'Подготовка офлайн-копии',
    ) +
      (connection
        ? button(
          'openConnect',
          connection.connected()
            ? 'Обновить личный доступ'
            : 'Подключить личный сервер',
        )
        : '') +
      button('addresses', 'Мои адреса') + button('favs', 'Избранное') +
      description(
        'Адреса, список и история сохранены в этом профиле браузера.',
      ) +
      button('clearProfile', 'Удалить данные приложения', 'inline danger'),
  );
}
function addresses() {
  return top() + heading('Мои адреса') +
    body(
      group(s.places.map((p, i) => {
        const selected = p.id === s.chosen;
        return row(
          p.name || p.addr,
          p.name ? p.addr : 'Казань',
          button('pick:' + i, selected ? 'Выбран' : 'Выбрать', selected ? 'ex sage' : 'ex') +
            button('edit:' + i, 'Изменить', 'ex quiet'),
        );
      })),
    ) + low(primary('new', 'Добавить адрес'));
}
function edit() {
  return top(s.places.length ? 'addresses' : 'welcome') +
    heading(editor.id == null ? 'Добавить адрес' : 'Изменить адрес') +
    body(
      labelField(
        'street',
        'Улица и номер дома в Казани',
        editor.addr,
        'Улица и дом',
      ) +
        labelField('nick', 'Название места · по желанию', editor.name) +
        description(
          connection
            ? 'Личный Mac передаст адрес системному сервису Apple. Кнопка текущего места отдельно передаёт координаты. Список покупок остаётся на устройстве.'
            : 'При проверке системный сервис Apple получит адрес. При определении текущего места он получит координаты. Список покупок остаётся в приложении.',
        ) +
        (connection && !connection.connected()
          ? ''
          : button('locate', I('near') + ' Определить текущее место')) +
        (editor.id != null
          ? button('delete', 'Удалить адрес', 'inline danger')
          : '') +
        offline(),
    ) +
    low(
      connection && !connection.connected()
        ? connectionButton()
        : primary('geocode', 'Проверить адрес'),
    );
}
function confirm() {
  return top('editBack') + heading('Это нужный дом?') +
    body(
      group(confirmed.map((p, i) =>
        row(
          p.addr,
          editor.name || 'Казань',
          primary('confirm:' + i, 'Сохранить адрес'),
        )
      )) + button('editBack', 'Исправить адрес'),
    );
}
function directMatch(title, query) {
  const norm = (text) =>
    text.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е').replace(
      /\s+/g,
      ' ',
    );
  const t = norm(title), q = norm(query);
  if (t === q) return true;
  if (!t.startsWith(q + ' ')) return false;
  const suffix = t.slice(q.length).trim();
  return !/[+]/.test(suffix) && !suffix.includes('плюс') &&
    /^(?:таб|кап|раств|мазь|гель|крем|сусп|супп|порош|сироп|спрей|аэроз|гран|паст|лиоф|пена|шамп|бинт|пласт|\d)/
      .test(suffix);
}
function searchGroup(title, subset) {
  if (!subset.length) return '';
  return '<h3 class="subhead">' + title + '</h3>' +
    group(
      subset.map((p) =>
        row(
          p.title,
          p.detail,
          button('package:' + hits.indexOf(p), 'Выбрать упаковку', 'ex'),
        )
      ),
    );
}
function search() {
  return top(target == null ? 'home' : 'cart') + heading('Найти лекарство') +
    '<div class="field">' + I('search') +
    '<input id="query" aria-label="Название лекарства" value="' + esc(lookup) +
    '" placeholder="Название лекарства"></div>' +
    button('submit', 'Найти', 'outline sky') +
    body(
      searchGroup(
        'Совпадают с названием',
        hits.filter((p) => directMatch(p.title, lookup)),
      ) +
        searchGroup(
          'Другие результаты справочной',
          hits.filter((p) => !directMatch(p.title, lookup)),
        ) + offline(),
    ) +
    (batch ? low(button('skip', 'Пропустить эту строку')) : '');
}
function variants() {
  return top('backSearch') + heading('Точное описание') +
    body(
      description(
        'Выберите форму, дозировку, упаковку и производителя по описанию аптеки. В маршрут попадут только предложения с выбранным описанием.',
      ) +
        group(details.map((label, i) =>
          row(
            label,
            '',
            button('variant:' + i, 'В покупки', 'ex') + ' ' +
              button(
                'heart:' + i,
                s.favs.some((f) => samePack(f.pack, { id: selectedId, label }))
                  ? 'В избранном'
                  : 'В избранное',
                'ex lilac',
              ),
          )
        )) +
        (details.length
          ? ''
          : description('Аптеки не указали предложений по этой упаковке.')),
    ) + (batch ? low(button('skip', 'Пропустить эту строку')) : '');
}
function paste() {
  return top() + heading('Вставить список') +
    description(
      'По одному названию на строку. После названия можно указать количество знаком × и числом.',
    ) +
    body(
      '<textarea id="paste" aria-label="Список покупок">' + esc(s.pasteText) +
        '</textarea>',
    ) + low(primary('parse', 'Добавить в покупки'));
}
function cart() {
  return top() + heading('Список покупок') +
    body(
      group(s.cart.map((r, i) =>
        row(
          display(r),
          r.pack ? 'Упаковка выбрана' : 'Уточните упаковку на 003',
          '<div class="pickers">' + button('less:' + i, I('minus'), 'round') +
            '<b>' + r.qty + ' уп.</b>' +
            button('more:' + i, I('plus'), 'round') +
            button(
              'resolve:' + i,
              r.pack ? 'Изменить' : 'Найти упаковку',
              'ex',
            ) + button('drop:' + i, 'Удалить', 'ex quiet') + '</div>',
        )
      )) +
        (!s.cart.length
          ? description('Добавьте лекарство по названию или вставьте список.')
          : '') +
        button('search', 'Добавить лекарство') +
        button('paste', 'Вставить список') + offline(),
    ) +
    (s.cart.length
      ? low(
        (s.cart.some((r) => !r.pack)
          ? primary('batch', 'Подобрать упаковки')
          : '') +
          (s.cart.some((r) => r.pack)
            ? primary('options', 'Найти аптеки')
            : ''),
      )
      : '') +
    dock();
}
function favorites() {
  return top() + heading('Избранное') +
    body(
      s.favs.length
        ? group(s.favs.map((r, i) =>
          row(
            display(r),
            r.pack ? '' : 'Уточните упаковку после добавления',
            button('useFav:' + i, 'В покупки', 'ex') +
              button('unFav:' + i, 'Удалить', 'ex quiet'),
          )
        ))
        : description('Сохраняйте точные упаковки при поиске.'),
    ) + dock();
}
function options() {
  return top('cart') + heading('Где искать?') +
    body(
      row(
        cur().name || cur().addr,
        cur().addr,
        button('addresses', 'Мои адреса', 'ex'),
      ) +
        '<div class="ctrl"><label for="radius">Радиус от адреса, км</label><div class="field"><input id="radius" type="number" min="0.1" step="any" value="' +
        esc(s.rad) + '"></div></div>' +
        description(
          'Расстояния считаются на устройстве по прямой. На 003 отправляются только названия или номера выбранных упаковок.',
        ),
    ) +
    low(
      primary('calculate', 'Построить маршрут') +
        (s.places.length > 1 ? button('compare', 'Сравнить все адреса') : ''),
    );
}
function nearbyOffers(result) {
  const unique = [];
  for (const row of s.cart) {
    if (!row.pack || unique.some((p) => samePack(p, row.pack))) continue;
    unique.push(row.pack);
  }
  return unique.map((pack) => {
    const offers = (feed[pack.id]?.offers || []).filter((o) =>
      o.label === pack.label && o.coords && o.stock > 0
    )
      .map((o) => ({ ...o, distance: meters(result.place.coords, o.coords) }))
      .filter((o) => o.distance <= s.rad * 1000).sort((a, b) =>
        a.distance - b.distance
      );
    return '<details class="where"><summary>Где есть · ' + esc(pack.label) +
      '</summary>' +
      (offers.length
        ? offers.map((o) =>
          row(
            o.name + ' · ' + km(o.distance),
            o.address,
            '<small>' +
              esc(
                money(o.price) + ' · ' + o.stock + ' уп. · ' + o.date +
                  (o.terms ? ' · ' + o.terms : ''),
              ) + '</small>',
          )
        ).join('')
        : description(
          'В этом радиусе нет адресов с подтверждённым остатком.',
        )) +
      '</details>';
  }).join('');
}
function resultCard(r, i) {
  return '<div class="routecard sage"><h3>' +
    esc(r.place.name || r.place.addr) + '</h3><b>' + r.bought + ' уп. · ' +
    r.stops.length + ' апт. · ' + km(r.distance) + '</b><small>' +
    money(r.total) + ' · по прямой</small>' +
    (r.exact
      ? ''
      : description('В пределах времени найден приближённый маршрут.')) +
    nearbyOffers(r) +
    r.missing.map((x) =>
      row(x.name, 'Не хватает ' + x.qty + ' уп. · ' + x.reason)
    ).join('') +
    (r.stops.length
      ? button(
        'result:' + i,
        r.missing.length ? 'Выбрать частичный маршрут' : 'Открыть маршрут',
        'ex',
      )
      : '') +
    '</div>';
}
function results() {
  return top('options') +
    heading(comparison.length > 1 ? 'Сравнение адресов' : 'Вариант маршрута') +
    body(comparison.map(resultCard).join('')) +
    low(button('options', 'Изменить радиус поиска', 'outline sky'));
}
function purchaseButton(stopIndex, itemIndex, done) {
  const checked = done.includes(stopIndex + '-' + itemIndex);
  return '<button class="ex" data-act="check:' + stopIndex + ':' + itemIndex +
    '" aria-pressed="' + checked + '">' +
    (checked ? '✓ Куплено' : 'Отметить покупку') + '</button>';
}
// Project the saved coordinates locally; each segment represents a straight line.
function routeDiagram(result) {
  const points = [result.place.coords, ...result.stops.map((stop) => stop.coords)];
  const cos = Math.cos(points[0][0] * Math.PI / 180);
  const xs = points.map((p) => (p[1] - points[0][1]) * cos);
  const ys = points.map((p) => points[0][0] - p[0]);
  const width = 320, height = Math.max(140, 32 * Math.ceil(points.length / 8));
  const left = Math.min(...xs), top = Math.min(...ys);
  const dx = Math.max(...xs) - left, dy = Math.max(...ys) - top;
  const scale = Math.min((width - 44) / (dx || 1e-10), (height - 38) / (dy || 1e-10));
  const path = points.map((_, i) => [
    Math.round(width / 2 + (xs[i] - left - dx / 2) * scale),
    Math.round(height / 2 + (ys[i] - top - dy / 2) * scale),
  ]);
  const labels = [];
  const markers = path.map(([x, y], i) => {
    // Keep nearby labels legible while their leader lines retain the precise locations.
    let bx = x, by = y;
    const free = (a, b) => labels.every(([u, v]) => Math.hypot(a - u, b - v) >= 26);
    if (!free(x, y)) {
      let nearest = Infinity;
      for (let b = 14; b <= height - 14; b += 14) {
        for (let a = 14; a <= width - 14; a += 14) {
          const d = Math.hypot(a - x, b - y);
          if (d < nearest && free(a, b)) { bx = a; by = b; nearest = d; }
        }
      }
    }
    labels.push([bx, by]);
    return `<g class="${i ? 'diagram-stop' : 'diagram-start'}"><line x1="${x}" y1="${y}" x2="${bx}" y2="${by}"/><circle cx="${bx}" cy="${by}" r="12"/><text x="${bx}" y="${by + 4}">${i || 'С'}</text></g>`;
  });
  return `<figure class="trip-diagram"><figcaption>Схема маршрута</figcaption><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Старт и остановки по порядку"><polyline points="${path.map((p) => p.join(',')).join(' ')}"/>${markers.join('')}</svg></figure>`;
}
function route() {
  if (!s.trip) return cart();
  const r = s.trip.result, urls = links(r, s.walk);
  const mode = (walk, label) => '<button data-act="travel:' + Number(walk) +
    '" aria-pressed="' + (s.walk === walk) + '">' + label + '</button>';
  const requested = r.bought + r.missing.reduce((n, item) => n + item.qty, 0);
  const stops = r.stops.map((p, i) => {
    const previous = i === 0 ? r.place : r.stops[i - 1];
    const packages = p.items.reduce((n, item) => n + item.qty, 0);
    const cents = p.items.reduce((n, item) => n + Math.round(item.price * 100) * item.qty, 0);
    return button('visit:' + i, '<span class="seq">' + (i + 1) +
      '</span><span class="wide"><b>' + esc(p.address) + '</b><small>' +
      esc(p.name) + ' · ' + packages + ' уп.</small><small>' +
      km(meters(previous.coords, p.coords)) + ' по прямой</small></span><b class="money">' +
      money(cents / 100) + '</b>' + I('next'), 'leg');
  });
  const back = comparison.length ? 'results' : 'home';
  return '<div class="top">' + B(back, I('back'), 'round', 'Назад') +
    '<div class="trip-mode" role="group" aria-label="Способ передвижения">' +
    mode(false, 'На машине') + mode(true, 'Пешком') + '</div></div>' +
    body(heading('Маршрут') + '<div class="trip-summary"><b>' + r.stops.length +
      ' апт. · ' + km(r.distance) + ' по прямой</b><small>' + r.bought + ' из ' + requested + ' уп.</small></div>' +
      routeDiagram(r) + '<div class="legs"><div class="leg trip-origin"><span class="seq">С</span>' +
      '<span class="wide"><small>Старт</small><b>' + esc(r.place.addr) + '</b></span></div>' +
      stops.join('') + '</div>' + r.missing.map((x) =>
        row(x.name, 'Осталось найти ' + x.qty + ' уп. · ' + x.reason)
      ).join('') + '<small class="trip-note">Яндексу передаются только координаты при открытии маршрута.</small>') +
    low('<div class="totals"><span>Итого</span><b>' + money(r.total) + '</b></div>' +
      '<a class="primary" rel="noreferrer" data-act="navigate" href="' + esc(s.walk ? urls.maps : urls.navi) +
      '">' + I('near') + (s.walk ? 'Открыть в Яндекс Картах' : 'Открыть в Яндекс Навигаторе') + '</a>' +
      '<div class="trip-fallback" hidden></div>' + button('visit', I('list') + 'Список покупок', 'outline sky'));
}
let routeScroll = 0;
function checklist() {
  if (!s.trip) return cart();
  return top('backRoute') + heading('Список покупок') +
    body(s.trip.result.stops.map((p, i) =>
      '<section class="record" id="trip-stop-' + i + '"><h3 tabindex="-1">' +
      (i + 1) + '. ' + esc(p.name) + '</h3><b>' + esc(p.address) + '</b>' +
      p.items.map((v, j) => row(v.pack.label,
        v.qty + ' уп. × ' + money(v.price) + ' · остаток ' + v.stock +
        ' · ' + v.date + (v.terms ? ' · ' + v.terms : ''), purchaseButton(i, j, s.trip.done))
      ).join('') + '</section>'
    ).join('')) + (s.trip.done.length ? low(primary('finish', 'Завершить отмеченные покупки')) : '');
}
function history() {
  const oldChecks = s.previousChecks?.length
    ? '<h3>Отметки до обновления</h3>' +
      group(
        s.previousChecks.map((x) =>
          row(x.raw, x.qty + ' уп. · ' + money(x.cost))
        ),
      )
    : '';
  return top() + heading('История покупок') +
    body(
      oldChecks + (
        s.receipts.length
          ? group(s.receipts.map((r, i) =>
            row(
              r.label,
              new Date(r.date).toLocaleDateString('ru-RU'),
              r.items.map((x) =>
                row(
                  display(x),
                  x.qty + ' уп. · ' + money(x.cost ?? x.qty * x.price),
                )
              ).join('') + button('repeat:' + i, 'Повторить список', 'ex'),
            )
          ))
          : description('Здесь появятся завершённые покупки.')
      ),
    ) + dock();
}
const pages = {
  connect,
  settings,
  welcome,
  home,
  addresses,
  edit,
  confirm,
  search,
  variants,
  paste,
  cart,
  favs: favorites,
  options,
  results,
  route,
  checklist,
  history,
};
function render() {
  app.innerHTML = '<section class="screen" data-page="' + page + '">' + pages[page]() + '</section>';
  if (note || busy) {
    const message = document.createElement('p');
    message.className = 'alert';
    message.setAttribute('role', 'status');
    message.textContent = busy || note;
    const parent = app.querySelector('.body') || app.querySelector('.screen');
    parent.prepend(message);
  }
  if (busy) {
    for (const b of app.querySelectorAll('button,input,textarea')) {
      b.disabled = true;
    }
  }
}
function beginSearch(i = null, auto = false) {
  target = i;
  batch = auto;
  lookup = i == null ? s.query : s.cart[i].raw;
  hits = [];
  go('search');
}
async function searchNow() {
  if (!lookup.trim()) {
    note = 'Введите название лекарства.';
    render();
    return;
  }
  await run('Ищем упаковки на 003…', async (live) => {
    const found = await api('search', lookup.trim());
    if (!live()) return;
    hits = found;
    if (!hits.length) {
      note = 'По вашему запросу упаковки не найдены. Уточните название.';
    }
  });
}
async function nextRow() {
  const next = batch ? s.cart.findIndex((r, j) => j > target && !r.pack) : -1;
  if (next < 0) {
    go('cart');
    return;
  }
  beginSearch(next, true);
  await searchNow();
}
async function calculate(all) {
  const radius = Number(document.querySelector('#radius').value);
  if (!(radius > 0 && Number.isFinite(radius))) {
    note = 'Введите радиус больше нуля.';
    render();
    return;
  }
  s.rad = radius;
  save();
  await run('Проверяем остатки и рассчитываем путь…', async (live) => {
    const latest = Object.create(null);
    for (
      const id of new Set(s.cart.filter((r) => r.pack).map((r) => r.pack.id))
    ) {
      latest[id] = await api('stock', id);
      if (!live()) return;
    }
    feed = latest;
    const places = all ? s.places : [cur()];
    const results = await new Promise((resolve, reject) => {
      planner = new Worker('./planner-worker.js', { type: 'module' });
      planner.onmessage = (e) => {
        planner.terminate();
        planner = null;
        resolve(e.data);
      };
      planner.onerror = () =>
        reject(new Error('Расчёт не завершился. Повторите построение.'));
      planner.postMessage({ places, radius, cart: s.cart, feed });
    });
    if (live()) {
      comparison = results;
      go('results');
    }
  });
}
app.addEventListener('input', (e) => {
  switch (e.target.id) {
    case 'street':
      editor.addr = e.target.value;
      break;
    case 'nick':
      editor.name = e.target.value;
      break;
    case 'query':
      lookup = e.target.value;
      s.query = lookup;
      hits = [];
      app.querySelectorAll('.subhead,.listbox').forEach((n) => n.remove());
      save();
      break;
    case 'paste':
      s.pasteText = e.target.value;
      save();
      break;
  }
});
app.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && ['query', 'street', 'nick'].includes(e.target.id)) {
    e.preventDefault();
    app.querySelector(
      '[data-act="' + (e.target.id === 'query' ? 'submit' : 'geocode') + '"]',
    )?.click();
  }
});
app.addEventListener('click', async (e) => {
  const token = e.target.closest('[data-act]')?.dataset.act;
  if (!token || busy) return;
  const [action, index, second] = token.split(':'), i = Number(index);
  if (
    connection && !connection.connected() &&
    ['submit', 'resolve', 'batch', 'calculate', 'compare', 'locate', 'geocode']
      .includes(action)
  ) {
    returnFromConnect = page;
    go('connect');
    return;
  }
  switch (action) {
    case 'openConnect':
      returnFromConnect = page;
      go('connect');
      break;
    case 'connectNow': {
      const input = document.querySelector('#invite'), value = input.value;
      input.value = '';
      await run('Подключаем личный сервер…', async (live) => {
        await connection.paste(value);
        if (live()) go(returnFromConnect);
      });
      break;
    }
    case 'new':
      editor = { addr: '', name: '' };
      go('edit');
      break;
    case 'edit':
      editor = { ...s.places[i] };
      go('edit');
      break;
    case 'editBack':
      go('edit');
      break;
    case 'delete':
      if (!window.confirm('Удалить этот адрес?')) return;
      s.places = s.places.filter((p) => p.id !== editor.id);
      if (s.chosen === editor.id) s.chosen = s.places[0]?.id;
      invalidate();
      save();
      go(s.places.length ? 'addresses' : 'welcome');
      break;
    case 'pick':
      s.chosen = s.places[i].id;
      invalidate();
      save();
      go('home');
      break;
    case 'geocode':
    case 'locate':
      await run('Проверяем точный дом…', async (live) => {
        let value = editor.addr;
        if (action === 'locate') {
          if (!navigator.geolocation) {
            throw new Error(
              'Определение места недоступно. Введите улицу и дом.',
            );
          }
          const pos = await new Promise((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(
              resolve,
              () =>
                reject(
                  new Error(
                    'Не удалось получить место. Проверьте разрешение или введите адрес.',
                  ),
                ),
              { timeout: 12000, maximumAge: 0 },
            )
          );
          value = [pos.coords.latitude, pos.coords.longitude];
        }
        const found = await api(
          action === 'locate' ? 'position' : 'address',
          value,
        );
        if (live()) {
          confirmed = found;
          go('confirm');
        }
      });
      break;
    case 'confirm': {
      const p = {
        ...editor,
        ...confirmed[i],
        name: editor.name.trim(),
        id: editor.id ?? Date.now(),
      };
      const slot = s.places.findIndex((v) => v.id === p.id);
      if (slot < 0) s.places.push(p);
      else s.places[slot] = p;
      s.chosen = p.id;
      invalidate();
      save();
      go('home');
      break;
    }
    case 'search':
      beginSearch();
      break;
    case 'backSearch':
      go('search');
      break;
    case 'submit':
      await searchNow();
      break;
    case 'package':
      await run('Читаем предложения по упаковке…', async (live) => {
        const pack = hits[i], data = await api('stock', pack.id);
        if (!live()) return;
        if (data.title && data.title !== pack.title) {
          throw new Error('Название упаковки изменилось. Повторите поиск.');
        }
        feed[pack.id] = data;
        selectedId = pack.id;
        details = [...new Set(data.offers.map((o) => o.label))];
        go('variants');
      });
      break;
    case 'heart':
    case 'variant': {
      const item = { raw: lookup, pack: { id: selectedId, label: details[i] } };
      if (action === 'heart') {
        const pos = s.favs.findIndex((f) => samePack(f.pack, item.pack));
        if (pos < 0) s.favs.push(item);
        else s.favs.splice(pos, 1);
        save();
        render();
        break;
      }
      const duplicate = s.cart.find((r, j) =>
        j !== target && samePack(r.pack, item.pack)
      );
      if (
        duplicate &&
        !window.confirm(
          'Эта упаковка уже в списке. Сложить количества при расчёте маршрута?',
        )
      ) return;
      if (target == null) addItem(item);
      else {
        s.cart[target] = { ...item, qty: s.cart[target].qty };
        invalidate();
        save();
      }
      await nextRow();
      break;
    }
    case 'parse': {
      const lines = s.pasteText.split(/\n|;/).map((t) => t.trim()).filter(
        Boolean,
      );
      if (!lines.length) {
        note = 'Введите хотя бы одно название.';
        render();
        break;
      }
      const parsed = lines.map((line) => {
        const tail = line.match(
          /(?:[xх×*]\s*(\d+)(?:\s*уп\.?)?|\s+(\d+)\s*уп\.?)$/i,
        );
        return {
          raw: (tail ? line.slice(0, tail.index) : line).trim(),
          qty: tail ? Number(tail[1] || tail[2]) : 1,
        };
      });
      if (
        parsed.some((r) => !r.raw || !Number.isSafeInteger(r.qty) || r.qty < 1)
      ) {
        note = 'Проверьте названия и число упаковок.';
        render();
        break;
      }
      for (const item of parsed) addItem(item, item.qty);
      s.pasteText = '';
      save();
      go('cart');
      break;
    }
    case 'resolve':
      beginSearch(i);
      await searchNow();
      break;
    case 'batch':
      beginSearch(s.cart.findIndex((r) => !r.pack), true);
      await searchNow();
      break;
    case 'skip':
      await nextRow();
      break;
    case 'more':
    case 'less':
    case 'drop':
      if (action === 'drop') s.cart.splice(i, 1);
      else {s.cart[i].qty = Math.max(
          1,
          s.cart[i].qty + (action === 'more' ? 1 : -1),
        );}
      invalidate();
      save();
      render();
      break;
    case 'useFav':
      addItem(s.favs[i]);
      go('cart');
      break;
    case 'unFav':
      s.favs.splice(i, 1);
      save();
      render();
      break;
    case 'calculate':
    case 'compare':
      await calculate(action === 'compare');
      break;
    case 'result':
      s.trip = { result: comparison[i], at: Date.now(), done: [] };
      s.chosen = comparison[i].place.id;
      save();
      go('route');
      break;
    case 'clearProfile':
      if (
        window.confirm(
          'Удалить адреса, покупки, избранное и историю аптек на этом устройстве?',
        ) && clearLocal()
      ) {
        connection?.clear();
        s = profile(null);
        feed = Object.create(null);
        invalidate();
        go('welcome');
      }
      break;
    case 'navigate':
      if (!s.walk) {
        const fallback = app.querySelector('.trip-fallback');
        fallback.innerHTML = '<a class="inline" rel="noreferrer" href="' +
          esc(links(s.trip.result, false).maps) + '">Если Навигатор не открылся — открыть Карты</a>';
        fallback.hidden = false;
      }
      break; // The link itself launches the selected application on this tap.
    case 'visit':
      routeScroll = app.querySelector('.body').scrollTop;
      go('checklist');
      if (index !== undefined) {
        const stop = document.getElementById('trip-stop-' + i);
        stop.scrollIntoView({ block: 'start' });
        stop.querySelector('h3').focus({ preventScroll: true });
      }
      break;
    case 'backRoute':
      go('route');
      app.querySelector('.body').scrollTop = routeScroll;
      break;
    case 'travel':
      s.walk = Boolean(i);
      save();
      render();
      break;
    case 'check': {
      const scroll = app.querySelector('.body').scrollTop;
      const key = i + '-' + second, d = s.trip.done;
      if (d.includes(key)) d.splice(d.indexOf(key), 1);
      else d.push(key);
      save();
      render();
      app.querySelector('.body').scrollTop = scroll;
      app.querySelector('[data-act="' + token + '"]').focus({ preventScroll: true });
      break;
    }
    case 'finish': {
      const t = s.trip,
        items = t.done.map((k) => {
          const [a, b] = k.split('-');
          return t.result.stops[a].items[b];
        });
      for (const item of items) {
        let left = item.qty;
        for (const r of s.cart.filter((r) => samePack(r.pack, item.pack))) {
          const n = Math.min(left, r.qty);
          r.qty -= n;
          left -= n;
        }
      }
      s.cart = s.cart.filter((r) => r.qty > 0);
      s.receipts.unshift({
        label: t.result.place.name || t.result.place.addr,
        date: new Date().toISOString(),
        items,
      });
      invalidate();
      save();
      go('history');
      break;
    }
    case 'repeat':
      for (const item of s.receipts[i].items) {
        addItem({ raw: display(item), pack: item.pack }, item.qty);
      }
      go('cart');
      break;
    default:
      if (pages[action]) go(action);
  }
});
window.addEventListener('storage', (e) => {
  if (e.key === storageKey || e.key === null) {
    s = profile(readLocal());
    go(s.places.length ? 'home' : 'welcome');
  }
});
function sizeWindow() {
  document.body.style.height = (window.visualViewport?.height || innerHeight) +
    'px';
}
window.visualViewport?.addEventListener('resize', sizeWindow);
sizeWindow();
window.addEventListener('offline', () => {
  if (!busy) render();
});
window.addEventListener('online', () => {
  if (!busy) render();
});
save();
render();
if (connection) {
  connection.initial.then((message) => {
    const previous = sessionStorage.getItem('apteki:connection-message');
    sessionStorage.removeItem('apteki:connection-message');
    if (message || previous) note = message || previous;
    render();
  });
  window.addEventListener('apteki-disconnected', () => {
    if (!busy) render();
  });
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', {
    scope: './',
    updateViaCache: 'none',
  }).catch(() => {
    note = 'Не удалось сохранить приложение для офлайн-запуска.';
    render();
  });
}

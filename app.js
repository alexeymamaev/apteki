import { I, B, R, esc, avatar, map, blueArt, plumArt } from './art.js';
import { observed, goods, here, defs, roundMoney, available, offersFor, measures, navigation } from './kazan.js';
import { clearLocal, readLocal, writeLocal, storageKey } from './storage.js';
let offlineStatus = navigator.serviceWorker?.controller ? 'Офлайн-копия готова' : 'Подготовка офлайн-копии…';
function setOfflineStatus(message) {
  offlineStatus = message;
  const label = document.querySelector('#offline-status');
  if (label) label.textContent = message;
}
const $ = (selector) => document.querySelector(selector);
const app = $('#app');
const get = (id) => places.find((p) => p.id === id) || here;
const locationName = (id) => get(id).name;
const roundIcon = (p) =>
  R(
    p.ico,
    p.ico === 'job'
      ? 'lilac'
      : p.ico === 'house'
        ? 'sky'
        : p.id
          ? 'sage'
          : 'sky',
  );
function rows(active, mode) {
  return [...places, here]
    .map((p) => {
      let on = active.includes(p.id),
        multi = mode === 'multi',
        more = p.id && mode !== 'start';
      return (
        '<div class="place ' +
        (on ? 'picked ' : '') +
        (more ? '' : 'only') +
        '">' +
        B(
          'pick:' + p.id,
          roundIcon(p) +
            '<span class="wide"><b class="ell">' +
            esc(mode === 'start' ? locationName(p.id) : p.name) +
            '</b><small>' +
            esc(p.addr) +
            '</small></span>' +
            (on
              ? '<span class="check ' +
                (multi ? 'multi' : '') +
                '">' +
                I('tick') +
                '</span>'
              : multi
                ? '<span class="checkempty multi"></span>'
                : ''),
          'mainbtn',
        ) +
        (more
          ? B(
              'edit:' + p.id,
              I('dots'),
              'more',
              'Изменить адрес ' + esc(p.name),
            )
          : '') +
        '</div>'
      );
    })
    .join('');
}
function sheet(title, body, close = 'close') {
  return (
    '<div class="sheetbg"><section class="sheet" role="dialog" aria-modal="true" aria-label="' +
    title +
    '"><div class="grip"></div><div class="between"><h2 tabindex="-1">' +
    title +
    '</h2>' +
    B(close, I('close'), 'round', 'Закрыть') +
    '</div>' +
    body +
    '</section></div>'
  );
}
const chips = () =>
  '<div class="meters"><span>Радиус поиска</span><div class="chips">' +
  [1, 2, 5]
    .map((x) => B('km:' + x, x + ' км', rad === x ? 'chosen' : ''))
    .join('') +
  '</div></div>';
const head = (title, action = 'addresses') =>
  '<div class="top">' +
  B(action, I('back'), 'round', 'Назад') +
  '<small>Казань</small></div><h1>' +
  title +
  '</h1>';
function editor() {
  const p = editID ? get(editID) : { name: '', addr: '' };
  return (
    '<div class="screen">' +
    head(editID ? 'Изменить адрес' : 'Новый адрес', 'return') +
    '<div class="body"><div class="formmap">' +
    map() +
    '<span class="floating">Координаты вводятся ниже</span></div><div class="ctrl"><label for="street">Улица и дом</label><div class="field">' +
    I('pin') +
    '<input id="street" type="text" autocomplete="off" spellcheck="false" value="' +
    esc(p.addr) +
    '" placeholder="Улица и номер дома"></div></div><div class="ctrl"><label for="nick">Как назвать это место?</label><div class="field"><input id="nick" type="text" autocomplete="off" spellcheck="false" value="' +
    esc(p.name) +
    '" placeholder="Например, дача"></div><div class="chips controls">' +
    ['Дом', 'Работа', 'Родители']
      .map((n) => B('name:' + n, n, n === p.name ? 'chosen' : ''))
      .join('') +
    '</div></div><div class="ctrl"><label for="coords">Координаты (широта, долгота)</label><div class="field"><input id="coords" placeholder="55.7684, 49.2172" value="' + esc(p.coords?.join(', ') || '') + '"></div></div>' +
    B('locate','Определить моё местоположение','outline') +
    '<small id="error" role="status">Можно ввести координаты вручную.</small></div><div class="low">' +
    B('save', editID ? 'Сохранить изменения' : 'Сохранить адрес', 'primary') +
    (editID ? B('remove', 'Удалить адрес', 'inline danger') : '') +
    '</div></div>'
  );
}

let places,
  chosen,
  rad,
  walk,
  serial,
  group,
  marked,
  editID,
  areas,
  view,
  overlay,
  stack,
  editBack,
  query,
  pasteText,
  cart,
  favs,
  receipts,
  active,
  draftQty,
  selected,
  route,
  start,
  visit,
  done,
  summary,
  replaceAt,
  historyId,
  lastPosition;
function reset() {
  places = defs.map((p) => ({ ...p }));
  chosen = 0;
  areas = [0];
  rad = 2;
  walk = true;
  serial = 3;
  group = false;
  marked = [0];
  editID = null;
  view = 'home';
  overlay = '';
  stack = [];
  query = '';
  pasteText = '';
  cart = [];
  favs = [];
  receipts = [];
  done = new Set();
  route = null;
  start = 0;
  visit = 0;
  summary = null;
  replaceAt = null;
  editBack = 'home';
  lastPosition = 0;
}
const money = (n) => n.toLocaleString('ru-RU') + ' ₽';
const plural = (n, forms) =>
  n +
  ' ' +
  forms[
    n % 100 >= 11 && n % 100 <= 14
      ? 2
      : n % 10 === 1
        ? 0
        : n % 10 >= 2 && n % 10 <= 4
          ? 1
          : 2
  ];
const count = (n) => plural(n, ['товар', 'товара', 'товаров']),
  pkg = (n) => plural(n, ['упаковка', 'упаковки', 'упаковок']),
  pharms = (n) => plural(n, ['аптека', 'аптеки', 'аптек']);
const names = () =>
  areas.length > 1
    ? plural(areas.length, ['адрес', 'адреса', 'адресов'])
    : get(chosen).name;
const areaShort = () => `${esc(names())} · до ${rad} км`;
const totalQty = () => cart.reduce((s, e) => s + e.qty, 0);
const needed = () => cart.filter((e) => e.id === null && e.options?.length);
const ready = () => {
  const best = allChoices()[0];
  if (!best) return [];
  const ids = new Set(best.stops.flatMap(s=>s.items.map(item=>item.id)));
  return cart.filter(row=>ids.has(row.id));
};
const missing = () => {
  const found=new Set(ready().map(row=>row.id));
  return cart.filter(row=>!found.has(row.id) && !(row.id===null && row.options?.length));
};
const thing = (e) =>
  goods[e.id] || {
    name: e.raw,
    kind: e.options?.length ? 'Выбрать упаковку' : 'Нет в подборке',
    icon: 'box',
  };
const normalize = (t) =>
  t
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^а-яa-z0-9]+/gi, ' ')
    .trim();
const matches = (q) => {
  const tokens = normalize(q).split(/\s+/);
  return goods.filter((g) =>
    tokens.every((t) => normalize(g.name + ' ' + g.kind).includes(t)),
  );
};
function insert(id, qty = 1, raw = '', options = []) {
  const same = cart.find((e) =>
    id === null ? e.id === null && e.raw === raw : e.id === id,
  );
  if (same) same.qty += qty;
  else cart.push({ id, qty, raw, options });
}
function parseList(v) {
  const lines = v
    .split(/\n|;/)
    .map((s) => s.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
  for (let raw of lines) {
    const tail =
      raw.match(/(?:[xх×*]\s*|\s+)(\d+)\s*(?:упаков(?:ки|ок|ка)|уп\.?)$/i) ||
      raw.match(/[xх×*]\s*(\d+)\s*$/i);
    const qty =
      tail && Number.isSafeInteger(Number(tail[1]))
        ? Math.max(1, Number(tail[1]))
        : 1;
    if (tail) raw = raw.slice(0, tail.index).trim();
    if (!raw) continue;
    const found = normalize(raw) ? matches(raw) : [];
    const choice = found.find(
      (f) =>
        normalize(f.name) === normalize(raw) &&
        found.filter((x) => x.name === f.name).length === 1,
    );
    const model =
      choice ||
      (found.length === 1 && normalize(raw).includes(normalize(found[0].name))
        ? found[0]
        : null);
    insert(
      model?.id ?? null,
      qty,
      raw,
      found.map((f) => f.id),
    );
  }
}
function clearTrip() {
  route = null;
  visit = 0;
  done.clear();
  stack = stack.filter(
    (x) => !['route', 'shop', 'summary', 'offers', 'partial'].includes(x.page),
  );
}
function go(page, top = false) {
  if (top) stack = [];
  else if (page !== view)
    stack.push({
      page: view,
      scroll: app.querySelector('.body')?.scrollTop || 0,
    });
  view = page;
  overlay = '';
}
function pop() {
  const h = stack.pop();
  view = h?.page || 'home';
  overlay = '';
  lastPosition = h?.scroll || 0;
}
function flash(msg) {
  const note = document.createElement('div');
  note.className = 'toast';
  note.setAttribute('role', 'status');
  note.textContent = msg;
  app.querySelector('.toast')?.remove();
  app.append(note);
  setTimeout(() => note.remove(), 1750);
}
const total = (items) => roundMoney(items.reduce((s, x) => s + x.cost, 0));
const km = (n) =>
  n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + ' км' : n + ' м';

const allChoices = () => {
  const groups = areas.map((id) => offersFor(get(id), cart, rad));
  return [
    ...groups.map((options) => options[0]),
    ...groups.flatMap((options) => options.slice(1)),
  ].filter(Boolean).sort((a,b)=>b.coverage-a.coverage || a.stops.length-b.stops.length || a.distance-b.distance);
};
const title = (t, right = '', backLabel = '') =>
  `<div class="top">${B('back', backLabel ? R('back') + backLabel : I('back'), backLabel ? 'backlink' : 'round', 'Назад')}${right || '<small>Казань</small>'}</div><h1>${t}</h1>`;
const dock = (current) =>
  `<div class="dock" aria-label="Основные разделы" role="navigation">${[
    ['home', 'house', 'Главная'],
    ['cart', 'list', 'Покупки'],
    ['trip', 'map', 'Маршрут'],
    ['history', 'clock', 'История'],
  ]
    .map(([page, icon, title]) =>
      B(
        page,
        I(icon) +
          (page === 'cart' && cart.length
            ? `<span class="badge">${cart.length}</span>`
            : ''),
        current === page ? 'selected' : '',
        title,
      ),
    )
    .join('')}</div>`;
const addressLink = () =>
  B(
    'addresses',
    I('pin') + `<span class="ell">${areaShort()}</span>` + I('down'),
    'area',
    'Мои адреса',
  );
const empty = (icon, t, txt, bt = '') =>
  `<div class="empty"><span class="glyph ${icon === 'heart' ? 'lilac' : 'sky'}">${I(icon)}</span><h3>${t}</h3><p>${txt}</p>${bt}</div>`;
const glyph = (g) =>
  `<span class="glyph ${['sky', 'lilac', 'sage'][g.id % 3] || 'lilac'}">${I(g.icon)}</span>`;
const fav = (id) =>
  B(
    'heart:' + id,
    I('heart'),
    'round ' + (favs.includes(id) ? 'accentheart' : ''),
    favs.includes(id) ? 'Убрать из избранного' : 'В избранное',
  );
const stepper = (n) =>
  `<div class="stepper">${B('less', I('minus'), '', 'Уменьшить количество').replace('<button ', n === 1 ? '<button disabled ' : '<button ')}<b>${n}</b>${B('more', I('plus'), '', 'Увеличить количество')}</div>`;
function external(url,label,style='inline') {
  return `<a class="${style}" href="${esc(url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${esc(label)}</a>`;
}
function search003(name) {
  name=name.split(/[;\r\n]/,1)[0].trim();
  if (!name) return '';
  return external('https://003rt.ru/Drugs?search='+encodeURIComponent(name),'Проверить на 003');
}
function fact(item) {
  const g=goods[item.id];
  return `<p class="fact">${esc(g.name)} · ${esc(g.kind)}<br>${pkg(item.qty)} × ${money(item.price)} = ${money(item.cost)}<br>В наличии по срезу: ${pkg(item.stock)} · ${observed}<br>${external(g.source,'Проверить в «Саулык»')}</p>`;
}
let samplePatches = 1;
function sample() {
  const rows = [{ id: 0, qty: 1 }, { id: 1, qty: samplePatches }];
  const route = offersFor(here, rows, 2)[0];
  const walkLinks = navigation(route, here, true);
  const carLinks = navigation(route, here, false);
  const controls = [1, 2].map(qty =>
    B('sampleQty:' + qty, qty === 1 ? '1 пластырь' : '2 пластыря', qty === samplePatches ? 'chosen' : '')
      .replace('<button ', '<button aria-pressed="' + (qty === samplePatches) + '" ')
  ).join('');
  const stops = route.stops.map((stop, i) => `
    <section class="sample-stop">
      <span class="seq">${i + 1}</span>
      <div><b>${stop.address}</b><small>${stop.items.map(item =>
        esc(goods[item.id].name) + ' × ' + item.qty
      ).join(' · ')}</small><details><summary>Цены и источники</summary>
      ${stop.items.map(fact).join('')}</details></div>
      <b>${money(total(stop.items))}</b>
    </section>`).join('');
  return sheet('Пример по Казани', `
    <div class="sample-panel body">
      <p>Бинт Peha-haft и перцовый пластырь</p>
      <div class="chips sample-picker" role="group" aria-label="Количество пластырей">${controls}</div>
      <div class="sample-result" aria-live="polite"><b>${pharms(route.stops.length)}</b><strong>${money(route.sum)}</strong></div>
      <p class="sample-start">От ТЦ «Южный» · ${km(route.distance)} по прямой</p>
      <div class="sample-stops">${stops}</div>
      <div class="sample-nav">${external(walkLinks.native,'Пешком в Картах','outline')}${external(carLinks.native,'На машине в Навигаторе','outline')}</div>
      <div class="sample-web">В браузере: ${external(walkLinks.web,'Пешком')} · ${external(carLinks.web,'На машине')}</div>
      <p class="due">Срез «Саулык» · ${observed}. Цены сайта для заказа. Остатки и цены на кассе могут измениться.</p>
    </div>${B('close','На главную','primary')}`);
}
function home() {
  const p = get(chosen);
  const left = B(
    'addresses',
    avatar +
      `<span><span class="headline"><b class="ell">${esc(names())}</b>${I('down')}</span><small>${areas.length === 1 ? esc(p.addr) : areas.map((id) => esc(get(id).name)).join(' · ')}</small></span>`,
    'homebar',
    'Мои адреса',
  );
  const mapButton = B(
    cart.length ? 'cart' : 'addresses',
    `<span class="between">${R(cart.length ? 'list' : 'pin')}<span class="wide"><b class="ell">${cart.length ? 'Нужно купить' : 'Где искать?'}</b><small class="ell">${cart.length ? count(cart.length) + ' · ' : ''}${areaShort()}</small></span>${I('next')}</span>` +
      map(cart.length ? 'route' : 'single'),
    'newplace sage',
  );
  return `<div class="top">${left}${B('settings', I('profile'), 'round', 'Настройки')}</div><div class="body"><h1 class="homeq">Что нужно<br>купить?</h1>${B('search', I('search') + 'Название лекарства', 'lookup white')}<div class="tiles">${B('paste', R('list') + 'Вставить<br>список' + blueArt, 'tile sky')}${B('favs', R('heart') + 'Избранное' + plumArt, 'tile lilac')}</div>${B('sample','Попробовать пример · 2 товара','outline')}${mapButton}<p class="sample-info">Казань · срез «Саулык» · 19.12.2026</p></div>${dock('home')}`;
}
function product(g, inFavorites = false) {
  let n = cart.find((c) => c.id === g.id)?.qty;
  return `<div class="med">${B('detail:' + g.id, glyph(g) + `<span><b>${g.name}</b><small>${g.kind}</small></span>`, 'medinfo')}${inFavorites ? fav(g.id) : ''}${B('quickAdd:' + g.id, n ? String(n) : I('plus'), n ? 'round added' : 'round picker', 'Добавить ' + g.name + ' ' + g.kind)}</div>`;
}
function searchContents() {
  const found = query.trim() ? matches(query) : goods;
  const rows = found.map((g) => product(g)).join('');
  const label = !query.trim()
    ? 'В подборке Казани'
    : found.length && found.every((g) => g.name === found[0].name)
      ? 'Выбери упаковку'
      : 'Результаты поиска';
  return found.length
    ? `<h3 class="subhead">${label}</h3><div class="listbox">${rows}</div>`
    : empty(
        'search',
        'Нет в подборке',
        'Попробуй другое название или оставь эту строку в покупках.',
        search003(query.trim()) + B('raw', 'Оставить в покупках', 'ex'),
      );
}
function search() {
  return (
    title(
      'Что ищем?',
      cart.length ? B('cart', I('list') + cart.length, 'ex', 'Покупки') : '',
      'Назад',
    ) +
    `<div class="field">${I('search')}<input id="query" placeholder="Название лекарства" value="${esc(query)}" type="text" autocomplete="off" spellcheck="false" aria-label="Название лекарства">${B('wipe', I('close'), 'round', 'Очистить')}</div><div class="body" id="found">${searchContents()}</div><div class="low">${cart.length ? B('cart', 'К покупкам · ' + cart.length + I('arrow'), 'primary') : B('paste', I('list') + 'Вставить список', 'outline')}</div>`
  );
}
function paste() {
  return (
    title('Вставить список') +
    `<p class="sub">Вставь текст из заметок или сообщения. Каждое название с новой строки.</p><textarea aria-label="Список товаров" placeholder="Бинт стерильный × 2&#10;Декспантенол&#10;Термометр" id="paste" spellcheck="false">${esc(pasteText)}</textarea><div class="sh">${B('emptyText', 'Очистить', 'muted')}</div><div class="low">${B('parse', 'Проверить список' + I('arrow'), 'primary')}</div>`
  );
}
function favorites() {
  return (
    title('Избранное') +
    `<div class="body">${favs.length ? `<div class="listbox">${favs.map((i) => product(goods[i], true)).join('')}</div>` : empty('heart', 'Пока пусто', 'Нажми на название в поиске и выбери сердечко, чтобы запомнить упаковку.', B('search', 'К поиску', 'ex'))}</div><div class="low">${favs.length ? B('allFav', 'Добавить всё в покупки', 'primary') : ''}${cart.length ? B('cart', 'К покупкам · ' + cart.length, 'outline slim') : ''}</div>`
  );
}
function cartLine(e, j) {
  const g = thing(e),
    prompt = e.id === null,
    limited = e.id !== null && !areas.some(id=>available(e,get(id),rad));
  return `<div class="med compact${prompt ? ' unresolved' : ''}">${B('item:' + j, glyph(g) + `<span><b>${esc(g.name)}</b><small>${esc(g.kind)} · × ${e.qty}${limited ? '<br>Нет подтверждения на это количество' : ''}</small></span>`, 'medinfo')}${B('item:' + j, I(prompt ? 'next' : 'edit'), 'round', 'Изменить ' + esc(g.name))}</div>`;
}
function cartPage() {
  const unsure = needed().length;
  const parts = cart
    .map((e, i) => ({ e, i }))
    .sort((a, b) => Number(b.e.id === null) - Number(a.e.id === null));
  return (
    title(
      cart.length === 1 ? 'Что ещё нужно?' : 'Нужно купить',
      cart.length ? B('clear', I('dots'), 'round', 'Очистить покупки') : '',
    ) +
    (cart.length
      ? `<div class="two">${B('search', I('plus') + 'Добавить', 'outline slim')}${B('paste', I('list') + 'Вставить', 'outline slim')}</div>${addressLink()}<div class="body"><div class="listbox">${parts.map((x) => cartLine(x.e, x.i)).join('')}</div></div><div class="low"><div class="sizenote">${count(cart.length)} · ${pkg(totalQty())}</div>${B('find', (unsure ? 'Уточнить ' + plural(unsure, ['позицию', 'позиции', 'позиций']) : 'Найти аптеки') + I('arrow'), 'primary')}</div>`
      : `<div class="body">${empty('list', 'Пока ничего не добавлено', 'Найди один товар или вставь весь список из заметок.')}${B('search', 'Найти по названию', 'primary')}${B('paste', 'Вставить список', 'inline')}${B('favs', 'Из избранного', 'inline')}</div>`) +
    dock('cart')
  );
}
function editProduct() {
  const entry = active === null ? null : cart[active],
    g = goods[selected],
    list = entry?.options || [],
    need = entry && entry.id === null && !list.length;
  const variants = list.length
    ? list
    : goods.filter((x) => x.name === g?.name).map((x) => x.id);
  const options = variants
    .map((id) =>
      B(
        'choose:' + id,
        `<span class="wide"><b>${goods[id].name}</b><small>${goods[id].kind}</small></span><span class="${selected === id ? 'check' : 'checkempty'}">${selected === id ? I('tick') : ''}</span>`,
        'choice ' + (id === selected ? 'marked' : ''),
      ),
    )
    .join('');
  return sheet(
    need
      ? 'Проверить название'
      : variants.length > 1
        ? 'Какая упаковка?'
        : 'Товар',
    `<div class="body">${entry?.raw ? `<p class="due">В списке «${esc(entry.raw)}»</p>` : ''}${need ? '<p>Такого названия нет в подборке. Проверь написание или оставь в покупках.</p>' : options}
 ${g ? external(g.source,'Цена и наличие в «Саулык»') : ''}${search003(g ? g.name : entry?.raw || query)}<div class="pair">Количество ${stepper(draftQty)}</div>${g ? B('heart:' + g.id, I('heart') + (favs.includes(g.id) ? 'В избранном' : 'В избранное'), 'inline ' + (favs.includes(g.id) ? 'accentheart' : '')) : ''}</div>` +
      (need
        ? B('replace', 'Изменить название', 'primary') +
          B('keepRaw', 'Сохранить количество', 'outline')
        : B(
            'saveItem',
            entry ? 'Сохранить' : 'Добавить в покупки',
            'primary',
          ).replace('<button ', g ? '<button ' : '<button disabled ')) +
      (entry ? B('deleteItem', 'Убрать из покупок', 'inline danger') : ''),
  );
}

const travel = () =>
  `<div class="chips">${B('walk', 'Пешком', walk ? 'chosen' : '')}${B('car', 'На машине', !walk ? 'chosen' : '')}</div>`;
function addressModal() {
  const act = group
    ? B(
        'apply',
        marked.length > 1
          ? (cart.length ? 'Сравнить' : 'Выбрать') + ' (' + marked.length + ')'
          : 'Выбери хотя бы два места',
        'primary',
      ).replace(
        '<button ',
        marked.length > 1 ? '<button ' : '<button disabled ',
      ) + B('solo', 'К одному адресу', 'inline')
    : B('multi', I('compare') + 'Сравнить адреса', 'primary');
  return sheet(
    'Мои адреса',
    `<p class="due">${group ? 'Отметь места для сравнения одного списка.' : 'Где искать аптеки?'}</p><div class="body"><div class="places">${rows(group ? marked : [chosen], group ? 'multi' : 'single')}</div>${B('new', R('plus') + 'Добавить адрес', 'add')}</div>${chips()}${act}`,
  );
}
function partial() {
  const countReady = ready().length;
  return (
    title(`Есть ${countReady} из ${cart.length}`) +
    addressLink() +
    `<div class="body"><p class="sub">Эти позиции останутся в покупках. Можно изменить название или посмотреть другие аптеки.</p>
 <div class="listbox">${missing()
   .map((e) => cartLine(e, cart.indexOf(e)))
   .join('')}</div>
 ${rad < 5 && missing().some((e) => e.id !== null) ? B('expand', 'Расширить радиус до 5 км', 'outline') : ''}</div>
 <div class="low">${countReady ? B('useReady', 'Продолжить с найденным · ' + countReady + I('arrow'), 'primary') : ''}${B('cart', 'Проверить покупки', countReady ? 'outline' : 'primary')}</div>`
  );
}
function offers() {
  const list = allChoices();
  const options = list
    .map((o, j) => {
      const f = measures(o, get(o.id)),
        p = get(o.id);
      return `${areas.length > 1 && j === areas.length ? '<h3 class="subhead">Ещё варианты</h3>' : ''}<div class="routecard ${['sage', 'lilac', 'sky'][j % 3]}"><div class="person">${R(p.ico)}<div class="wide"><h3 class="ell">${esc(p.name)}</h3><small class="ell">${esc(p.addr)}</small></div><span class="tag">${o.variant === 'one' ? 'Минимум аптек' : 'Короче путь'}</span></div><div class="totals"><span>${pharms(o.stops.length)}</span><b>${money(o.sum)}</b></div>
 <small>${km(f.dist)} по прямой · ${o.coverage} из ${cart.length}</small>
 ${B('route:' + j, 'Показать маршрут' + I('arrow'), 'offer')}</div>`;
    })
    .join('');
  return (
    title(
      areas.length > 1
        ? 'Где удобнее?'
        : list[0]?.coverage === cart.length
          ? 'Где купить всё?'
          : 'Где купить?',
      travel(),
    ) +
    addressLink() +
    `<div class="body">${missing().length ? B('partial', I('alert') + 'Осталось найти · ' + missing().length + I('next'), 'alert') : ''}${options}<p class="muted">Срез цен и остатков «Саулык» · ${observed}. Сначала сравнивается покрытие списка, затем число аптек и длина пути по прямой. Цены на сайте могут отличаться от кассовых.</p></div><div class="low">${B('compare', 'Сравнить адреса' + I('compare'), 'outline slim')}</div>`
  );
}
function routePage() {
  const f = measures(route, get(start));
  const legs = route.stops
    .map((s, i) => {
      const bought = s.items.filter((e) => done.has(e.key)).length;
      return B(
        'visit:' + i,
        `<span class="seq">${i + 1}</span><span class="wide"><b>${s.address}</b><small>${km(f.legs[i].dist)} · ${bought ? 'Куплено ' + bought + ' из ' + s.items.length : count(s.items.length)}</small></span><span class="money">${money(total(s.items))}</span>${I('next')}`,
        'leg',
      );
    })
    .join('');
  return (
    title(`Маршрут · ${km(f.dist)}`, travel()) +
    `<div class="body">${B('origin', R('near', 'sky') + `<span class="wide"><small>Откуда начать?</small><b class="ell">${esc(locationName(start))} · ${esc(get(start).addr)}</b></span>${I('down')}`, 'originpick')}
 <p class="page-note">Схема остановок · расстояния по прямой</p><div class="maproute">${map(
   'line',
 )
   .replace('xMidYMid slice', 'none')
   .replace(
     '</div>',
     route.stops
       .map((s, k) =>
         B(
           'visit:' + k,
           String(k + 1),
           'pinlink pin' + (route.stops.length > 1 ? k + 1 : 2),
           'Покупки · ' + esc(s.address),
         ),
       )
       .join('') + '</div>',
   )}</div><div class="between"><h3>${pharms(route.stops.length)} · ${km(f.dist)}</h3><small>${route.coverage} из ${cart.length}</small></div><div class="legs">${legs}</div><div class="totals"><span>Итого</span><b>${money(route.sum)}</b></div>${B('visit:' + visit, I('list') + 'Список покупок', 'outline')}</div>
 <div class="low">${B('transfer', I('near') + (walk ? 'Открыть в Яндекс Картах' : 'Открыть в Яндекс Навигаторе'), 'primary')}</div>${dock('trip')}`
  );
}
function shopPage() {
  const s = route.stops[visit],
    n = s.items.filter((e) => done.has(e.key)).length;
  return (
    title(
      s.address,
      `<small>Саулык · аптека ${visit + 1} из ${route.stops.length}</small>`,
    ) +
    `<div class="summary"><div class="between">Куплено ${n} из ${s.items.length}<b>${money(total(s.items))}</b></div><div class="bar"><span style="width:${(100 * n) / s.items.length}%"></span></div></div><div class="body"><div class="listbox">${s.items.map((e,i) => checkItem(e,i)+fact(e)).join('')}</div>${B('checkall', n === s.items.length ? 'Снять отметки' : 'Отметить всё в этой аптеке', 'inline')}</div><div class="low">${B('nextstop', (visit + 1 < route.stops.length ? 'К следующей аптеке' : 'Сверить покупки') + I('arrow'), 'primary')}${B('current', 'К маршруту', 'inline')}</div>`
  );
}
function checkItem(e,i) {
  const g = goods[e.id],
    b = done.has(e.key);
  return B(
    'check:' + i,
    `<span class="${b ? 'check' : 'checkempty'} multi">${b ? I('tick') : ''}</span><span class="wide"><b>${g.name}</b><small>${g.kind} · × ${e.qty}</small></span><span class="money">${money(e.cost)}</span>`,
    'checkrow ' + (b ? 'bought' : ''),
  ).replace('<button ', `<button aria-pressed="${b}" `);
}
const gathered = () =>
  route.stops.flatMap((s) => s.items).filter((e) => done.has(e.key));
const remaining = () => cart.map(row=>({...row,qty:row.qty-gathered().filter(i=>i.id===row.id).reduce((sum,i)=>sum+i.qty,0)})).filter(row=>row.qty>0);
function recap() {
  const left = remaining(),
    n = gathered().reduce((sum,item)=>sum+item.qty,0);
  return (
    title(`Куплено ${n} из ${pkg(totalQty())}`) +
    `<div class="body"><div class="routecard sage"><small>За отмеченные покупки</small><div class="totals"><b>${money(total(gathered()))}</b>${I('tick')}</div></div>${left.length ? '<h3>Останется в покупках</h3><div class="listbox">' + left.map((e) => `<div class="record"><b>${esc(thing(e).name)} · × ${e.qty}</b></div>`).join('') + '</div>' : '<p>Всё из списка куплено.</p>'}</div><div class="low">${n ? B('finish', 'Завершить покупки', 'primary') : B('current', 'Вернуться к маршруту', 'primary')}${B('visit:' + visit, 'Проверить отметки', 'inline')}</div>`
  );
}
function historyPage() {
  return (
    title('История') +
    `<div class="body"><div class="listbox">${receipts.length ? receipts.map((rec, j) => `<div class="record">${B('receipt:' + j, `<span class="wide"><b>${esc(rec.label)} · ${money(total(rec.items))}</b><small>${new Date(rec.date).toLocaleDateString('ru-RU')} · ${pkg(rec.items.reduce((n,e)=>n+e.qty,0))} · ${esc(rec.items.map((e) => goods[e.id].name).join(', '))}</small></span>${I('next')}`, 'row')}${B('repeat:' + j, I('retry') + 'Повторить покупку', 'outline slim')}</div>`).join('') : empty('clock', 'Здесь будут покупки', 'Отметь товары в аптеке и заверши покупку, чтобы повторить её позже.', B('home', 'На главную', 'ex'))}</div></div>${dock('history')}`
  );
}
function complete() {
  return `<div class="body">${empty('tick', 'Покупки завершены', pkg(summary.items.reduce((n,i)=>n+i.qty,0)) + ' · ' + money(total(summary.items)), B('history', 'Посмотреть историю', 'ex'))}${cart.length ? B('cart', 'Осталось купить · ' + cart.length, 'primary') : ''}${B('home', 'На главную', cart.length ? 'inline' : 'primary')}</div>${dock('history')}`;
}
function dialog() {
  switch (overlay) {
    case 'addresses':
      return addressModal();
    case 'item':
      return editProduct();
    case 'origin':
      return sheet(
        'Откуда начать?',
        `<p class="due">Выбранные аптеки останутся прежними.</p><div class="places body">${rows([start], 'start')}</div>`,
      );
    case 'transfer': {
      const links=navigation(route,get(start),walk);
      return sheet(walk?'Яндекс Карты':'Яндекс Навигатор',
        `<p>Будут переданы координаты старта и остановок по порядку.</p>${external(links.native,walk?'Открыть Карты':'Открыть Навигатор','primary')}${external(links.web,'Открыть маршрут в браузере','outline')}`);
    }
    case 'remove':
      return sheet(
        'Удалить адрес?',
        `<p>«${esc(get(editID).name)}» исчезнет из сохранённых мест. Покупки останутся.</p>${B('erase', 'Удалить адрес', 'primary')}${B('close', 'Отмена', 'inline')}`,
      );
    case 'sample': return sample();
    case 'settings':
      return sheet(
        'Настройки',
        `<div class="body">${B('addresses', I('pin') + 'Мои адреса' + I('next'), 'clickrow')}${B('favs', I('heart') + 'Избранное' + I('next'), 'clickrow')}<div class="pair"><b>Как добираться?</b>${travel()}</div>${chips()}<div class="boxnote">Аптеки · 1.1.2. Ручная подборка · ${observed}. ${external("https://www.saulyk.ru/pokupatelyam/","Условия «Саулык»")} Ваш список и адреса хранятся в этом браузере.<small id="offline-status" role="status">${offlineStatus}</small></div>${B('resetAsk', 'Удалить данные приложения', 'inline danger')}</div>${B('close', 'Готово', 'primary')}`,
      );
    case 'clear':
    case 'resetAsk':
      return sheet(
        overlay === 'clear' ? 'Очистить покупки?' : 'Удалить все данные?',
        `<p>${overlay === 'clear' ? 'Товары и отметки будут удалены. История и избранное сохранятся.' : 'Будут удалены ваши адреса, список, отметки, черновик, настройки, избранное и история. Останутся исходные точки Казани.'}</p>${B(overlay === 'clear' ? 'clearYes' : 'reset', overlay === 'clear' ? 'Очистить' : 'Удалить все данные', 'primary')}${B('close', 'Отмена', 'inline')}`,
      );
    case 'receipt':
      return sheet(
        'История покупок',
        `<div class="body">${receipts[historyId].items.map((e) => `<div class="leg"><span class="wide"><b>${goods[e.id].name}</b><small>${goods[e.id].kind} · × ${e.qty}</small></span>${money(e.cost)}</div>`).join('')}</div>${B('repeat:' + historyId, 'Повторить покупку', 'primary')}`,
      );
  }
  return '';
}

const pages = {
  home,
  cart: cartPage,
  search,
  paste,
  favs: favorites,
  edit: editor,
  partial,
  offers,
  route: routePage,
  shop: shopPage,
  summary: recap,
  history: historyPage,
  complete,
};
function render(same = false) {
  const focusedAction =
    document.activeElement?.closest('[data-act]')?.dataset.act;
  const pagePos = app.querySelector('.screen .body')?.scrollTop || 0,
    sheetPos = app.querySelector('.sheet .body')?.scrollTop || 0;
  if (['route', 'shop', 'summary'].includes(view) && !route) view = 'cart';
  if (view === 'offers' && (!ready().length || needed().length)) view = 'cart';
  if (view === 'partial' && (!missing().length || needed().length)) view = 'cart';
  const content = pages[view]();
  app.innerHTML =
    (view === 'edit' ? content : `<div class="screen">${content}</div>`) +
    dialog();
  if (overlay) app.querySelector('.screen').inert = true;
  const region = app.querySelector('.sheet') || app.querySelector('.screen');
  const previous =
    focusedAction &&
    [...region.querySelectorAll('[data-act]')].find(
      (el) => el.dataset.act === focusedAction,
    );
  if (previous) previous.focus({ preventScroll: true });
  else if (overlay) region.querySelector('h2').focus({ preventScroll: true });
  const el = app.querySelector('.screen .body'),
    popup = app.querySelector('.sheet .body');
  if (el) el.scrollTop = lastPosition || (same ? pagePos : 0);
  if (popup && same) popup.scrollTop = sheetPos;
  lastPosition = 0;
}
function findNow() {
  if (!cart.length) {
    go('cart', true);
    return;
  }
  const first = cart.findIndex((e) => e.id === null && e.options.length);
  if (first >= 0) {
    if (view !== 'cart') go('cart', true);
    showItem(first);
    return;
  }
  const dest = missing().length ? 'partial' : 'offers';
  if (view === 'offers' || view === 'partial') {
    view = dest;
    overlay = '';
  } else go(dest);
}
function showItem(j, id) {
  active = j;
  selected = j === null ? id : cart[j].id;
  draftQty =
    j === null ? (replaceAt !== null ? cart[replaceAt].qty : 1) : cart[j].qty;
  overlay = 'item';
}
function updateAreas() {
  chosen = areas[0] ?? 0;
  overlay = '';
  clearTrip();
  if (view === 'partial' && !missing().length) view = 'offers';
  if (view === 'offers' && !ready().length) view = 'partial';
}
function step(token) {
  const [a, v] = token.split(':'),
    id = Number(v),
    prev = view,
    prior = overlay;
  let focus = '';
  if (a === 'sample' || (prior === 'sample' && (a === 'sampleQty' || a === 'close'))) {
    samplePatches = a === 'sampleQty' && id === 2 ? 2 : 1;
    overlay = a === 'close' ? '' : 'sample';
    render(true);
    return;
  }
  switch (a) {
    case 'home':
    case 'cart':
    case 'history':
      go(a, true);
      replaceAt = null;
      break;
    case 'back':
      pop();
      replaceAt = null;
      break;
    case 'close':
      overlay = '';
      break;
    case 'resetAsk':
    case 'clear':
    case 'settings':
    case 'transfer':
    case 'origin':
    case 'remove':
      overlay = a;
      break;
    case 'reset':
      if (!clearLocal()) return;
      reset();
      break;
    case 'clearYes':
      cart = [];
      clearTrip();
      go('cart', true);
      break;
    case 'search':
      query = '';
      replaceAt = null;
      go('search');
      focus = 'query';
      break;
    case 'wipe':
      query = '';
      focus = 'query';
      break;
    case 'paste':
      go('paste');
      focus = 'paste';
      break;
    case 'emptyText':
      pasteText = '';
      focus = 'paste';
      break;
    case 'parse':
      if (!pasteText.trim()) {
        flash('Вставь хотя бы одно название');
        return;
      }
      parseList(pasteText);
      pasteText = '';
      clearTrip();
      go('cart', true);
      break;
    case 'favs':
      go('favs');
      break;
    case 'heart':
      if (favs.includes(id)) favs = favs.filter((f) => f !== id);
      else favs.unshift(id);
      break;
    case 'allFav':
      favs.forEach((id) => insert(id));
      clearTrip();
      go('cart', true);
      break;
    case 'raw':
      if (query.trim()) {
        const q = replaceAt !== null ? cart.splice(replaceAt, 1)[0].qty : 1;
        insert(null, q, query.trim());
        replaceAt = null;
        clearTrip();
        go('cart', true);
      }
      break;
    case 'quickAdd': {
      const q = replaceAt !== null ? cart.splice(replaceAt, 1)[0].qty : 1;
      insert(id, q);
      replaceAt = null;
      clearTrip();
      go('cart', true);
      break;
    }
    case 'detail':
      showItem(null, id);
      break;
    case 'item':
      showItem(id);
      break;
    case 'choose':
      selected = id;
      break;
    case 'less':
      draftQty = Math.max(1, draftQty - 1);
      break;
    case 'more':
      draftQty++;
      break;
    case 'keepRaw':
      cart[active].qty = draftQty;
      clearTrip();
      overlay = '';
      break;
    case 'replace':
      cart[active].qty = draftQty;
      replaceAt = active;
      query = cart[active].raw;
      go('search');
      focus = 'query';
      break;
    case 'saveItem': {
      const oldIndex = active ?? replaceAt;
      if (oldIndex !== null && cart[oldIndex]?.id === selected) {
        if (cart[oldIndex].qty !== draftQty) done.delete(selected);
        cart[oldIndex].qty = draftQty;
      } else {
        if (oldIndex !== null) cart.splice(oldIndex, 1);
        insert(selected, draftQty);
      }
      replaceAt = null;
      clearTrip();
      go('cart', true);
      break;
    }
    case 'deleteItem':
      cart.splice(active, 1);
      clearTrip();
      go('cart', true);
      break;
    case 'addresses':
    case 'compare':
      group = a === 'compare' || areas.length > 1;
      marked = [...areas];
      overlay = 'addresses';
      break;
    case 'multi':
      group = true;
      marked = [chosen];
      break;
    case 'solo':
      group = false;
      marked = [chosen];
      break;
    case 'apply':
      areas = [...marked];
      updateAreas();
      if (view !== 'offers' && view !== 'partial' && cart.length) findNow();
      break;
    case 'km':
      rad = id;
      clearTrip();
      if (view === 'offers' && missing().length) view = 'partial';
      else if (view === 'partial' && !missing().length) view = 'offers';
      break;
    case 'pick':
      if (overlay === 'origin') {
        const next=offersFor(get(route.id),cart,rad,get(id))[0];
        if(!next){flash('Для старта укажи координаты');return;}
        start=id; route=next; visit=0; done.clear();
        overlay = '';
      } else if (group) {
        marked = marked.includes(id)
          ? marked.filter((x) => x !== id)
          : [...marked, id];
      } else {
        areas = [id];
        updateAreas();
      }
      break;
    case 'edit':
    case 'new':
      editID = a === 'edit' ? id : null;
      editBack = view;
      view = 'edit';
      overlay = '';
      break;
    case 'name':
      $('#nick').value = v;
      $('#nick').dispatchEvent(new Event('input', { bubbles: true }));
      return;
    case 'return':
      view = editBack;
      overlay = 'addresses';
      break;
    case 'locate':
      const field=$('#coords'), status=$('#error');
      status.textContent='Определяем местоположение…';
      if (!navigator.geolocation) { status.textContent='Геолокация недоступна. Введите координаты вручную.'; return; }
      navigator.geolocation.getCurrentPosition(position=>{
        field.value=[position.coords.latitude,position.coords.longitude].map(n=>n.toFixed(6)).join(', ');
        status.textContent='Координаты получены. Проверьте подпись адреса перед сохранением.';
      },()=>{status.textContent='Геолокация недоступна. Введите координаты вручную.';},{timeout:10000});
      return;
    case 'save': {
      const value=$('#coords').value.trim();
      const coords=value.split(/[,;\s]+/).map(Number);
      if (!value || coords.length!==2 || !coords.every(Number.isFinite) || Math.abs(coords[0])>90 || Math.abs(coords[1])>180) {
        $('#error').textContent='Введите широту и долготу через запятую или нажмите «Определить моё местоположение».';
        return;
      }
      const name = $('#nick').value.trim(),
        addr = $('#street').value.trim();
      if (
        !name ||
        !addr ||
        places.some(
          (p) => p.id !== editID && p.addr.toLowerCase() === addr.toLowerCase(),
        )
      ) {
        $('#error').textContent =
          !name || !addr
            ? 'Укажи адрес и название места.'
            : 'Такой адрес уже есть в списке.';
        $('#error').style.color = '#9d3833';
        return;
      }
      const k = editID ?? serial++,
        p = {
          id: k,
          name,
          addr,
          coords,
          ico: name === 'Дом' ? 'house' : name === 'Работа' ? 'job' : 'pin',
        };
      if (editID !== null) places = places.map((q) => (q.id === k ? p : q));
      else {
        places.push(p);
        if (group) marked.push(k);
        else {
          areas = [k];
          chosen = k;
          marked = [k];
        }
      }
      view = editBack;
      clearTrip();
      overlay = 'addresses';
      break;
    }
    case 'erase':
      if (start === editID) start = 0;
      places = places.filter((p) => p.id !== editID);
      areas = areas.filter((x) => x !== editID);
      if (!areas.length) areas = [places[0]?.id ?? 0];
      chosen = areas[0];
      marked = marked.filter((x) => x !== editID);
      if (!marked.length) marked = [chosen];
      view = editBack;
      clearTrip();
      overlay = 'addresses';
      break;
    case 'walk':
    case 'car':
      walk = a === 'walk';
      break;
    case 'find':
      findNow();
      break;
    case 'partial':
      go('partial');
      break;
    case 'expand':
      rad = 5;
      clearTrip();
      findNow();
      break;
    case 'useReady':
      go('offers');
      break;
    case 'route': {
      const opt = allChoices()[id];
      if (!opt) return;
      if (!route || route.variant !== opt.variant || route.id !== opt.id || start !== opt.id) {
        visit = 0;
        done.clear();
      }
      start = opt.id;
      route = opt;
      go('route');
      break;
    }
    case 'trip':
      if (route) go('route', true);
      else if (cart.length) findNow();
      else {
        group = areas.length > 1;
        marked = [...areas];
        overlay = 'addresses';
      }
      break;
    case 'current':
      go('route', true);
      break;
    case 'visit':
      visit = id;
      go('shop');
      break;
    case 'check': {
      const key=route.stops[visit].items[id].key;
      if(done.has(key)) done.delete(key); else done.add(key);
      break;
    }
    case 'checkall': {
      const items = route.stops[visit].items,
        on = items.every((e) => done.has(e.key));
      items.forEach((e) => (on ? done.delete(e.key) : done.add(e.key)));
      break;
    }
    case 'nextstop':
      if (visit < route.stops.length - 1) {
        visit++;
        lastPosition = -1;
      } else go('summary');
      break;
    case 'finish': {
      if (!done.size) return;
      summary = {
        label: get(route.id).name,
        date: new Date().toISOString(),
        items: gathered(),
      };
      receipts.unshift(summary);
      cart = remaining();
      clearTrip();
      go('complete', true);
      break;
    }
    case 'receipt':
      historyId = id;
      overlay = 'receipt';
      break;
    case 'repeat':
      receipts[id].items.forEach((e) => insert(e.id, e.qty));
      clearTrip();
      go('cart', true);
      break;
    default:
      return;
  }
  saveState();
  render(view === prev);
  if (focus) {
    const el = $('#' + focus);
    if (el) {
      el.focus({ preventScroll: true });
      if (focus === 'query' && el.value) el.select();
    }
  }
}
app.addEventListener('click', (e) => {
  let b = e.target.closest('[data-act]');
  if (b) step(b.dataset.act);
  else if (e.target.matches('.sheetbg')) step('close');
});
app.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'query') {
    query = t.value;
    saveState();
    $('#found').innerHTML = searchContents();
    $('#found').scrollTop = 0;
  }
  if (t.id === 'paste') {
    pasteText = t.value;
    saveState();
  }
  if (t.id === 'nick')
    app
      .querySelectorAll('.controls button')
      .forEach((b) => b.classList.toggle('chosen', b.textContent === t.value));
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (overlay) step('close');
    else if (view === 'edit') step('return');
    else step('back');
  }
  if (
    !e.isComposing &&
    e.key === 'Enter' &&
    e.target.id === 'query' &&
    matches(query).length === 1
  )
    step('detail:' + matches(query)[0].id);
});

function saveState() {
  writeLocal({
    places,
    chosen,
    areas,
    rad,
    walk,
    serial,
    cart,
    favs,
    receipts,
    route,
    start,
    visit,
    done: [...done],
    summary,
    query,
    pasteText,
    page: view === 'edit' ? editBack : view,
  });
}

function restore() {
  reset();
  const data = readLocal();
  if (data) {
    ({
      places,
      chosen,
      areas,
      rad,
      walk,
      serial,
      cart,
      favs,
      receipts,
      route,
      start,
      visit,
      summary,
      query,
      pasteText,
    } = data);
    done = new Set(data.done);
    marked = [...areas];
    view = Object.hasOwn(pages, data.page) ? data.page : 'home';
  }
  render();
}


restore();
window.addEventListener('storage', (event) => {
  if (event.key === storageKey || event.key === null) restore();
});

// Safari exposes the remaining space above the keyboard via visualViewport.
function sizeWindow() {
  document.body.style.height =
    (window.visualViewport?.height || innerHeight) + 'px';
}
window.visualViewport?.addEventListener('resize', sizeWindow);
window.addEventListener('resize', sizeWindow);
sizeWindow();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (navigator.serviceWorker.controller)
      setOfflineStatus('Офлайн-копия готова');
  });
  navigator.serviceWorker
    .register('./sw.js', { scope: './', updateViaCache: 'none' })
    .then((registration) => {
      const monitor = () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (
            worker.state === 'redundant' &&
            !navigator.serviceWorker.controller
          )
            setOfflineStatus(
              'Офлайн-копия недоступна. Повторите запуск с сервером.',
            );
        });
      };
      monitor();
      registration.addEventListener('updatefound', monitor);
    })
    .catch(() =>
      setOfflineStatus('Офлайн-копия недоступна. Повторите запуск с сервером.'),
    );
} else setOfflineStatus('Офлайн-запуск недоступен в этом браузере.');

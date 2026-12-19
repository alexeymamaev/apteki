export const icons = {
  house: 'M3 10 12 3 21 10V21H15V14H9V21H3Z',
  job: 'M9 7V4h6v3M3 7h18v14H3zM3 12q9 4 18 0M12 12v3',
  pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  near: 'm3 11 18-8-8 18-2-8z',
  back: 'm15 6-6 6 6 6',
  next: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  heart: 'M12 21 4 13C-2 6 7 0 12 7 17 0 26 6 20 13Z',
  search: 'M17 10.5a6.5 6.5 0 1 0-13 0 6.5 6.5 0 0 0 13 0M15 15l6 6',
  plus: 'M12 5v14M5 12h14',
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21c0-9 16-9 16 0Z',
  map: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 2',
  list: 'M9 6H5v15h14V6h-4M9 3h6v5H9zM9 12h6m-6 4h4',
  close: 'm6 6 12 12M6 18 18 6',
  tick: 'm5 12 4 4L19 6',
  arrow: 'M3 12h18m-7-7 7 7-7 7',
  dots: 'M5 12h.1m6.9 0h.1m6.9 0h.1',
  compare: 'M3 7h17l-4-4M21 17H4l4 4',
};
Object.assign(icons, {
  minus: 'M5 12h14',
  tube: 'M14 2 22 10 19 12 7 20 4 17 12 5ZM12 5l7 7M5 18l-3 3 1 1 1 1 3-3',
  bottle: 'M9 2h6v4H9zM9 6v2l-3 3v10h12V11l-3-3V6M6 12h12M6 18h12',
  tablet: 'M8 21a5 5 0 0 1-6-6L15 2a5 5 0 0 1 7 7L8 21M8 9l7 7',
  box: 'm3 7 9-5 9 5-9 5ZM3 7v10l9 5 9-5V7M12 12v10M8 4l9 5',
  edit: 'M4 20l5-1L21 7l-4-4L5 15Zm10-14 4 4',
  retry: 'M4 9a8 8 0 1 1 0 6M4 3v6h6',
  alert: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v6m0 3v.4',
});
export function I(n) {
  return (
    '<svg class="i" viewBox="0 0 24 24" stroke="currentColor" stroke-width="' +
    (n === 'dots' ? 3.5 : 1.7) +
    '" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
    icons[n] +
    '"/></svg>'
  );
}
export const B = (action, txt, c = '', aria = '') =>
    '<button class="' +
    c +
    '" data-act="' +
    action +
    '" ' +
    (aria ? 'aria-label="' + aria + '"' : '') +
    '>' +
    txt +
    '</button>',
  R = (ic, c = '') => '<span class="round ' + c + '">' + I(ic) + '</span>';
export const esc = (x) =>
  String(x)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export const avatar =
  '<svg class="avatar" viewBox="0 0 44 44"><rect width="44" height="44" fill="#d8ebf2"/><path d="M21 2h2v5h-2z" fill="#b0894d"/><path d="M15 25 22 6l7 19" fill="#67867f"/><path d="M15 25h14v19H15zM0 35h44v9H0" fill="#faf6ef"/><path d="M14 26h16m-17 7h18" stroke="#bcaa99"/><path d="M21 28h2v4h-2ZM19 44v-4a3 3 0 1 1 6 0v4" fill="#8a7765"/><circle cx="6" cy="38" r="7" fill="#9fb79e"/><circle cx="39" cy="36" r="8" fill="#a9bfa5"/></svg>';
export function map(mode = 'single') {
  let pin = (x, y) =>
    '<g transform="translate(' +
    x +
    ' ' +
    y +
    ')"><path d="M0 0C-3-7-15-15-15-26a15 15 0 1 1 30 0C15-15 3-7 0 0" fill="#26272c" stroke="white" stroke-width="1.8"/><circle cy="-26" r="5.3" fill="#fff"/></g>';
  return (
    '<div class="map"><svg viewBox="0 0 334 156" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="334" height="156" fill="#dfe9d3"/><path d="M0 0h109L49 55 0 76Zm225 130 95-56 32 25v60H205Z" fill="#cddfbf"/><g transform="rotate(-24 165 80)" stroke="#edf3e6" stroke-width="5"><path d="M-50-10H420M-50 30H420M-50 80H420M-50 120H420M-50 171H420M0-80V230M50-80V230M110-80V230M160-80V230M207-80V230M262-80V230M322-80V230"/></g><path d="M-5 42Q100 39 171 92T350 129" stroke="#f6f8ee" stroke-width="10" fill="none"/><path d="M159-10Q143 43 105 96T72 180" fill="none" stroke="#f6f8ee" stroke-width="9"/>' +
    (mode !== 'single'
      ? '<path d="M60 105Q88 70 120 90T183 85 238 90" fill="none" stroke="#353839" stroke-width="2.4" stroke-dasharray="4 6" stroke-linecap="round"/><circle cx="60" cy="105" r="6" fill="#27282d" stroke="white" stroke-width="2"/>' +
        (mode === 'line' ? '' : pin(238, 90))
      : '<circle cx="167" cy="91" r="48" fill="#83a96e" fill-opacity=".17" stroke="#85a279" stroke-width="1.1" stroke-dasharray="4 4"/>' +
        pin(167, 91)) +
    '</svg></div>'
  );
}
export const blueArt =
  '<svg viewBox="0 0 145 78" class="decor"><g transform="rotate(-14,85,70)" stroke="#83a7c0" stroke-width="3" fill="none" stroke-linecap="round"><rect x="28" y="18" rx="12" width="104" height="83" fill="#eaf3fb"/><path d="m42 39 4 4 9-8m-13 24 4 4 9-8m10-16h46M65 60h29"/></g></svg>';
export const plumArt =
  '<svg viewBox="0 0 145 78" class="decor"><path d="M97 102C75 78 26 54 45 23 56 4 78 12 92 28 103-2 141-7 152 21Q165 60 97 102Z" stroke="#bca0d2" fill="none" stroke-width="3.2"/></svg>';

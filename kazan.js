// All distances, baskets, radius filters and purchase assignments stay in the browser.
export function meters(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b[0] - a[0]) * rad / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) *
      Math.sin((b[1] - a[1]) * rad / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function routeOrder(group, origin) {
  // Nearest neighbour supplies an initial bound. Held–Karp considers subsets of this
  // selected group only, once per possible last stop (open path, no return leg).
  let remaining = [...group], point = origin, order = [], distance = 0;
  while (remaining.length) {
    remaining.sort((a, b) => meters(point, a.coords) - meters(point, b.coords));
    const next = remaining.shift();
    distance += meters(point, next.coords);
    point = next.coords;
    order.push(next);
  }
  if (group.length < 3 || group.length > 12) {
    return { order, distance, exact: group.length <= 12 };
  }
  const n = group.length, size = 1 << n;
  const costs = new Float64Array(size * n).fill(Infinity);
  const prev = new Int8Array(size * n).fill(-1);
  const legs = group.map((a) => group.map((b) => meters(a.coords, b.coords)));
  for (let i = 0; i < n; i++) {
    costs[(1 << i) * n + i] = meters(origin, group[i].coords);
  }
  for (let mask = 1; mask < size; mask++) {
    for (let j = 0; j < n; j++) {
      const index = mask * n + j;
      if (!Number.isFinite(costs[index])) continue;
      for (let k = 0; k < n; k++) {
        if (!(mask & (1 << k))) {
          const cell = (mask | (1 << k)) * n + k, d = costs[index] + legs[j][k];
          if (d < costs[cell]) {
            costs[cell] = d;
            prev[cell] = j;
          }
        }
      }
    }
  }
  const last = costs.slice((size - 1) * n);
  distance = Math.min(...last);
  let j = last.indexOf(distance), mask = size - 1;
  order = [];
  while (j >= 0) {
    order.unshift(group[j]);
    const old = j;
    j = prev[mask * n + j];
    mask ^= 1 << old;
  }
  return { order, distance, exact: true };
}

export function plan(place, radius, cart, feed, budget = 1500) {
  // The same exact package can occur on multiple list lines. Aggregate demand first.
  const needs = new Map(), missing = [];
  for (const row of cart) {
    if (!row.pack) {
      missing.push({
        name: row.raw,
        qty: row.qty,
        reason: 'Упаковка не выбрана',
      });
      continue;
    }
    const key = JSON.stringify([row.pack.id, row.pack.label]);
    const prior = needs.get(key);
    if (prior) prior.qty += row.qty;
    else needs.set(key, { ...row, key });
  }
  const items = [...needs.values()], branches = new Map();
  for (const [i, row] of items.entries()) {
    let inside = 0, outside = false, unmapped = false, uncertain = false;
    // Repeated listings at one branch can refer to the same stock. Use the best
    // single confirmed lot, never sum unidentifiable lots from the same branch.
    const seen = new Map();
    for (const offer of feed[row.pack.id]?.offers || []) {
      if (offer.label !== row.pack.label || offer.stock <= 0) continue;
      if (!offer.coords) {
        unmapped = true;
        continue;
      }
      if (meters(place.coords, offer.coords) > radius * 1000) {
        outside = true;
        continue;
      }
      const prior = seen.get(offer.branch);
      if (prior) uncertain = true;
      if (
        !prior || offer.stock > prior.stock ||
        (offer.stock === prior.stock && offer.price < prior.price)
      ) seen.set(offer.branch, offer);
    }
    for (const offer of seen.values()) {
      if (!branches.has(offer.branch)) {
        branches.set(offer.branch, {
          id: offer.branch,
          name: offer.name,
          address: offer.address,
          coords: offer.coords,
          offers: [],
          caps: Array(items.length).fill(0),
        });
      }
      const b = branches.get(offer.branch);
      if (b.address !== offer.address || meters(b.coords, offer.coords) > 30) {
        unmapped = true;
        continue;
      }
      b.offers[i] = offer;
      b.caps[i] = offer.stock;
      inside += offer.stock;
    }
    if (inside < row.qty) {
      const reasons = [];
      if (inside) reasons.push('В радиусе осталось ' + inside + ' уп.');
      else reasons.push('Нет подтверждённого остатка в радиусе');
      if (outside) reasons.push('есть предложения дальше');
      if (unmapped) reasons.push('есть филиалы без подтверждённой точки');
      if (uncertain) {
        reasons.push('остатки нескольких строк одного филиала могут совпадать');
      }
      missing.push({
        name: row.pack.label,
        qty: row.qty - inside,
        reason: reasons.join(' · '),
      });
    }
    row.target = Math.min(row.qty, inside);
  }
  const goal = items.map((x) => x.target), initial = [...branches.values()];
  const gain = (b, rem) =>
    rem.reduce((n, v, i) => n + Math.min(v, b.caps[i]), 0);
  const subtract = (rem, b) => rem.map((v, i) => Math.max(0, v - b.caps[i]));
  const candidates = initial.sort((a, b) =>
    gain(b, goal) - gain(a, goal) ||
    meters(place.coords, a.coords) - meters(place.coords, b.coords)
  );
  let rem = goal.slice(), greedy = [];
  while (rem.some(Boolean)) {
    let best = null, score = 0;
    for (const b of candidates) {
      if (greedy.includes(b)) continue;
      const scoreHere = gain(b, rem);
      if (scoreHere > score) {
        score = scoreHere;
        best = b;
      }
    }
    if (!best) break;
    greedy.push(best);
    rem = subtract(rem, best);
  }
  // Remove any greedy stop whose entire contribution has since been covered.
  const supplied = goal.map((_, i) =>
    greedy.reduce((sum, b) => sum + b.caps[i], 0)
  );
  for (let i = greedy.length - 1; i >= 0; i--) {
    const b = greedy[i];
    if (goal.every((need, j) => supplied[j] - b.caps[j] >= need)) {
      greedy.splice(i, 1);
      b.caps.forEach((n, j) => {
        supplied[j] -= n;
      });
    }
  }
  let best = routeOrder(greedy, place.coords);
  const deadline = performance.now() + budget;
  let exhausted = false;
  // Search combinations with stock bounds. Never generate permutations of city branches.
  const suffix = Array(candidates.length + 1);
  suffix[candidates.length] = goal.map(() => 0);
  for (let i = candidates.length - 1; i >= 0; i--) {
    suffix[i] = suffix[i + 1].map((v, j) => v + candidates[i].caps[j]);
  }
  function visit(start, remaining, group) {
    if (performance.now() > deadline) {
      exhausted = true;
      return;
    }
    if (!remaining.some(Boolean)) {
      const test = routeOrder(group, place.coords);
      if (group.length < best.order.length || test.distance < best.distance) {
        best = test;
      }
      return;
    }
    if (
      group.length >= best.order.length ||
      remaining.some((v, j) => v > suffix[start][j])
    ) return;
    for (let i = start; i < candidates.length && !exhausted; i++) {
      const b = candidates[i];
      if (remaining.some((v, j) => v > suffix[i][j])) break;
      if (
        gain(b, remaining) === 0 ||
        (group.length + 1 === best.order.length &&
          remaining.some((v, j) => v > b.caps[j]))
      ) continue;
      visit(i + 1, subtract(remaining, b), [...group, b]);
    }
  }
  if (greedy.length) visit(0, goal, []);
  const stops = best.order.map((b) => ({
    id: b.id,
    name: b.name,
    address: b.address,
    coords: b.coords,
    items: [],
  }));
  let cents = 0, bought = 0;
  for (const [i, row] of items.entries()) {
    let left = row.target;
    const slots = best.order.map((b, j) => ({ j, offer: b.offers[i] })).filter(
      (s) => s.offer,
    ).sort((a, b) => a.offer.price - b.offer.price);
    for (const { j, offer } of slots) {
      const qty = Math.min(left, offer.stock);
      if (!qty) break;
      left -= qty;
      bought += qty;
      cents += Math.round(offer.price * 100) * qty;
      stops[j].items.push({
        pack: row.pack,
        qty,
        price: offer.price,
        stock: offer.stock,
        date: offer.date,
        terms: offer.terms,
      });
    }
  }
  return {
    place,
    stops,
    missing,
    bought,
    total: cents / 100,
    distance: best.distance,
    exact: !exhausted && best.exact,
  };
}

export function links(result, walk) {
  const points = [result.place.coords, ...result.stops.map((s) => s.coords)];
  const web = new URLSearchParams({
    rtext: points.map((p) => p.join(',')).join('~'),
    rtt: walk ? 'pd' : 'auto',
  });
  const params = new URLSearchParams();
  points.forEach(([lat, lon], i) => {
    const key = i === 0
      ? 'from'
      : i === points.length - 1
      ? 'to'
      : 'via_' + (i - 1);
    params.set('lat_' + key, lat);
    params.set('lon_' + key, lon);
  });
  return {
    maps: 'https://yandex.ru/maps/?' + web,
    navi: 'yandexnavi://build_route_on_map?' + params,
  };
}

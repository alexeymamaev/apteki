// Only used to interpret numeric references from 1.1.2. Never external catalogue IDs.
const oldNames = [
  'Бинт Peha-haft · Hartmann · 4 м × 10 см · белый · арт. 932486',
  'Пластырь перцовый · Витатека · перфорированный · 10 × 18 см',
  'Перекись водорода · Тульская ФФ · раствор 3% · 100 мл',
  'Перекись водорода · Самарамедпром · дезсредство 3% · 100 мл · пластиковый флакон',
];
const oldPreset = (p) =>
  p.id === 1 && p.name === 'МЕГА Казань' && p.addr === 'пр. Победы, 141' &&
  p.coords?.[0] === 55 + 46 / 60 + 53 / 3600 &&
  p.coords?.[1] === 49 + 12 / 60 + 54 / 3600;
export function profile(old) {
  if (old?.localVersion === 1) return old;
  const places = (old?.places || []).filter((p) => !oldPreset(p));
  const chosen = places.some((p) => p.id === old?.chosen)
    ? old.chosen
    : places[0]?.id;
  const text = (row) => row.raw || oldNames[row.id] || 'Сохранённая позиция';
  const convert = (row) => ({ raw: text(row), qty: row.qty || 1, pack: null });
  return {
    localVersion: 1,
    places,
    chosen,
    rad: old?.rad || 2,
    walk: old?.walk ?? true,
    query: old?.query || '',
    pasteText: old?.pasteText || '',
    cart: (old?.cart || []).map((row) => ({
      ...convert(row),
      raw: oldNames[row.id] || text(row),
      original: row.raw || '',
    })),
    favs: (old?.favs || []).map((id) => convert({ id })),
    receipts: (old?.receipts || []).map((r) => ({
      ...r,
      items: r.items.map((i) => ({
        ...i,
        raw: text(i),
        pack: null,
        id: undefined,
      })),
    })),
    previousChecks: (old?.route?.stops || []).flatMap((stop) =>
      stop.items.filter((item) => old.done?.includes(item.key)).map((item) => ({
        raw: text(item),
        qty: item.qty,
        cost: item.cost,
      }))
    ),
    trip: null,
  };
}

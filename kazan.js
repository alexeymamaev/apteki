// Point observations from the retail product pages. Each pair is [online RUB, on-hand packs].
const observed = '19 декабря 2026, 13:31–13:32 МСК';
const stores = [
  { address: 'пр. Победы, 90а', coords: [55.765620, 49.220716], stock: {0:[499,1],1:[76,1]} },
  { address: 'ул. Ломжинская, 1а', coords: [55.767291, 49.222665], stock: {1:[76,1]} },
  { address: 'ул. Академика Глушко, 16г', coords: [55.784805, 49.236472], stock: {0:[488,1],2:[19.74,5],3:[60,3]} },
];
const goods = [
  ['Бинт Peha-haft', 'Hartmann · 4 м × 10 см · белый · арт. 932486', 'box', 'https://www.saulyk.ru/s42670/'],
  ['Пластырь перцовый', 'Витатека · перфорированный · 10 × 18 см', 'box', 'https://saulyk.ru/s75027/'],
  ['Перекись водорода', 'Тульская ФФ · раствор 3% · 100 мл', 'bottle', 'https://saulyk.ru/s13150/'],
  ['Перекись водорода', 'Самарамедпром · дезсредство 3% · 100 мл · пластиковый флакон', 'bottle', 'https://saulyk.ru/s38072/'],
].map(([name,kind,icon,source],id)=>({id,name,kind,icon,source}));
const here = {id:0,name:'ТЦ «Южный»',addr:'Казань, пр. Победы, 91',coords:[55.7684,49.2172],ico:'near'};
const defs = [{id:1,name:'МЕГА Казань',addr:'пр. Победы, 141',coords:[55+46/60+53/3600,49+12/60+54/3600],ico:'pin'}];
const roundMoney = n => Math.round(n * 100) / 100;
function meters(a,b) {
  const rad = n => n*Math.PI/180;
  const h = Math.sin(rad(b[0]-a[0])/2)**2 + Math.cos(rad(a[0]))*Math.cos(rad(b[0]))*Math.sin(rad(b[1]-a[1])/2)**2;
  return Math.round(12742000*Math.asin(Math.min(1,Math.sqrt(h))));
}
function nearby(place,radius) {
  return place.coords ? stores.filter(s=>meters(place.coords,s.coords)<=radius*1000) : [];
}
function available(row,place,radius) {
  return row.id !== null && nearby(place,radius).reduce((n,s)=>n+(s.stock[row.id]?.[1]||0),0)>=row.qty;
}
function measures(option,origin) {
  let prev=origin.coords;
  const legs=option.stops.map(s=>{
    const dist=meters(prev,s.coords);
    prev=s.coords;
    return {dist};
  });
  return {legs,dist:legs.reduce((n,l)=>n+l.dist,0)};
}
// At three observed branches, enumerating every ordered subset is small and exact.
function offersFor(place,cart,radius,start=place) {
  const branches=nearby(place,radius);
  const rows=cart.filter(row=>available(row,place,radius));
  if (!rows.length || !start.coords) return [];
  let best;
  function visit(order,remaining) {
    const stops=order.map(s=>({address:s.address,coords:s.coords,items:[]}));
    for(const row of rows) {
      let need=row.qty;
      for(const i of order.map((_,i)=>i).sort((a,b)=>(order[a].stock[row.id]?.[0]??Infinity)-(order[b].stock[row.id]?.[0]??Infinity))) {
        const offer=order[i].stock[row.id];
        if (!offer || !need) continue;
        const [price,stock]=offer, qty=Math.min(need,stock);
        stops[i].items.push({id:row.id,qty,stock,price,cost:roundMoney(price*qty),key:order[i].address+'|'+row.id});
        need-=qty;
      }
      if(need) break;
    }
    const items=stops.flatMap(s=>s.items);
    if(stops.length && stops.every(s=>s.items.length) && rows.every(r=>items.filter(i=>i.id===r.id).reduce((n,i)=>n+i.qty,0)===r.qty)) {
      const opt={id:place.id,stops,variant:'one',coverage:rows.length,sum:roundMoney(items.reduce((n,i)=>n+i.cost,0))};
      opt.distance=measures(opt,start).dist;
      if(!best || stops.length<best.stops.length || (stops.length===best.stops.length && (opt.distance<best.distance || (opt.distance===best.distance && opt.sum<best.sum)))) best=opt;
    }
    for(const s of remaining) visit([...order,s],remaining.filter(x=>x!==s));
  }
  visit([],branches);
  return best?[best]:[];
}
function navigation(route, start, walk) {
  const points=[start.coords,...route.stops.map(s=>s.coords)];
  const rtext=points.map(p=>p.join(',')).join('~');
  const mode=walk?'pd':'auto';
  const query=new URLSearchParams({rtext,rtt:mode});
  const web='https://yandex.ru/maps/?'+query;
  if(walk) return {native:'yandexmaps://maps.yandex.ru/?'+query,web};
  const params=new URLSearchParams();
  points.forEach(([lat,lon],i)=>{
    const tag=i===0?'from':i===points.length-1?'to':'via_'+(i-1);
    params.set('lat_'+tag,lat); params.set('lon_'+tag,lon);
  });
  return {native:'yandexnavi://build_route_on_map?'+params,web};
}

export { observed, goods, here, defs, roundMoney, available, offersFor, measures, navigation };

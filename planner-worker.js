import { plan } from './kazan.js';
self.onmessage = ({ data }) => {
  const results = data.places.map((p) =>
    plan(p, data.radius, data.cart, data.feed)
  );
  results.sort((a, b) =>
    b.bought - a.bought || a.stops.length - b.stops.length ||
    a.distance - b.distance
  );
  self.postMessage(results);
};

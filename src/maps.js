import { cities } from './filters.js';

export function walkingDirections(route) {
  const [origin, ...remaining] = route.stops.map(([name, , point]) =>
    point || `${name}, ${cities[route.city]}`);
  const destination = remaining.pop();
  const url = new URL('https://www.google.com/maps/dir/');
  url.search = new URLSearchParams({
    api: '1',
    origin,
    destination,
    waypoints: remaining.join('|'),
    travelmode: 'walking',
  });
  return url.href;
}

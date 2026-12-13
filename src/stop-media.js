import mediaByRoute from './stop-media.json';

export function stopsWithMedia(route) {
  const reference = mediaByRoute[route.id];
  const photos = reference?.city === route.city ? reference.stops : [];

  return route.stops.map(([name, description, point]) => {
    const medium = photos.find((item) => item.name === name && item.point === point);
    return { name, description, photo: medium?.photo, alt: medium?.alt, source: medium?.source };
  });
}

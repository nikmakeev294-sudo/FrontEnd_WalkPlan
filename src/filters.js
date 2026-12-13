export const cities = { kyiv: 'Київ', lviv: 'Львів', odesa: 'Одеса' };
export const levels = { easy: 'Легкий', moderate: 'Середній', hard: 'Складний' };

export function matchesRoute(route, filters) {
  const query = (filters.get('q') || '').trim().toLocaleLowerCase('uk');
  const city = filters.get('city');
  const minutes = Number(filters.get('minutes'));
  const level = filters.get('level');
  const title = route.title.toLocaleLowerCase('uk');

  return title.includes(query)
    && (!city || route.city === city)
    && (!minutes || route.minutes <= minutes)
    && (!level || route.level === level);
}

export function resizeMap(image, map) {
  const areas = [...map.querySelectorAll('area')];
  const originals = areas.map((area) => area.coords.split(',').map(Number));

  function resize() {
    const scale = image.clientWidth / Number(image.getAttribute('width'));
    if (!scale) return;
    areas.forEach((area, i) => {
      area.coords = originals[i].map((value) => Math.round(value * scale)).join(',');
    });
  }

  const observer = new ResizeObserver(resize);
  observer.observe(image);
  resize();
  return () => {
    observer.disconnect();
    areas.forEach((area, i) => { area.coords = originals[i].join(','); });
  };
}

if (typeof document !== 'undefined') {
  const form = document.querySelector('[data-prototype-filters]');
  if (form) {
    const cards = [...document.querySelectorAll('[data-route]')];
    const status = document.querySelector('#results');

    function filter() {
      const values = new FormData(form);
      let count = 0;
      for (const card of cards) {
        card.hidden = !matchesRoute(card.dataset, values);
        if (!card.hidden) count += 1;
      }
      status.textContent = count ? `Знайдено маршрутів: ${count}` : 'Маршрутів не знайдено.';
    }

    const query = new URLSearchParams(location.search);
    for (const [name, value] of query) {
      const field = form.elements.namedItem(name);
      if (field) field.value = value;
    }
    form.addEventListener('input', filter);
    form.addEventListener('change', filter);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      filter();
    });
    form.addEventListener('reset', () => setTimeout(filter, 0));
    filter();
  }

  const mapImage = document.querySelector('[data-prototype-map]');
  if (mapImage) resizeMap(mapImage, document.querySelector('map'));

  const demoForm = document.querySelector('[data-prototype-account]');
  if (demoForm) {
    demoForm.addEventListener('submit', (event) => {
      event.preventDefault();
      demoForm.querySelector('output').textContent = 'Дані форми пройшли перевірку.';
    });
  }
}

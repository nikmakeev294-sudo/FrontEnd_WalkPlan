export const weatherCities = {
  kyiv: [50.45, 30.52],
  lviv: [49.84, 24.03],
  odesa: [46.48, 30.73],
};

export function weatherDescription(code) {
  if (code === 0) return 'Ясно';
  if (code === 1 || code === 2) return 'Мінлива хмарність';
  if (code === 3) return 'Хмарно';
  if (code === 45 || code === 48) return 'Туман';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Мряка';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'Дощ';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Сніг';
  if ([95, 96, 99].includes(code)) return 'Гроза';
  return 'Без уточнення';
}

export async function loadForecast(city, signal) {
  const [latitude, longitude] = weatherCities[city];
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude,
    longitude,
    daily: 'weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max',
    forecast_days: '5',
    timezone: 'Europe/Kyiv',
  });

  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Сервіс погоди тимчасово недоступний.');

  let daily;
  try {
    ({ daily } = await response.json());
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error('Сервіс погоди повернув некоректні дані.');
  }

  const columns = ['time', 'weather_code', 'temperature_2m_min', 'temperature_2m_max', 'precipitation_probability_max'];
  if (!columns.every((name) => Array.isArray(daily?.[name]) && daily[name].length === 5)) {
    throw new Error('Сервіс погоди повернув неповний прогноз.');
  }

  return daily.time.map((date, i) => {
    const min = daily.temperature_2m_min[i];
    const max = daily.temperature_2m_max[i];
    const precipitation = daily.precipitation_probability_max[i];
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || !Number.isFinite(Date.parse(date)) || !Number.isFinite(min) || !Number.isFinite(max)) {
      throw new Error('Сервіс погоди повернув некоректні дані.');
    }
    return { date, min, max, precipitation, description: weatherDescription(daily.weather_code[i]) };
  });
}

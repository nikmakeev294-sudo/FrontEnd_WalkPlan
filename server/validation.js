import { cities, levels } from '../src/filters.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function object(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'Очікується об’єкт JSON.');
  }
  return value;
}

export function text(value, min, max, field) {
  const result = typeof value === 'string' ? value.trim() : '';
  if (result.length < min || result.length > max) {
    throw new HttpError(400, `Поле «${field}» має містити від ${min} до ${max} символів.`);
  }
  return result;
}

export function email(value) {
  const address = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (address.length > 254 || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(address)) {
    throw new HttpError(400, 'Введіть коректну електронну адресу.');
  }
  return address;
}

export function password(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128 || !value.trim()) {
    throw new HttpError(400, 'Пароль має містити від 8 до 128 символів.');
  }
  return value;
}

export function routeFields(input) {
  if (!Object.hasOwn(cities, input.city) || !Object.hasOwn(levels, input.level)) {
    throw new HttpError(400, 'Виберіть місто та рівень складності зі списку.');
  }
  if (!Number.isInteger(input.minutes) || input.minutes < 1 || input.minutes > 600) {
    throw new HttpError(400, 'Тривалість має бути цілим числом від 1 до 600 хвилин.');
  }
  if (!Number.isFinite(input.distance) || input.distance < 0.1 || input.distance > 100) {
    throw new HttpError(400, 'Відстань має бути від 0,1 до 100 км.');
  }
  const ascent = input.ascent ?? null;
  const descent = input.descent ?? null;
  if ((ascent !== null || descent !== null)
    && ![ascent, descent].every((value) => Number.isInteger(value) && value >= 0 && value <= 10000)) {
    throw new HttpError(400, 'Набір висоти й спуск мають бути цілими числами від 0 до 10000 м або обидва порожніми.');
  }
  if (!Array.isArray(input.stops) || input.stops.length !== 3) {
    throw new HttpError(400, 'Маршрут має містити три зупинки.');
  }
  const stops = input.stops.map((stop) => {
    if (!Array.isArray(stop) || ![2, 3].includes(stop.length)) {
      throw new HttpError(400, 'Для кожної зупинки потрібна назва й опис.');
    }
    const names = [text(stop[0], 1, 80, 'Назва зупинки'), text(stop[1], 1, 200, 'Опис зупинки')];
    if (stop.length === 2 || stop[2] === '') return names;
    const point = text(stop[2], 1, 95, 'Точка на карті');
    if (/[|\u0000-\u001f]/.test(point)) {
      throw new HttpError(400, 'Для кожної зупинки вкажіть одну адресу або пару координат.');
    }
    return [...names, point];
  });

  return {
    title: text(input.title, 1, 80, 'Назва'),
    description: text(input.description, 1, 500, 'Опис'),
    city: input.city,
    level: input.level,
    minutes: input.minutes,
    distance: input.distance,
    ascent,
    descent,
    stops,
  };
}

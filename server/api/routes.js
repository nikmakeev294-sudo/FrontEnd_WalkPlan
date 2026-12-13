import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { cities, levels, matchesRoute } from '../../src/filters.js';
import { readRoute, sameRoutePath, seedRoutes, writeRoute } from '../db.js';
import { requireAdmin } from '../session.js';
import { HttpError, object, routeFields } from '../validation.js';

export function findRoute(db, id) {
  return readRoute(db.prepare('SELECT * FROM routes WHERE id = ?').get(id));
}

export function listRoutes(db, params) {
  const query = params.get('q') ?? '';
  const city = params.get('city');
  const level = params.get('level');
  const minutes = params.get('minutes');

  if (query.length > 120 || (city && !Object.hasOwn(cities, city))
    || (level && !Object.hasOwn(levels, level))
    || (minutes && (!/^\d{1,3}$/.test(minutes) || Number(minutes) < 1 || Number(minutes) > 600))) {
    throw new HttpError(400, 'Некоректні параметри пошуку.');
  }

  return db.prepare('SELECT * FROM routes ORDER BY rowid').all()
    .filter((route) => matchesRoute(route, params))
    .map(readRoute);
}

export function requireRoute(db, id) {
  const route = findRoute(db, id);
  if (!route) throw new HttpError(404, 'Маршрут не знайдено.');
  return route;
}

function saveRoute(db, fields, previous) {
  const photo = previous?.city === fields.city ? previous : seedRoutes.find((route) => route.city === fields.city);
  if (previous) {
    fields.stops = fields.stops.map(([name, note, point]) => {
      const usesOldPoint = point && previous.stops.some((stop) => stop[2] === point);
      const samePlace = previous.city === fields.city
        && previous.stops.some(([oldName, , oldPoint]) => name === oldName && point === oldPoint);
      return point && (!usesOldPoint || samePlace) ? [name, note, point] : [name, note];
    });
    if (!sameRoutePath(previous, fields) && previous.ascent === fields.ascent && previous.descent === fields.descent) {
      fields.ascent = null;
      fields.descent = null;
    }
  }

  const route = { ...fields, id: previous?.id ?? randomUUID(), image: photo.image, alt: photo.alt };
  writeRoute(db, route);
  return route;
}

export function routesApi(db) {
  const router = Router();
  router.get('/', (req, res) => {
    const params = new URL(req.originalUrl, 'http://localhost').searchParams;
    res.json(listRoutes(db, params));
  });
  router.get('/:id', (req, res) => res.json(requireRoute(db, req.params.id)));

  router.post('/', requireAdmin, (req, res) => {
    const route = saveRoute(db, routeFields(object(req.body)));
    res.status(201).location(`/api/routes/${route.id}`).json(route);
  });

  router.patch('/:id', requireAdmin, (req, res) => {
    const existing = requireRoute(db, req.params.id);
    const fields = routeFields({ ...existing, ...object(req.body) });
    res.json(saveRoute(db, fields, existing));
  });

  router.delete('/:id', requireAdmin, (req, res) => {
    requireRoute(db, req.params.id);
    db.prepare('DELETE FROM routes WHERE id = ?').run(req.params.id);
    res.sendStatus(204);
  });
  return router;
}

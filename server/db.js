import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

export const seedRoutes = JSON.parse(readFileSync(new URL('../src/routes.json', import.meta.url), 'utf8'));
const routesV1 = JSON.parse(readFileSync(new URL('./routes-v1.json', import.meta.url), 'utf8'));
const defaultPath = fileURLToPath(new URL('../data/walkplan.sqlite', import.meta.url));
const previousDistances = { podil: 2.1, mariinsky: 1.6, rynok: 1.4, stryiskyi: 2.8, boulevard: 2.2, shevchenko: 3.4 };

export function openDatabase(filename = process.env.WALKPLAN_DB || defaultPath) {
  const path = filename === ':memory:' ? filename : resolve(filename);
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);
    CREATE TABLE IF NOT EXISTS routes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      city TEXT NOT NULL,
      minutes INTEGER NOT NULL,
      distance REAL NOT NULL,
      level TEXT NOT NULL,
      image TEXT NOT NULL,
      alt TEXT NOT NULL,
      description TEXT NOT NULL,
      stops TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      route_id TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
      text TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS comment_route ON comments(route_id);
    CREATE TABLE IF NOT EXISTS favorites (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      route_id TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, route_id)
    );
    CREATE INDEX IF NOT EXISTS favorite_route ON favorites(route_id);
  `);

  db.exec('BEGIN IMMEDIATE');
  try {
    const { user_version: version } = db.prepare('PRAGMA user_version').get();
    if (version < 3) {
      db.exec('ALTER TABLE routes ADD COLUMN ascent INTEGER; ALTER TABLE routes ADD COLUMN descent INTEGER;');
    }
    if (version === 0) {
      for (const route of seedRoutes) writeRoute(db, route);
    } else if (version < 3) {
      if (version === 1) updateRouteDescriptions(db);
      addRouteElevations(db);
    }
    if (version < 3) db.exec('PRAGMA user_version = 3');
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return db;
}

// Замінюємо тільки початкові описи та зупинки, яких не редагували.
function updateRouteDescriptions(db) {
  const find = db.prepare('SELECT * FROM routes WHERE id = ?');
  const update = db.prepare('UPDATE routes SET description = ?, stops = ? WHERE id = ?');

  for (const seed of seedRoutes) {
    const route = readRoute(find.get(seed.id));
    const previous = routesV1[seed.id];
    if (!previous || !route || route.city !== seed.city) continue;
    const followsOriginal = JSON.stringify(route.stops) === JSON.stringify(previous.stops);
    const description = followsOriginal && route.description === previous.description
      ? seed.description : route.description;
    const stops = route.stops.map((stop) => {
      const match = previous.stops.findIndex(([name, note]) =>
        stop.length === 2 && stop[0] === name && stop[1] === note);
      return match < 0 ? stop : seed.stops[match];
    });
    update.run(description, JSON.stringify(stops), route.id);
  }
}

export function sameRoutePath(left, right) {
  return left.city === right.city && left.stops.length === right.stops.length
    && left.stops.every(([name, , point], index) =>
      name === right.stops[index][0] && point === right.stops[index][2]);
}

function addRouteElevations(db) {
  const find = db.prepare('SELECT * FROM routes WHERE id = ?');
  const update = db.prepare('UPDATE routes SET distance = ?, ascent = ?, descent = ? WHERE id = ?');

  for (const seed of seedRoutes) {
    const route = readRoute(find.get(seed.id));
    if (!Object.hasOwn(previousDistances, seed.id)) {
      if (!route) writeRoute(db, seed);
    } else if (route && sameRoutePath(route, seed)) {
      const distance = route.distance === previousDistances[seed.id] ? seed.distance : route.distance;
      update.run(distance, seed.ascent, seed.descent, seed.id);
    }
  }
}

export function readRoute(row) {
  return row ? { ...row, stops: JSON.parse(row.stops) } : null;
}

export function writeRoute(db, route) {
  db.prepare(`
    INSERT INTO routes (id, title, city, minutes, distance, level, image, alt, description, stops, ascent, descent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title, city = excluded.city, minutes = excluded.minutes,
      distance = excluded.distance, level = excluded.level, image = excluded.image,
      alt = excluded.alt, description = excluded.description, stops = excluded.stops,
      ascent = excluded.ascent, descent = excluded.descent
  `).run(route.id, route.title, route.city, route.minutes, route.distance, route.level,
    route.image, route.alt, route.description, JSON.stringify(route.stops), route.ascent ?? null, route.descent ?? null);
}

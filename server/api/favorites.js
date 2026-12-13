import { Router } from 'express';
import { requireUser } from '../session.js';
import { requireRoute } from './routes.js';

export function listFavorites(db, userId) {
  return db.prepare('SELECT route_id FROM favorites WHERE user_id = ? ORDER BY rowid')
    .all(userId).map((row) => row.route_id);
}

export function favoritesApi(db) {
  const router = Router();
  router.use(requireUser);

  router.get('/', (req, res) => res.json(listFavorites(db, req.user.id)));

  router.put('/:id', (req, res) => {
    requireRoute(db, req.params.id);
    db.prepare('INSERT INTO favorites VALUES (?, ?) ON CONFLICT DO NOTHING')
      .run(req.user.id, req.params.id);
    res.sendStatus(204);
  });

  router.delete('/:id', (req, res) => {
    db.prepare('DELETE FROM favorites WHERE user_id = ? AND route_id = ?')
      .run(req.user.id, req.params.id);
    res.sendStatus(204);
  });

  return router;
}

import { Router } from 'express';
import { requireUser } from '../session.js';
import { object, text } from '../validation.js';
import { requireRoute } from './routes.js';

export function commentsApi(db) {
  const router = Router({ mergeParams: true });
  const select = db.prepare(`
    SELECT comments.id, users.name AS author, comments.text
    FROM comments JOIN users ON users.id = comments.user_id
    WHERE comments.route_id = ? ORDER BY comments.id
  `);
  const insert = db.prepare('INSERT INTO comments (user_id, route_id, text) VALUES (?, ?, ?)');

  router.get('/', (req, res) => {
    requireRoute(db, req.params.id);
    res.json(select.all(req.params.id));
  });

  router.post('/', requireUser, (req, res) => {
    requireRoute(db, req.params.id);
    const comment = text(object(req.body).text, 3, 500, 'Коментар');
    const result = insert.run(req.user.id, req.params.id, comment);
    res.status(201).json({ id: result.lastInsertRowid, author: req.user.name, text: comment });
  });

  return router;
}

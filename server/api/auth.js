import { Router } from 'express';
import { endSession, hashPassword, startSession, verifyPassword } from '../session.js';
import { email, HttpError, object, password, text } from '../validation.js';

export function authApi(db) {
  const router = Router();
  const findUser = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?');
  const findLogin = db.prepare('SELECT id, password_hash FROM users WHERE email = ?');
  const createUser = db.prepare(`
    INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)
    ON CONFLICT(email) DO NOTHING
  `);

  router.get('/me', (req, res) => res.json(req.user));

  router.post('/register', async (req, res) => {
    const body = object(req.body);
    const name = text(body.name, 2, 50, 'Ім’я');
    const address = email(body.email);
    const hash = await hashPassword(password(body.password));
    const result = createUser.run(name, address, hash);

    if (!result.changes) throw new HttpError(409, 'Обліковий запис із такою адресою вже є.');

    startSession(db, req, res, result.lastInsertRowid);
    res.status(201).json(findUser.get(result.lastInsertRowid));
  });

  router.post('/login', async (req, res) => {
    const body = object(req.body);
    const user = findLogin.get(email(body.email));
    const value = typeof body.password === 'string' && body.password.length <= 128 ? body.password : '';
    if (!await verifyPassword(value, user?.password_hash)) {
      throw new HttpError(401, 'Неправильна електронна адреса або пароль.');
    }
    startSession(db, req, res, user.id);
    res.json(findUser.get(user.id));
  });

  router.post('/logout', (req, res) => {
    endSession(db, req, res);
    res.sendStatus(204);
  });

  return router;
}

import express from 'express';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './db.js';
import { authApi } from './api/auth.js';
import { commentsApi } from './api/comments.js';
import { favoritesApi, listFavorites } from './api/favorites.js';
import { findRoute, listRoutes, routesApi } from './api/routes.js';
import { getUser } from './session.js';
import { HttpError } from './validation.js';

const dev = process.argv.includes('--dev');
const host = process.env.WALKPLAN_HOST || '127.0.0.1';
const port = Number(process.env.WALKPLAN_PORT ?? (dev ? 5173 : 3000));
const app = express();
const db = openDatabase();

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const devVite = dev ? await import('vite').then(({ createServer }) => createServer({
  root: fileURLToPath(root),
  server: { middlewareMode: true, hmr: { port: port + 1 } },
  appType: 'custom',
})) : null;

const template = dev ? null : await readFile(new URL('index.html', dist), 'utf8');
const productionRender = dev ? null : (await import('../dist-ssr/ssr.js')).render;

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

const api = express.Router();
api.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const origin = req.get('origin');
    const expected = `${req.protocol}://${req.get('host')}`;
    if ((origin && origin !== expected) || req.get('sec-fetch-site') === 'cross-site') {
      return next(new HttpError(403, 'Запит з іншого сайту відхилено.'));
    }
  }
  req.user = getUser(db, req);
  next();
});
api.use(express.json({ limit: '16kb' }));
api.use('/auth', authApi(db));
api.use('/routes/:id/comments', commentsApi(db));
api.use('/routes', routesApi(db));
api.use('/favorites', favoritesApi(db));
api.use((req, res) => res.status(404).json({ message: 'Такого запиту API немає.' }));
app.use('/api', api);

if (devVite) {
  app.use(devVite.middlewares);
  app.get(['/prototype/', '/prototype/:page.html'], async (req, res) => {
    const page = req.params.page ?? 'index';
    if (!['index', 'catalog', 'route', 'account'].includes(page)) return res.sendStatus(404);
    const html = await readFile(new URL(`prototype/${page}.html`, root), 'utf8');
    res.type('html').send(await devVite.transformIndexHtml(req.originalUrl, html));
  });
} else {
  app.use(express.static(fileURLToPath(dist), { index: false }));
}

async function sendPage(req, res) {
  const url = new URL(req.originalUrl, 'http://localhost');
  const user = getUser(db, req);
  const initialData = { user };
  let status = 200;

  if (req.params.id) {
    initialData.route = findRoute(db, req.params.id);
    initialData.routeId = req.params.id;
    initialData.favoriteIds = user ? listFavorites(db, user.id) : [];
    if (!initialData.route) status = 404;
  } else if (req.path.replace(/\/$/, '') === '/routes') {
    try {
      initialData.routes = listRoutes(db, url.searchParams);
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      initialData.catalogError = error.message;
      status = error.status;
    }
  } else if (!['/', '/account', '/account/'].includes(req.path)) {
    status = 404;
  }

  const markup = devVite ? await readFile(new URL('index.html', root), 'utf8') : template;
  const render = devVite ? (await devVite.ssrLoadModule('/server/ssr.jsx')).render : productionRender;
  const content = render(req.originalUrl, initialData);
  const data = JSON.stringify(initialData).replaceAll('<', '\\u003c');
  const html = markup
    .replace('<div id="root"></div>', () => `<div id="root">${content}</div>`)
    .replace('</body>', () => `<script id="walkplan-data" type="application/json">${data}</script></body>`);
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).type('html').send(devVite ? await devVite.transformIndexHtml(req.originalUrl, html) : html);
}

app.get(['/', '/account', '/routes', '/routes/:id'], sendPage);
app.get('/{*path}', (req, res) => {
  if (!req.accepts('html') || /\.[^/]+$/.test(req.path)) return res.sendStatus(404);
  return sendPage(req, res);
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  let status = 500;
  let message = 'Сталася помилка сервера.';
  if (error instanceof HttpError) {
    status = error.status;
    message = error.message;
  } else if (error.type === 'entity.parse.failed') {
    status = 400;
    message = 'Некоректний JSON.';
  } else if (error.type === 'entity.too.large') {
    status = 413;
    message = 'Розмір запиту перевищує обмеження.';
  } else if (error instanceof URIError) {
    status = 400;
    message = 'Некоректна адреса.';
  } else {
    devVite?.ssrFixStacktrace(error);
    console.error(error);
  }

  if (/^\/api(?:\/|$)/.test(req.path)) res.status(status).json({ message });
  else res.status(status).type('text').send(message);
});

const server = app.listen(port, host, () => {
  console.log(`WalkPlan — http://${host}:${server.address().port}`);
});

function stop() {
  void devVite?.close();
  server.close(() => db.close());
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);

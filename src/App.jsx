import React, { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from './api.js';
import { Filters, Notice, RouteGrid, StopMap, StopPhoto, useData } from './components.jsx';
import { cities, levels } from './filters.js';
import { Account } from './Account.jsx';
import { Forecast } from './Forecast.jsx';
import { walkingDirections } from './maps.js';
import { stopsWithMedia } from './stop-media.js';

function Home() {
  const navigate = useNavigate();
  const { data, loading, error } = useData(() => api.listRoutes(), [], []);
  const featured = ['kyiv', 'lviv', 'odesa']
    .map((city) => data?.find((route) => route.city === city)).filter(Boolean);

  function search(event) {
    event.preventDefault();
    const params = new URLSearchParams(new FormData(event.currentTarget));
    navigate(`/routes?${params}`);
  }

  return <>
    <section className="hero">
      <div className="hero-copy">
        <h1>Куди підемо сьогодні?</h1>
        <p>Знайдіть прогулянку містом на свій темп. Перегляньте зупинки та збережіть маршрут на потім.</p>
        <Link className="button" to="/routes">Переглянути маршрути</Link>
      </div>
      <figure className="hero-photo">
        <img src="/images/podil.webp" alt="Андріївський узвіз у Києві" width="800" height="460" />
        <figcaption>Андріївський узвіз, Київ</figcaption>
      </figure>
    </section>
    <section className="search-panel" aria-label="Вибір прогулянки">
      <Filters params={new URLSearchParams()} onSubmit={search} />
    </section>
    <section className="featured">
      <div className="section-heading"><h2>Рекомендовані прогулянки</h2><Link to="/routes">Усі маршрути</Link></div>
      {loading && <Notice>Завантаження маршрутів…</Notice>}
      {error && <Notice error>{error}</Notice>}
      <RouteGrid routes={featured} />
    </section>
  </>;
}

function Catalog({ initialRoutes, initialError }) {
  const [params, setParams] = useSearchParams();
  const { data, loading, error } = useData(() => api.listRoutes(params), [params], initialRoutes ?? null, initialError);

  function update(event) {
    event.preventDefault();
    const form = event.currentTarget.form ?? event.currentTarget;
    const values = new URLSearchParams([...new FormData(form)].filter(([, value]) => value));
    setParams(values, { replace: true });
  }

  return <>
    <header className="page-heading"><h1>Каталог маршрутів</h1><p>Підберіть прогулянку за містом, часом і складністю.</p></header>
    <section className="search-panel" aria-label="Фільтри каталогу">
      <Filters search params={params} onChange={update} onSubmit={update} onReset={(event) => {
        event.preventDefault();
        setParams({}, { replace: true });
      }} />
    </section>
    {error ? <Notice error>{error}</Notice> : (
      <p className="results" role="status">{loading ? 'Завантаження…' : `Знайдено маршрутів: ${data?.length ?? 0}`}</p>
    )}
    {data?.length ? <RouteGrid routes={data} /> : !loading && !error && <Notice>Маршрутів не знайдено. Змініть параметри пошуку.</Notice>}
  </>;
}

function Comments({ id, user }) {
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const { data, error, loading } = useData(() => api.listComments(id), [id, revision], []);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const text = new FormData(form).get('comment').trim();

    if (text.length < 3) {
      setMessage('Введіть щонайменше три символи.');
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      await api.addComment(id, text);
      form.reset();
      setRevision((value) => value + 1);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel">
    <h2>Коментарі</h2>
    {error && <Notice error>{error}</Notice>}
    {loading ? <p>Завантаження…</p> : <>
      {data?.length ? <ul className="comments">
        {data.map((comment) => <li key={comment.id}><strong>{comment.author}</strong><p>{comment.text}</p></li>)}
      </ul> : !error && <p>Коментарів поки немає.</p>}
    </>}
    {user ? <form className="stacked-form" onSubmit={submit}>
      <label>Ваш коментар<textarea name="comment" rows="3" minLength="3" maxLength="500" required /></label>
      <button className="button" disabled={busy}>Додати коментар</button>
      {message && <Notice error>{message}</Notice>}
    </form> : <Link to="/account" state={{ returnTo: `/routes/${id}` }}>Увійдіть, щоб залишити коментар</Link>}
  </section>;
}

function Favorite({ id, user, ready, initialSaved }) {
  const [saved, setSaved] = useState(initialSaved ?? null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    if (user) {
      api.listFavorites().then((ids) => {
        if (active) setSaved(ids.includes(id));
      }).catch((error) => {
        if (active) setMessage(error.message);
      });
    }
    return () => { active = false; };
  }, [id, user]);

  async function toggle() {
    setBusy(true);
    setMessage('');
    try {
      await api.setFavorite(id, !saved);
      setSaved(!saved);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return null;
  if (!user) return <Link className="button secondary" to="/account" state={{ returnTo: `/routes/${id}` }}>Зберегти маршрут</Link>;

  return <div>
    <button className="button secondary" aria-pressed={saved === true} disabled={busy || saved === null} onClick={toggle}>
      {saved ? 'Прибрати з обраного' : 'Зберегти маршрут'}
    </button>
    {message && <Notice error>{message}</Notice>}
  </div>;
}

function Detail({ id, user, ready, initialRoute, initialSaved, knownMissing }) {
  const { data: route, loading, error } = useData(() => api.getRoute(id), [id], initialRoute ?? null);
  if (!route && loading && !knownMissing) return <Notice>Завантаження маршруту…</Notice>;
  if (error) return <Notice error>{error}</Notice>;
  if (!route) return <Missing>Маршрут не знайдено</Missing>;

  const stops = stopsWithMedia(route);
  const hasElevation = route.ascent != null;
  return <article className="detail">
    <Link className="back-link" to="/routes">До каталогу</Link>
    <header className="page-heading">
      <p className="meta">{cities[route.city]}</p>
      <h1>{route.title}</h1>
      <p>{route.description}</p>
      <ul className="route-facts" aria-label="Основні характеристики маршруту">
        <li><strong>{route.minutes} хв</strong>Час із зупинками</li>
        <li><strong>≈ {route.distance.toLocaleString('uk')} км</strong>Відстань</li>
        {hasElevation && <>
          <li><strong>≈ {route.ascent} м</strong>Набір висоти</li>
          <li><strong>≈ {route.descent} м</strong>Спуск</li>
        </>}
        <li><strong>{levels[route.level]}</strong>Складність</li>
      </ul>
      <div className="actions">
        <a className="button" href={walkingDirections(route)} target="_blank" rel="noopener noreferrer">
          Відкрити в Google Картах
        </a>
        <Favorite key={user?.id ?? "guest"} id={id} user={user} ready={ready} initialSaved={initialSaved} />
      </div>
    </header>
    <div className="detail-intro">
      <img className="detail-photo" src={route.image} alt={route.alt} width="640" height="390" />
      <section className="panel">
        <h2>Про маршрут</h2>
        <table>
          <caption className="sr-only">Характеристики маршруту</caption>
          <tbody>
            <tr><th scope="row">Місто</th><td>{cities[route.city]}</td></tr>
            <tr><th scope="row">Відстань</th><td>{route.distance.toLocaleString('uk')} км</td></tr>
            <tr><th scope="row">Набір висоти</th><td>{hasElevation ? `≈ ${route.ascent} м` : 'Немає даних'}</td></tr>
            <tr><th scope="row">Спуск</th><td>{hasElevation ? `≈ ${route.descent} м` : 'Немає даних'}</td></tr>
            <tr><th scope="row">Час</th><td>{route.minutes} хв</td></tr>
            <tr><th scope="row">Складність</th><td>{levels[route.level]}</td></tr>
          </tbody>
        </table>
        {hasElevation && <p className="elevation-note">Набір і спуск — сумарні зміни висоти на всіх ділянках маршруту.</p>}
      </section>
    </div>
    <section className="panel">
      <h2>Зупинки</h2>
      <StopMap stops={stops} />
      <ol className="stops">
        {stops.map((stop, index) => (
          <li key={index} id={`stop-${index + 1}`}>
            <div className="stop-detail">
              {stop.photo && <StopPhoto photo={stop.photo} alt={stop.alt} />}
              <div className="stop-copy">
                <strong>{stop.name}</strong>
                <p>{stop.description}</p>
                {stop.source && <a href={stop.source} target="_blank" rel="noopener noreferrer">Більше про місце</a>}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
    <Forecast key={route.city} routeCity={route.city} />
    <Comments id={id} user={user} />
  </article>;
}

function DetailPage(props) {
  const { id } = useParams();
  const matchingPage = props.initialData?.routeId === id;
  return <Detail key={id} id={id} user={props.user} ready={props.ready}
    initialRoute={matchingPage ? props.initialData.route : null}
    initialSaved={matchingPage ? props.initialData.favoriteIds?.includes(id) : undefined}
    knownMissing={matchingPage && props.initialData.route === null} />;
}

function Missing({ children }) {
  return <section className="panel"><h1>{children}</h1><Link to="/routes">Перейти до каталогу</Link></section>;
}

export function App({ initialData }) {
  const [user, setUser] = useState(initialData?.user ?? null);
  const [ready, setReady] = useState(Boolean(initialData));
  const [error, setError] = useState('');
  const { pathname } = useLocation();

  useEffect(() => {
    let active = true;
    api.me().then((account) => {
      if (active) setUser(account);
    }).catch((error) => {
      if (active) setError(error.message);
    }).finally(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return <>
    <a className="skip-link" href="#main">До основного вмісту</a>
    <header className="site-header">
      <div className="shell header-inner">
        <Link className="brand" to="/"><span aria-hidden="true" className="brand-mark" /> WalkPlan</Link>
        <nav aria-label="Основна навігація">
          <NavLink to="/" end>Головна</NavLink>
          <NavLink to="/routes">Каталог</NavLink>
          <NavLink to="/account">Мій кабінет</NavLink>
        </nav>
      </div>
    </header>
    <main className="shell" id="main">
      {error && <Notice error>{error}</Notice>}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/routes" element={<Catalog initialRoutes={initialData?.routes} initialError={initialData?.catalogError} />} />
        <Route path="/routes/:id" element={<DetailPage user={user} ready={ready} initialData={initialData} />} />
        <Route path="/account" element={<Account user={user} ready={ready} setUser={setUser} />} />
        <Route path="*" element={<Missing>Сторінку не знайдено</Missing>} />
      </Routes>
    </main>
    <footer className="site-footer">
      <div className="shell footer-inner"><span>WalkPlan · Міські прогулянки</span>
      </div>
    </footer>
  </>;
}

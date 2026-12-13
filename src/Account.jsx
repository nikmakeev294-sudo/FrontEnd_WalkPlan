import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { Notice, RouteGrid, useData } from './components.jsx';
import { cities, levels } from './filters.js';

function SignIn({ setUser }) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));

    if (register && fields.name.trim().length < 2) {
      setError('Введіть ім’я з двох або більше символів.');
      return;
    }

    setError('');
    setBusy(true);
    try {
      setUser(await api.signIn(fields, register));
      if (/^\/routes\/[\w-]+$/.test(state?.returnTo ?? '')) navigate(state.returnTo);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel account-form">
    <h2>{register ? 'Реєстрація' : 'Вхід'}</h2>
    <form className="stacked-form" onSubmit={submit}>
      {register && <label>Ім’я<input name="name" autoComplete="name" required minLength="2" maxLength="50" /></label>}
      <label>Електронна пошта<input name="email" type="email" autoComplete="email" placeholder="name@example.com" required /></label>
      <label>Пароль<input name="password" type="password" minLength="8" maxLength="128" autoComplete={register ? 'new-password' : 'current-password'} required /></label>
      {error && <Notice error>{error}</Notice>}
      <button className="button" disabled={busy}>{register ? 'Зареєструватися' : 'Увійти'}</button>
    </form>
    <button className="text-button" type="button" disabled={busy} onClick={() => {
      setRegister(!register);
      setError('');
    }}>{register ? 'Уже є обліковий запис' : 'Створити обліковий запис'}</button>
  </section>;
}

function SavedRoutes({ user }) {
  const { data, error, loading } = useData(async () => {
    const [routes, ids] = await Promise.all([api.listRoutes(), api.listFavorites()]);
    return routes.filter((route) => ids.includes(route.id));
  }, [user], []);

  return <section>
    <h2>Збережені маршрути</h2>
    {error && <Notice error>{error}</Notice>}
    {loading && <Notice>Завантаження…</Notice>}
    {data?.length ? <RouteGrid routes={data} /> : !loading && !error && (
      <div className="panel"><p>У вас поки немає збережених маршрутів.</p><Link to="/routes">Відкрити каталог</Link></div>
    )}
  </section>;
}

function Admin({ user }) {
  const [revision, setRevision] = useState(0);
  const { data, error, loading } = useData(() => api.listRoutes(), [user, revision], []);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  async function changeRoute(action, success) {
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      await action();
      setSelected(null);
      setRevision((value) => value + 1);
      setMessage(success);
    } catch (error) {
      setFailed(true);
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const stops = [1, 2, 3].map((i) => [
      values.get(`stop-${i}`).trim(),
      values.get(`description-${i}`).trim(),
      values.get(`map-point-${i}`).trim(),
    ]);
    const title = values.get('title').trim();
    const description = values.get('description').trim();

    if (!title || !description || stops.some(([name, note]) => !name || !note)) {
      setFailed(true);
      setMessage('Заповніть назву, опис і всі три зупинки.');
      return;
    }

    const fields = {
      title, description, stops,
      city: values.get('city'),
      level: values.get('level'),
      minutes: Number(values.get('minutes')),
      distance: Number(values.get('distance')),
      ascent: values.get('ascent') === '' ? null : Number(values.get('ascent')),
      descent: values.get('descent') === '' ? null : Number(values.get('descent')),
    };

    void changeRoute(async () => {
      await api.saveRoute(selected?.id, fields);
      form.reset();
    }, 'Маршрут збережено.');
  }

  return <section className="panel">
    <h2>Керування маршрутами</h2>
    {error && <Notice error>{error}</Notice>}
    {loading && <Notice>Завантаження маршрутів…</Notice>}
    <ul className="admin-list">{data?.map((route) => (
      <li key={route.id}><Link to={`/routes/${route.id}`}>{route.title}</Link>
        <button className="text-button" disabled={busy} onClick={() => setSelected(route)}>Редагувати</button>
        <button className="text-button danger" disabled={busy} onClick={() => {
          if (window.confirm(`Видалити «${route.title}»?`)) {
            void changeRoute(() => api.deleteRoute(route.id), 'Маршрут видалено.');
          }
        }}>Видалити</button>
      </li>
    ))}</ul>

    <form className="stacked-form" key={selected?.id ?? 'new'} onSubmit={save}>
      <h3>{selected ? 'Редагування маршруту' : 'Новий маршрут'}</h3>
      <label>Назва<input name="title" defaultValue={selected?.title} required maxLength="80" /></label>
      <div className="form-row">
        <label>Місто<select name="city" defaultValue={selected?.city}>
          {Object.entries(cities).map(([key, city]) => <option key={key} value={key}>{city}</option>)}
        </select></label>
        <label>Складність<select name="level" defaultValue={selected?.level}>
          {Object.entries(levels).map(([key, level]) => <option key={key} value={key}>{level}</option>)}
        </select></label>
      </div>
      <div className="form-row">
        <label>Час, хв<input name="minutes" type="number" min="1" max="600" defaultValue={selected?.minutes} required /></label>
        <label>Відстань, км<input name="distance" type="number" min="0.1" max="100" step="0.1" defaultValue={selected?.distance} required /></label>
      </div>
      <div className="form-row">
        <label>Набір висоти, м<input name="ascent" type="number" min="0" max="10000" defaultValue={selected?.ascent ?? ''} /></label>
        <label>Спуск, м<input name="descent" type="number" min="0" max="10000" defaultValue={selected?.descent ?? ''} /></label>
      </div>
      <p className="elevation-note">Вкажіть обидва значення або залиште обидва поля порожніми.</p>
      <label>Опис<textarea name="description" defaultValue={selected?.description} required maxLength="500" /></label>
      {[1, 2, 3].map((i) => (
        <fieldset className="stacked-form stop-fields" key={i}>
          <legend>Зупинка {i}</legend>
          <label>Назва зупинки {i}<input name={`stop-${i}`} defaultValue={selected?.stops[i - 1][0]} required maxLength="80" /></label>
          <label>Опис зупинки {i}<textarea name={`description-${i}`} defaultValue={selected?.stops[i - 1][1]} required maxLength="200" rows="2" /></label>
          <label>Точка на карті {i}<input name={`map-point-${i}`} defaultValue={selected?.stops[i - 1][2]} maxLength="95" placeholder="Точна адреса або широта, довгота" /></label>
        </fieldset>
      ))}
      <div className="actions">
        <button className="button" disabled={busy}>Зберегти</button>
        {selected && <button className="button secondary" type="button" disabled={busy} onClick={() => setSelected(null)}>Скасувати</button>}
      </div>
      {message && <Notice error={failed}>{message}</Notice>}
    </form>
  </section>;
}

export function Account({ user, ready, setUser }) {
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState('');

  async function signOut() {
    setError('');
    try {
      await api.signOut();
      setUser(null);
      setAdmin(false);
    } catch (error) {
      setError(error.message);
    }
  }

  return <>
    <header className="page-heading">
      <h1>Мій кабінет</h1>
      {user && <div className="actions"><p>{user.name} · {user.email}</p><button className="button secondary" onClick={signOut}>Вийти</button></div>}
    </header>
    {error && <Notice error>{error}</Notice>}
    {!ready ? <Notice>Завантаження…</Notice> : !user ? <SignIn setUser={setUser} /> : <>
      {user.role === 'admin' && <div className="actions account-tabs">
        <button className={admin ? 'button secondary' : 'button'} onClick={() => setAdmin(false)}>Обране</button>
        <button className={admin ? 'button' : 'button secondary'} onClick={() => setAdmin(true)}>Керування каталогом</button>
      </div>}
      {admin && user.role === 'admin' ? <Admin user={user} /> : <SavedRoutes user={user} />}
    </>}
  </>;
}

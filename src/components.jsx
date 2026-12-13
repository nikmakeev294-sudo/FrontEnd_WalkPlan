import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cities, levels } from './filters.js';

export function useData(load, dependencies, initial = null, initialError = '') {
  const [state, setState] = useState({ data: initial, error: initialError, loading: initial === null && !initialError });
  useEffect(() => {
    let active = true;

    setState((previous) => ({ ...previous, error: '', loading: true }));
    load()
      .then((data) => {
        if (active) setState({ data, error: '', loading: false });
      })
      .catch((error) => {
        if (active) setState({ data: null, error: error.message, loading: false });
      });

    return () => { active = false; };
  }, dependencies);
  return state;
}

export function Notice({ children, error = false }) {
  return <p className={error ? 'notice error' : 'notice'} role={error ? 'alert' : 'status'}>{children}</p>;
}

export function Filters({ params, onSubmit, onChange, onReset, search = false }) {
  const field = (name) => ({ [search ? 'value' : 'defaultValue']: params.get(name) ?? '', ...(search && { onChange }) });
  return (
    <form id="filters" onSubmit={onSubmit} onReset={onReset} role="search" aria-label="Пошук маршрутів">
      {search && <label>Назва<input name="q" type="search" maxLength="120" {...field('q')} placeholder="Наприклад, Поділ" /></label>}
      <label>Місто
        <select name="city" {...field('city')}>
          <option value="">Усі міста</option>
          {Object.entries(cities).map(([key, city]) => <option key={key} value={key}>{city}</option>)}
        </select>
      </label>
      <label>Тривалість
        <select name="minutes" {...field('minutes')}>
          <option value="">Будь-яка</option>
          <option value="45">До 45 хв</option>
          <option value="60">До 60 хв</option>
          <option value="90">До 90 хв</option>
          <option value="120">До 120 хв</option>
          <option value="150">До 150 хв</option>
        </select>
      </label>
      <label>Складність
        <select name="level" {...field('level')}>
          <option value="">Будь-яка</option>
          {Object.entries(levels).map(([key, level]) => <option key={key} value={key}>{level}</option>)}
        </select>
      </label>
      {search ? <button className="button secondary" type="reset">Скинути</button> : <button className="button">Знайти маршрут</button>}
    </form>
  );
}

export function RouteGrid({ routes }) {
  return <div className="route-grid">
    {routes.map((route) => (
      <article key={route.id} className="card">
        <Link className="card-link" to={`/routes/${route.id}`}>
          <img src={route.image} alt={route.alt} width="520" height="300" loading="lazy" />
          <div className="card-body">
            <p className="meta">{cities[route.city]} · {route.minutes} хв · {levels[route.level]}</p>
            <h3>{route.title}</h3>
            {route.ascent != null &&
              <p className="route-elevation">Набір ≈ {route.ascent} м · Спуск ≈ {route.descent} м</p>}
            <p>{route.description}</p>
          </div>
        </Link>
      </article>
    ))}
  </div>;
}

export function StopPhoto({ photo, alt = '' }) {
  if (photo) {
    return <img className="stop-photo" src={photo} alt={alt} width="84" height="84" loading="lazy" />;
  }

  return <span className="stop-photo stop-photo-placeholder" aria-hidden="true" />;
}

export function StopMap({ stops }) {
  const allHavePhotos = stops.every((stop) => stop.photo);
  return (
    <figure className="stop-map">
      <div className="stop-map-track">
        {stops.map((stop, index) => (
          <a className="stop-map-node" key={index} href={`#stop-${index + 1}`}>
            <StopPhoto photo={stop.photo} />
            <span>{stop.name}</span>
          </a>
        ))}
      </div>
      <figcaption>
        {allHavePhotos ? 'Натисніть на фото, щоб перейти до опису зупинки.'
          : 'Виберіть зупинку, щоб перейти до її опису.'}
      </figcaption>
    </figure>
  );
}

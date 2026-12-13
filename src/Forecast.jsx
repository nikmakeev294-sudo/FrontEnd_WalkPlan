import React, { useEffect, useState } from 'react';
import { Notice } from './components.jsx';
import { cities } from './filters.js';
import { loadForecast } from './weather.js';

const dateFormat = new Intl.DateTimeFormat('uk-UA', {
  weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
});

function temperature(value) {
  const rounded = Math.round(value);
  return `${rounded > 0 ? '+' : ''}${rounded} °C`;
}

function DayCard({ day }) {
  return <li>
    <time dateTime={day.date}>{dateFormat.format(new Date(day.date))}</time>
    <strong>{temperature(day.min)} / {temperature(day.max)}</strong>
    <div>{day.description}</div>
    {Number.isFinite(day.precipitation) && <div>Опади: {day.precipitation}%</div>}
  </li>;
}

export function Forecast({ routeCity }) {
  const [city, setCity] = useState(routeCity);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ loading: true, days: [], error: '' });

  useEffect(() => {
    const controller = new AbortController();
    const deadline = AbortSignal.timeout(8000);
    const signal = AbortSignal.any([controller.signal, deadline]);

    loadForecast(city, signal).then((days) => {
      if (!controller.signal.aborted) setState({ loading: false, days, error: '' });
    }).catch((error) => {
      if (controller.signal.aborted) return;
      const message = deadline.aborted ? 'Запит тривав надто довго.'
        : error instanceof TypeError ? 'Не вдалося підключитися до сервісу погоди.'
        : error.message;
      setState({ loading: false, days: [], error: message });
    });

    return () => controller.abort();
  }, [city, revision]);

  function update(nextCity) {
    if (state.loading) return;
    setState({ loading: true, days: [], error: '' });
    setCity(nextCity);
    setRevision((value) => value + 1);
  }

  return <section className="panel" aria-label="Прогноз погоди">
    <h2>Погода на п’ять днів</h2>
    <div className="actions forecast-controls">
      <label>Місто прогнозу
        <select value={city} disabled={state.loading} onChange={(event) => update(event.target.value)}>
          {Object.entries(cities).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <button className="button secondary" type="button" disabled={state.loading} onClick={() => update(city)}>
        {state.error ? 'Спробувати ще раз' : 'Оновити прогноз'}
      </button>
    </div>
    {state.loading && <Notice>Завантаження прогнозу…</Notice>}
    {state.error && <Notice error>{state.error}</Notice>}
    {state.days.length > 0 && <ul className="forecast">
      {state.days.map((day) => <DayCard key={day.date} day={day} />)}
    </ul>}
    <p className="forecast-credit">Дані прогнозу: <a href="https://open-meteo.com/">Open-Meteo</a></p>
  </section>;
}

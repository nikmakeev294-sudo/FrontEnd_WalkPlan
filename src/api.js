async function request(path, method = 'GET', data, { missingIsNull = false } = {}) {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: data ? { 'Content-Type': 'application/json' } : {},
    body: data ? JSON.stringify(data) : undefined,
  });

  if (response.status === 204 || (missingIsNull && response.status === 404)) return null;
  const isJson = response.headers.get('content-type')?.includes('application/json');
  const result = isJson ? await response.json() : null;
  if (!response.ok || !isJson) {
    throw new Error(result?.message || 'Не вдалося отримати відповідь сервера.');
  }
  return result;
}

export const api = {
  listRoutes: (params = new URLSearchParams()) => request(`/routes?${params}`),
  getRoute: (id) => request(`/routes/${encodeURIComponent(id)}`, 'GET', undefined, { missingIsNull: true }),
  me: () => request('/auth/me'),
  signIn: (fields, register) => request(register ? '/auth/register' : '/auth/login', 'POST', fields),
  signOut: () => request('/auth/logout', 'POST'),
  listFavorites: () => request('/favorites'),
  setFavorite: (id, saved) => request(`/favorites/${encodeURIComponent(id)}`, saved ? 'PUT' : 'DELETE'),
  listComments: (id) => request(`/routes/${encodeURIComponent(id)}/comments`),
  addComment: (id, text) => request(`/routes/${encodeURIComponent(id)}/comments`, 'POST', { text }),
  saveRoute: (id, fields) => id
    ? request(`/routes/${encodeURIComponent(id)}`, 'PATCH', fields)
    : request('/routes', 'POST', fields),
  deleteRoute: (id) => request(`/routes/${encodeURIComponent(id)}`, 'DELETE'),
};

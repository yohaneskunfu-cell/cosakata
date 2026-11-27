import { api } from '../../services/api';

export const friendService = {
  list: (jwt) => api('/api/friends', { jwt }),
  add: (jwt, username) => api('/api/friends', {
    method: 'POST',
    body: { username },
    jwt,
  }),
  respond: (jwt, id, action) => api(`/api/friends/${encodeURIComponent(id)}/${action}`, {
    method: 'POST',
    jwt,
  }),
  remove: (jwt, id) => api(`/api/friends/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    jwt,
  }),
};

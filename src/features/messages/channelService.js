import { api } from '../../services/api';

export const channelService = {
  list: (jwt) => api('/api/channel/messages', { jwt }),
  create: (jwt, text) => api('/api/channel/messages', {
    method: 'POST',
    body: { text },
    jwt,
  }),
  update: (jwt, id, text) => api(`/api/channel/messages/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: { text },
    jwt,
  }),
  remove: (jwt, id) => api(`/api/channel/messages/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    jwt,
  }),
};

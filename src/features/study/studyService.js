import { api } from '../../services/api';

export const studyService = {
  listVocab: (jwt, category = '') => api(`/api/vocab${category ? `?category=${encodeURIComponent(category)}` : ''}`, { jwt }),
  listShares: (jwt, friendId) => api(`/api/study/shares?with=${encodeURIComponent(friendId)}`, { jwt }),
  sendShare: (jwt, toUserId, kind, payload) => api('/api/study/shares', {
    method: 'POST',
    body: { toUserId, kind, payload },
    jwt,
  }),
  removeShare: (jwt, id) => api(`/api/study/shares/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    jwt,
  }),
};

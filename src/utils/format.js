export const nowText = () => new Date().toLocaleTimeString() + ' - ' + new Date().toLocaleDateString();

export const fmtTime = (t) => new Date(t).toLocaleString('id-ID', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

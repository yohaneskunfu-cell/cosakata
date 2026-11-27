export const displayName = (u) => u?.name || u?.nama || u?.username || 'Siswa';

export const roleLabel = (role) => role === 'admin' ? 'Admin' : role === 'guru' ? 'Guru' : 'Siswa';

export const friendSubtitle = (u) => {
  if (u?.isBN) return `Siswa BN${u.teacherName ? ` • ${u.teacherName}` : ''}`;
  return 'Siswa mandiri';
};

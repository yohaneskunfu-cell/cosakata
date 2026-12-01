import { useCallback, useEffect, useRef, useState } from 'react';
import { friendService } from './friendService';

const emptyData = () => ({
  totalStudents: 0,
  totalUsers: 0,
  students: [],
  friends: [],
  incoming: [],
  outgoing: [],
});

export function useFriends({ jwt, isStudent, enabled = true, onChanged }) {
  const [data, setData] = useState(emptyData);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const busyRef = useRef(false);

  const reload = useCallback(async (silent = false) => {
    if (!jwt || !isStudent || !enabled) {
      setData(emptyData());
      return;
    }
    if (!silent) setLoading(true);
    const result = await friendService.list(jwt);
    if (result?.ok && result.data) {
      setData(result.data);
      if (!silent) setError('');
    } else if (result?.status && !result.ok) {
      setError(result.data?.error || 'Gagal memuat daftar teman.');
    }
    if (!silent) setLoading(false);
  }, [jwt, isStudent, enabled]);

  useEffect(() => {
    reload();
  }, [reload]);

  const run = async (task, successMessage) => {
    if (busyRef.current || !jwt) return null;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await task();
      if (!result?.ok) {
        setError(result?.data?.error || 'Gagal memproses permintaan teman.');
        return result;
      }
      setError(typeof successMessage === 'function' ? successMessage(result) : successMessage);
      await reload(true);
      onChanged?.();
      return result;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const addFriend = (username) => {
    const clean = String(username || '').trim();
    if (!clean) {
      setError('Username teman diperlukan.');
      return Promise.resolve(null);
    }
    return run(
      () => friendService.add(jwt, clean),
      (result) => result?.data?.accepted
        ? 'Permintaan langsung disetujui. Kalian sudah bisa chat.'
        : 'Permintaan teman terkirim. Tunggu konfirmasi dari temanmu.',
    );
  };

  const respond = (id, action) => run(
    () => friendService.respond(jwt, id, action),
    action === 'accept' ? 'Permintaan teman diterima. Kalian sudah bisa chat.' : 'Permintaan teman ditolak.',
  );

  const remove = (id) => run(
    () => friendService.remove(jwt, id),
    'Pertemanan dihapus.',
  );

  return { data, loading, busy, error, reload, addFriend, respond, remove, setError };
}

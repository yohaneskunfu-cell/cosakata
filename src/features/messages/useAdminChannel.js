import { useCallback, useEffect, useRef, useState } from 'react';
import { channelService } from './channelService';

export function useAdminChannel({ jwt, enabled }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [input, setInput] = useState('');
  const [editing, setEditing] = useState(null);
  const endRef = useRef(null);

  const reload = useCallback(async (silent = false) => {
    if (!jwt || !enabled) {
      setMessages([]);
      return;
    }
    if (!silent) setLoading(true);
    const result = await channelService.list(jwt);
    if (result?.ok && Array.isArray(result.data)) {
      setMessages(result.data);
      if (!silent) setError('');
    } else if (result?.status && !result.ok) {
      setError(result.data?.error || 'Gagal memuat pengumuman.');
    }
    if (!silent) setLoading(false);
  }, [jwt, enabled]);

  useEffect(() => {
    reload();
    if (!jwt || !enabled) return undefined;
    const timer = setInterval(() => reload(true), 6000);
    return () => clearInterval(timer);
  }, [reload, jwt, enabled]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const send = async (e) => {
    e?.preventDefault?.();
    const text = input.trim();
    if (!text || busy || !jwt) return;
    setBusy(true);
    setError('');
    const result = await channelService.create(jwt, text);
    setBusy(false);
    if (!result?.ok) {
      setError(result?.data?.error || 'Gagal mengirim pengumuman.');
      return;
    }
    setInput('');
    setMessages(prev => [...prev, { ...result.data, canEdit: true }]);
  };

  const saveEdit = async (id) => {
    const text = String(editing?.text || '').trim();
    if (!text || busy || !jwt) return;
    setBusy(true);
    const result = await channelService.update(jwt, id, text);
    setBusy(false);
    if (!result?.ok) {
      setError(result?.data?.error || 'Gagal mengubah pengumuman.');
      return;
    }
    setMessages(prev => prev.map(m => m.id === id ? result.data : m));
    setEditing(null);
  };

  const remove = async (id) => {
    if (busy || !jwt || !confirm('Hapus pengumuman ini?')) return;
    setBusy(true);
    const result = await channelService.remove(jwt, id);
    setBusy(false);
    if (!result?.ok) {
      setError(result?.data?.error || 'Gagal menghapus pengumuman.');
      return;
    }
    setMessages(prev => prev.filter(m => m.id !== id));
  };

  return {
    messages, loading, busy, error, input, setInput, editing, setEditing,
    send, saveEdit, remove, reload, endRef,
  };
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { studyService } from './studyService';

const shuffle = (items) => [...items].sort(() => Math.random() - 0.5);

export function useStudyTogether({ jwt, friend, onSent }) {
  const [tab, setTab] = useState('vocab');
  const [category, setCategory] = useState('');
  const [vocab, setVocab] = useState([]);
  const [shares, setShares] = useState([]);
  const [selected, setSelected] = useState(null);
  const [quizCount, setQuizCount] = useState(3);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const categories = useMemo(() => {
    const map = new Map();
    for (const item of vocab) {
      const key = item.categoryKey || 'lainnya';
      if (!map.has(key)) map.set(key, { key, name: item.categoryName || key, words: [] });
      map.get(key).words.push(item);
    }
    return [...map.values()];
  }, [vocab]);

  const categoryWords = useMemo(
    () => (category ? categories.find(c => c.key === category)?.words || [] : vocab),
    [categories, category, vocab],
  );

  const reload = useCallback(async () => {
    if (!jwt || !friend?.id) return;
    setLoading(true);
    const [vocabResult, sharesResult] = await Promise.all([
      studyService.listVocab(jwt),
      studyService.listShares(jwt, friend.id),
    ]);
    if (vocabResult?.ok && Array.isArray(vocabResult.data)) {
      setVocab(vocabResult.data);
      setCategory(prev => prev || vocabResult.data[0]?.categoryKey || '');
    }
    if (sharesResult?.ok && Array.isArray(sharesResult.data)) setShares(sharesResult.data);
    else if (sharesResult?.status && !sharesResult.ok) setError(sharesResult.data?.error || 'Gagal memuat kiriman.');
    setLoading(false);
  }, [jwt, friend?.id]);

  useEffect(() => {
    reload();
  }, [reload]);

  const send = async (kind, payload, successMessage) => {
    if (!jwt || !friend?.id || busy) return;
    setBusy(true);
    setError('');
    const result = await studyService.sendShare(jwt, friend.id, kind, payload);
    setBusy(false);
    if (!result?.ok) {
      setError(result?.data?.error || 'Gagal mengirim kiriman belajar.');
      return;
    }
    setShares(prev => [...prev, result.data]);
    setError(successMessage);
    onSent?.(result.data);
  };

  const sendVocabCard = () => {
    if (!selected) return setError('Pilih satu kartu kosakata dulu.');
    send('vocab', {
      vocabId: selected.id,
      category: selected.categoryName || selected.categoryKey,
      english: selected.english,
      indonesian: selected.indonesian,
      emoji: selected.emoji || '📘',
    }, `Kartu "${selected.english}" berhasil dikirim.`);
  };

  const sendQuizChallenge = () => {
    if (categoryWords.length < 2) return setError('Kategori ini belum punya cukup kosakata untuk kuis.');
    const count = Math.min(Math.max(Number(quizCount) || 3, 2), 5);
    const pool = vocab.map(v => v.indonesian).filter(Boolean);
    const questions = shuffle(categoryWords).slice(0, count).map((word) => {
      const wrong = shuffle([...new Set(pool.filter(v => v && v !== word.indonesian))]).slice(0, 3);
      const options = shuffle([word.indonesian, ...wrong]);
      return { question: word.english, answer: word.indonesian, options };
    });
    const categoryName = categories.find(c => c.key === category)?.name || 'Kosakata';
    send('quiz', {
      title: `Tantangan ${categoryName}`,
      category,
      questions,
    }, `Tantangan kuis "${categoryName}" berhasil dikirim.`);
  };

  const removeShare = async (id) => {
    if (!jwt || busy) return;
    setBusy(true);
    const result = await studyService.removeShare(jwt, id);
    setBusy(false);
    if (!result?.ok) return setError(result?.data?.error || 'Gagal menghapus kiriman.');
    setShares(prev => prev.filter(s => s.id !== id));
  };

  return {
    tab, setTab, category, setCategory, categories, categoryWords, selected, setSelected,
    quizCount, setQuizCount, vocab, shares, loading, busy, error, setError,
    sendVocabCard, sendQuizChallenge, removeShare, reload,
  };
}

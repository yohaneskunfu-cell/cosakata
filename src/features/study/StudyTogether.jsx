import {
  BookOpen, Check, ClipboardList, Loader2, Send, Trash2, X,
} from 'lucide-react';
import { fmtTime } from '../../utils/format';

const tabButton = (active, theme, focusRing) => `px-3 py-2 rounded-xl text-xs font-semibold transition ${focusRing} ${active ? theme.btnPrimary : theme.btnSecondary}`;

export default function StudyTogether({
  theme, fieldCls, focusRing, friend, study, currentUserId, onClose,
}) {
  const {
    tab, setTab, category, setCategory, categories, categoryWords, selected, setSelected,
    quizCount, setQuizCount, shares, loading, busy, error, setError,
    sendVocabCard, sendQuizChallenge, removeShare,
  } = study;
  const name = friend?.name || friend?.nama || friend?.username || 'teman';
  const button = `${focusRing} px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50`;
  const isSuccess = /berhasil/.test(error || '');

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={`Belajar Bersama dengan ${name}`}>
      <button className="absolute inset-0 bg-black/50 backdrop-blur-sm cursor-default" aria-label="Tutup" onClick={onClose} />
      <div className={`relative w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-[24px] border ${theme.cardStatic} anim-fade-up flex flex-col`}>
        <div className={`px-5 py-4 border-b ${theme.line} flex items-start justify-between gap-3`}>
          <div className="min-w-0">
            <p className={`text-[11px] font-semibold tracking-[0.16em] uppercase ${theme.accentText}`}>Belajar Bersama</p>
            <h3 className={`text-lg font-bold ${theme.titleText}`}>Kirim materi ke {name}</h3>
            <p className={`text-xs mt-1 ${theme.subText}`}>Pilih kartu kosakata atau buat tantangan kuis singkat dari database kosakata.</p>
          </div>
          <button onClick={onClose} className={`p-2 rounded-xl shrink-0 ${theme.btnSecondary} ${focusRing}`} aria-label="Tutup"><X className="w-4 h-4" /></button>
        </div>

        <div className={`px-5 py-3 border-b ${theme.line} flex gap-2 overflow-x-auto`}>
          <button className={tabButton(tab === 'vocab', theme, focusRing)} onClick={() => { setTab('vocab'); setError(''); }}><BookOpen className="w-4 h-4 inline mr-1" /> Kartu Kosakata</button>
          <button className={tabButton(tab === 'quiz', theme, focusRing)} onClick={() => { setTab('quiz'); setError(''); }}><ClipboardList className="w-4 h-4 inline mr-1" /> Mini Quiz</button>
          <button className={tabButton(tab === 'history', theme, focusRing)} onClick={() => { setTab('history'); setError(''); }}>Riwayat ({shares.length})</button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className={`p-3 rounded-xl border text-xs font-medium ${isSuccess ? theme.chip : theme.badBox}`} role="status">{error}</div>
          )}
          {loading && <p className={`text-sm ${theme.subText}`}>Memuat kosakata...</p>}

          {tab === 'vocab' && (
            <>
              <select value={category} onChange={(e) => { setCategory(e.target.value); setSelected(null); }} className={fieldCls} aria-label="Kategori kosakata">
                {categories.length === 0 && <option value="">Belum ada kosakata</option>}
                {categories.map(c => <option key={c.key} value={c.key}>{c.name}</option>)}
              </select>
              <div className="vocab-grid">
                {categoryWords.map((word) => (
                  <button
                    key={word.id}
                    onClick={() => setSelected(word)}
                    className={`p-3 rounded-2xl border text-left transition ${theme.hoverRow} ${selected?.id === word.id ? theme.navActive : theme.card}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-lg">{word.emoji || '📘'}</span>
                      {selected?.id === word.id && <Check className={`w-4 h-4 ${theme.good}`} />}
                    </div>
                    <p className={`text-sm font-semibold mt-2 ${theme.titleText}`}>{word.english}</p>
                    <p className={`text-xs ${theme.subText}`}>{word.indonesian}</p>
                  </button>
                ))}
              </div>
              <div className="flex justify-end">
                <button disabled={busy || !selected} onClick={sendVocabCard} className={`${theme.btnPrimary} ${button}`}>
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Kirim Kartu
                </button>
              </div>
            </>
          )}

          {tab === 'quiz' && (
            <div className={`p-4 rounded-2xl border ${theme.cardStatic} space-y-4`}>
              <div>
                <label className={`block text-xs font-medium ${theme.subText} mb-2`}>Kategori soal</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={fieldCls}>
                  {categories.length === 0 && <option value="">Belum ada kosakata</option>}
                  {categories.map(c => <option key={c.key} value={c.key}>{c.name} ({c.words.length} kata)</option>)}
                </select>
              </div>
              <div>
                <label className={`block text-xs font-medium ${theme.subText} mb-2`}>Jumlah soal</label>
                <select value={quizCount} onChange={(e) => setQuizCount(Number(e.target.value))} className={fieldCls}>
                  {[3, 4, 5].map(n => <option key={n} value={n}>{n} soal</option>)}
                </select>
              </div>
              <p className={`text-xs ${theme.subText}`}>Tantangan dibuat otomatis dari kosakata kategori terpilih. Temanmu bisa menjawabnya lewat pesan ini.</p>
              <div className="flex justify-end">
                <button disabled={busy || categoryWords.length < 2} onClick={sendQuizChallenge} className={`${theme.btnPrimary} ${button}`}>
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardList className="w-4 h-4" />} Kirim Tantangan
                </button>
              </div>
            </div>
          )}

          {tab === 'history' && (
            shares.length === 0 ? (
              <p className={`text-sm text-center py-8 ${theme.subText}`}>Belum ada kartu atau tantangan yang dikirim.</p>
            ) : (
              <div className="space-y-2">
                {shares.map((share) => (
                  <div key={share.id} className={`p-3 rounded-2xl border ${theme.card}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${theme.chip}`}>{share.kind === 'quiz' ? 'Kuis' : 'Kartu Kosakata'}</span>
                        <span className={`text-[11px] ${theme.subText}`}>{share.fromUserId === currentUserId ? 'Kamu kirim' : name} · {fmtTime(share.createdAt)}</span>
                      </div>
                      {share.fromUserId === currentUserId && (
                        <button disabled={busy} onClick={() => removeShare(share.id)} className={`p-1.5 rounded-lg ${theme.bad} ${focusRing}`} aria-label="Hapus kiriman"><Trash2 className="w-4 h-4" /></button>
                      )}
                    </div>
                    <div className={`share-bubble mt-2 text-sm ${theme.soft} ${theme.titleText}`}>
                      {share.kind === 'vocab' ? (
                        <p><code>{share.payload?.english}</code> — {share.payload?.indonesian} {share.payload?.emoji}</p>
                      ) : (
                        <>
                          <p className="font-semibold">{share.payload?.title || 'Tantangan Kuis'}</p>
                          <p className={`text-xs mt-1 ${theme.subText}`}>{share.payload?.questions?.length || 0} soal</p>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

import {
  Check, Info, Loader2, Megaphone, Pencil, Send, Shield, Trash2, X,
} from 'lucide-react';
import { EmptyText, IconTile } from '../../components/UiPrimitives';
import { fmtTime } from '../../utils/format';

const roleBadge = (role) => role === 'admin' ? 'Admin' : role === 'guru' ? 'Guru' : 'Staff';

export default function AdminChannel({ theme, fieldCls, focusRing, channel, isStaff }) {
  const {
    messages, loading, busy, error, input, setInput, editing, setEditing,
    send, saveEdit, remove, endRef,
  } = channel;
  const button = `${focusRing} px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50`;

  return (
    <div className="space-y-5 anim-fade-up">
      <div className={`${theme.cardStatic} border p-5 sm:p-6 rounded-[24px] flex items-start gap-4`}>
        <IconTile Icon={Megaphone} size="lg" theme={theme} />
        <div className="min-w-0">
          <p className={`text-xs font-semibold tracking-[0.16em] uppercase ${theme.accentText} mb-2`}>Channel Pengumuman</p>
          <h2 className={`text-2xl font-bold tracking-tight ${theme.titleText}`}>Info dari Admin & Guru</h2>
          <p className={`text-sm ${theme.subText} mt-1`}>
            {isStaff
              ? 'Kirim pengumuman satu arah. Semua siswa akan melihat pesan di ruang ini.'
              : 'Baca pengumuman terbaru dari Admin dan Guru di ruang ini.'}
          </p>
        </div>
      </div>

      {!isStaff && (
        <div className={`p-4 rounded-2xl border flex items-start gap-3 text-sm ${theme.warnBox}`} role="status">
          <Shield className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.7} />
          <div>
            <p className="font-semibold">Baca saja</p>
            <p className="mt-0.5">Hanya Admin dan Guru yang dapat mengirim pengumuman di ruang ini.</p>
          </div>
        </div>
      )}

      {error && <div className={`p-3 rounded-xl border text-xs font-medium ${theme.badBox}`} role="alert">{error}</div>}

      {isStaff && (
        <form onSubmit={send} className={`${theme.cardStatic} border rounded-2xl p-4 sm:p-5 space-y-3`}>
          <label htmlFor="channel-input" className={`block text-xs font-medium ${theme.subText}`}>Tulis pengumuman baru</label>
          <textarea
            id="channel-input"
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={2000}
            placeholder="Contoh: Kuis minggu ini dibuka sampai Jumat pukul 15.00."
            className={`${fieldCls} resize-none`}
          />
          <div className="flex items-center justify-between gap-3">
            <span className={`text-[11px] ${theme.subText}`}>{input.length}/2000 karakter</span>
            <button type="submit" disabled={busy || !input.trim()} className={`${theme.btnPrimary} ${button}`}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Kirim Pengumuman
            </button>
          </div>
        </form>
      )}

      <div className={`${theme.cardStatic} border rounded-2xl overflow-hidden`}>
        <div className={`px-4 py-3 border-b ${theme.line} flex items-center justify-between`}>
          <h3 className={`text-sm font-semibold ${theme.titleText}`}>Riwayat Pengumuman</h3>
          <span className={`text-[11px] ${theme.subText}`}>{messages.length} pesan</span>
        </div>
        <div className="p-4 space-y-3 max-h-[520px] overflow-y-auto scrollbar-soft bg-black/[0.01]">
          {loading ? <p className={`text-sm ${theme.subText}`}>Memuat pengumuman...</p>
            : messages.length === 0 ? <EmptyText theme={theme}>Belum ada pengumuman.</EmptyText>
              : messages.map((m) => (
                <div key={m.id} className={`p-4 rounded-2xl border ${theme.card}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    {m.authorAvatar ? (
                      <img src={m.authorAvatar} alt={m.authorName || ''} className="w-8 h-8 rounded-lg object-cover" />
                    ) : (
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold ${theme.chip}`}>
                        {(m.authorName || 'A').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <p className={`text-sm font-semibold ${theme.titleText}`}>{m.authorName || 'Administrator'}</p>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${m.authorRole === 'admin' ? theme.btnPrimary : theme.chip}`}>
                      {roleBadge(m.authorRole)}
                    </span>
                    <span className={`text-[11px] ${theme.subText}`}>{fmtTime(m.createdAt)}</span>
                    {m.editedAt && <span className={`text-[10px] ${theme.subText}`}>(diedit)</span>}
                  </div>

                  {editing?.id === m.id ? (
                    <div className="mt-3 space-y-2">
                      <textarea
                        rows={3}
                        value={editing.text}
                        onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                        maxLength={2000}
                        className={`${fieldCls} resize-none`}
                      />
                      <div className="flex gap-2">
                        <button disabled={busy} onClick={() => saveEdit(m.id)} className={`${theme.btnPrimary} ${button}`}><Check className="w-4 h-4" /> Simpan</button>
                        <button disabled={busy} onClick={() => setEditing(null)} className={`${theme.btnSecondary} ${button}`}><X className="w-4 h-4" /> Batal</button>
                      </div>
                    </div>
                  ) : (
                    <p className={`text-sm mt-3 whitespace-pre-wrap break-words ${theme.titleText}`}>{m.text}</p>
                  )}

                  {isStaff && m.canEdit && editing?.id !== m.id && (
                    <div className="flex gap-2 mt-3">
                      <button disabled={busy} onClick={() => setEditing({ id: m.id, text: m.text })} className={`${theme.btnSecondary} ${button}`}><Pencil className="w-4 h-4" /> Edit</button>
                      <button disabled={busy} onClick={() => remove(m.id)} className={`${theme.btnSecondary} ${button} ${theme.bad}`}><Trash2 className="w-4 h-4" /> Hapus</button>
                    </div>
                  )}
                </div>
              ))}
          <div ref={endRef} />
        </div>
      </div>

      {!isStaff && (
        <p className={`text-[11px] flex items-center gap-1.5 ${theme.subText}`}>
          <Info className="w-3.5 h-3.5" /> Ruang ini hanya untuk membaca. Gunakan menu Teman untuk chat dengan siswa lain.
        </p>
      )}
    </div>
  );
}

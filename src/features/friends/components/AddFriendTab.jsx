import { useMemo, useState } from 'react';
import {
  Check, GraduationCap, Loader2, MessageSquare, Search, UserPlus, Users, X,
} from 'lucide-react';
import { IconTile } from '../../../components/UiPrimitives';
import { FriendCard, FriendEmpty } from './FriendCard';
import { friendSubtitle } from './friendDisplay';

const FILTERS = [
  { id: 'all', label: 'Semua' },
  { id: 'none', label: 'Belum Berteman' },
  { id: 'outgoing', label: 'Menunggu Konfirmasi' },
];

const statusLabel = (status) => status === 'friend' ? 'Sudah Berteman'
  : status === 'outgoing' ? 'Menunggu Konfirmasi'
    : status === 'incoming' ? 'Permintaan Masuk' : 'Belum Berteman';

export default function AddFriendTab({
  theme, fieldCls, focusRing, students, currentUserId, totalStudents,
  query, onQueryChange, username, onUsernameChange, onAdd, onAddFromCard,
  onAccept, onRemove, onChat, onStudy, loading, busy,
}) {
  const [filter, setFilter] = useState('all');
  const q = query.trim().toLowerCase();
  const button = `${focusRing} px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50`;
  const suggestionListId = 'kosakata-teman-siswa';

  const candidates = useMemo(() => (Array.isArray(students) ? students : [])
    .filter((u) => u?.id !== currentUserId && !['admin', 'guru'].includes(u?.role))
    .filter((u) => {
      const status = u.friendshipStatus || 'none';
      if (filter === 'none' && status !== 'none') return false;
      if (filter === 'outgoing' && status !== 'outgoing') return false;
      if (!q) return true;
      return [u.name, u.nama, u.username, u.email, u.teacherName, u.isBN ? 'bn' : 'mandiri']
        .some((v) => String(v || '').toLowerCase().includes(q));
    }), [students, currentUserId, filter, q]);

  return (
    <div className="space-y-4">
      <div className={`${theme.cardStatic} border p-5 sm:p-6 rounded-[24px] flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div className="flex items-start gap-4">
          <IconTile Icon={UserPlus} size="lg" theme={theme} />
          <div>
            <p className={`text-[10px] font-bold uppercase tracking-[0.18em] ${theme.accentText}`}>Tambah Teman</p>
            <h3 className={`text-lg font-bold mt-1 ${theme.titleText}`}>Cari siswa terdaftar</h3>
            <p className={`text-xs mt-1 ${theme.subText}`}>Kirim permintaan pertemanan untuk mulai chat dan belajar bareng.</p>
          </div>
        </div>
        <div className={`shrink-0 rounded-2xl px-4 py-3 border ${theme.chip}`}>
          <p className={`text-[11px] ${theme.subText}`}>Total Siswa Terdaftar</p>
          <p className={`text-xl font-bold ${theme.titleText}`}>{totalStudents} akun</p>
        </div>
      </div>

      <form onSubmit={onAdd} className={`${theme.cardStatic} border rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-3`}>
        <div className="flex-1 min-w-0">
          <input
            type="text"
            list={suggestionListId}
            value={username}
            onChange={(e) => onUsernameChange(e.target.value)}
            placeholder="Ketik username siswa..."
            aria-label="Username teman"
            autoComplete="off"
            className={fieldCls}
          />
          <datalist id={suggestionListId}>
            {(Array.isArray(students) ? students : []).map((u) => (
              <option key={u.id} value={u.username || u.nama || u.name || ''} label={friendSubtitle(u)} />
            ))}
          </datalist>
        </div>
        <button type="submit" disabled={busy || !username.trim()} className={`${theme.btnPrimary} ${button} shrink-0`}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />} Tambah Teman
        </button>
      </form>

      <div className={`${theme.cardStatic} border rounded-2xl overflow-hidden`}>
        <div className={`px-4 py-3 border-b ${theme.line} flex flex-col lg:flex-row lg:items-center justify-between gap-3`}>
          <div className="flex items-center gap-2 min-w-0">
            <Users className={`w-4 h-4 shrink-0 ${theme.accentText}`} />
            <h3 className={`text-sm font-semibold truncate ${theme.titleText}`}>Daftar Siswa ({candidates.length})</h3>
          </div>
          <label className={`flex items-center gap-2 px-3 py-2 border rounded-xl text-xs ${theme.inputBg}`}>
            <Search className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            <input
              type="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Cari nama, username, atau guru..."
              aria-label="Cari siswa"
              className={`w-full bg-transparent outline-none ${focusRing}`}
            />
          </label>
        </div>

        <div className={`px-4 py-3 border-b ${theme.line} flex gap-2 overflow-x-auto`}>
          {FILTERS.map((item) => (
            <button
              key={item.id}
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition ${focusRing} ${filter === item.id ? theme.btnPrimary : theme.btnSecondary}`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="p-10 text-center"><Loader2 className={`w-5 h-5 mx-auto animate-spin ${theme.subText}`} /></div>
        ) : candidates.length === 0 ? (
          <FriendEmpty
            Icon={Search}
            title="Tidak ada siswa yang cocok"
            description="Coba kata kunci lain atau ubah filter pencarian."
            actionLabel="Reset pencarian"
            onAction={() => { onQueryChange(''); setFilter('all'); }}
            theme={theme}
            focusRing={focusRing}
          />
        ) : (
          <div className="p-3 social-grid">
            {candidates.map((u) => {
              const status = u.friendshipStatus || 'none';
              return (
                <FriendCard
                  key={u.id}
                  user={u}
                  theme={theme}
                  statusLabel={statusLabel(status)}
                  actions={(
                    <>
                      {status === 'none' && (
                        <button disabled={busy} onClick={() => onAddFromCard(u)} className={`${theme.btnPrimary} ${button}`}>
                          <UserPlus className="w-4 h-4" /> Tambah Teman
                        </button>
                      )}
                      {status === 'friend' && (
                        <>
                          <button disabled={busy} onClick={() => onChat(u)} className={`${theme.btnPrimary} ${button}`}><MessageSquare className="w-4 h-4" /> Chat</button>
                          <button disabled={busy} onClick={() => onStudy(u)} className={`${theme.btnSecondary} ${button}`}><GraduationCap className="w-4 h-4" /> Belajar Bersama</button>
                        </>
                      )}
                      {status === 'outgoing' && (
                        <button disabled={busy} onClick={() => onRemove(u.friendshipId)} className={`${theme.btnSecondary} ${button}`}><X className="w-4 h-4" /> Batalkan</button>
                      )}
                      {status === 'incoming' && (
                        <button disabled={busy} onClick={() => onAccept(u.friendshipId)} className={`${theme.btnPrimary} ${button}`}><Check className="w-4 h-4" /> Konfirmasi</button>
                      )}
                    </>
                  )}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

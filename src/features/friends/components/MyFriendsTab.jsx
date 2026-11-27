import { useState } from 'react';
import { GraduationCap, MessageSquare, Search, Trash2, Users } from 'lucide-react';
import { IconTile } from '../../../components/UiPrimitives';
import { FriendCard, FriendEmpty } from './FriendCard';

export default function MyFriendsTab({
  theme, focusRing, friendsList, busy,
  onChat, onStudy, onRemove, onAddClick,
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const button = `${focusRing} px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50`;
  const list = (Array.isArray(friendsList) ? friendsList : []).filter((item) => {
    const u = item?.user || {};
    if (!q) return true;
    return [u.name, u.nama, u.username, u.email, u.teacherName]
      .some((v) => String(v || '').toLowerCase().includes(q));
  });

  return (
    <div className="space-y-4">
      <div className={`${theme.cardStatic} border p-5 sm:p-6 rounded-[24px] flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div className="flex items-start gap-4">
          <IconTile Icon={Users} size="lg" theme={theme} />
          <div>
            <p className={`text-[10px] font-bold uppercase tracking-[0.18em] ${theme.accentText}`}>Teman Saya</p>
            <h3 className={`text-lg font-bold mt-1 ${theme.titleText}`}>Teman yang sudah dikonfirmasi</h3>
            <p className={`text-xs mt-1 ${theme.subText}`}>Chat atau kirim kartu kosakata dan tantangan kuis ke temanmu.</p>
          </div>
        </div>
        <div className={`shrink-0 rounded-2xl px-4 py-3 border ${theme.chip}`}>
          <p className={`text-[11px] ${theme.subText}`}>Total Teman</p>
          <p className={`text-xl font-bold ${theme.titleText}`}>{friendsList.length}</p>
        </div>
      </div>

      <div className={`${theme.cardStatic} border rounded-2xl overflow-hidden`}>
        <div className={`px-4 py-3 border-b ${theme.line} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
          <h3 className={`text-sm font-semibold ${theme.titleText}`}>Daftar Teman ({list.length})</h3>
          <label className={`flex items-center gap-2 px-3 py-2 border rounded-xl text-xs ${theme.inputBg}`}>
            <Search className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari teman..."
              aria-label="Cari teman"
              className={`w-full bg-transparent outline-none ${focusRing}`}
            />
          </label>
        </div>

        {list.length === 0 ? (
          <FriendEmpty
            Icon={Users}
            title={friendsList.length === 0 ? 'Belum ada teman' : 'Teman tidak ditemukan'}
            description={friendsList.length === 0
              ? 'Tambah teman terlebih dahulu untuk bisa chat dan belajar bersama.'
              : 'Coba kata kunci lain untuk menemukan temanmu.'}
            actionLabel={friendsList.length === 0 ? 'Cari Teman' : undefined}
            onAction={friendsList.length === 0 ? onAddClick : undefined}
            theme={theme}
            focusRing={focusRing}
          />
        ) : (
          <div className="p-3 social-grid">
            {list.map((item) => (
              <FriendCard
                key={item.id}
                user={item.user}
                theme={theme}
                statusLabel="Teman"
                subtitle="Sudah dikonfirmasi"
                actions={(
                  <>
                    <button disabled={busy} onClick={() => onChat(item.user)} className={`${theme.btnPrimary} ${button}`}><MessageSquare className="w-4 h-4" /> Chat</button>
                    <button disabled={busy} onClick={() => onStudy(item.user)} className={`${theme.btnSecondary} ${button}`}><GraduationCap className="w-4 h-4" /> Belajar Bersama</button>
                    <button disabled={busy} onClick={() => onRemove(item.id)} className={`${theme.btnSecondary} ${button}`}><Trash2 className="w-4 h-4" /> Hapus Teman</button>
                  </>
                )}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

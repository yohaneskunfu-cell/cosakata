import { useState } from 'react';
import { Check, Clock, Send, X } from 'lucide-react';
import { IconTile } from '../../../components/UiPrimitives';
import { FriendCard, FriendEmpty } from './FriendCard';

export default function RequestsTab({
  theme, focusRing, incoming, outgoing, busy,
  onAccept, onReject, onRemove, onAddClick,
}) {
  const [subTab, setSubTab] = useState('incoming');
  const button = `${focusRing} px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50`;
  const items = subTab === 'incoming' ? incoming : outgoing;

  return (
    <div className="space-y-4">
      <div className={`${theme.cardStatic} border p-5 sm:p-6 rounded-[24px] flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div className="flex items-start gap-4">
          <IconTile Icon={Clock} size="lg" theme={theme} />
          <div>
            <p className={`text-[10px] font-bold uppercase tracking-[0.18em] ${theme.accentText}`}>Permintaan</p>
            <h3 className={`text-lg font-bold mt-1 ${theme.titleText}`}>Kelola pertemanan masuk</h3>
            <p className={`text-xs mt-1 ${theme.subText}`}>Konfirmasi teman baru atau pantau permintaan yang masih menunggu.</p>
          </div>
        </div>
        <div className={`shrink-0 rounded-2xl px-4 py-3 border ${theme.chip}`}>
          <p className={`text-[11px] ${theme.subText}`}>Permintaan Masuk</p>
          <p className={`text-xl font-bold ${theme.titleText}`}>{incoming.length}</p>
        </div>
      </div>

      <div className={`${theme.cardStatic} border rounded-2xl overflow-hidden`}>
        <div className={`px-4 py-3 border-b ${theme.line} flex gap-2`}>
          {[
            { id: 'incoming', label: 'Masuk', Icon: Clock, count: incoming.length },
            { id: 'outgoing', label: 'Terkirim', Icon: Send, count: outgoing.length },
          ].map(({ id, label, Icon, count }) => (
            <button
              key={id}
              onClick={() => setSubTab(id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition ${focusRing} ${subTab === id ? theme.navActive : theme.navIdle}`}
            >
              <Icon className="w-4 h-4" strokeWidth={1.7} /> {label}
              {count > 0 && <span className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center ${theme.chip}`}>{count}</span>}
            </button>
          ))}
        </div>

        {items.length === 0 ? (
          subTab === 'incoming' ? (
            <FriendEmpty
              Icon={Clock}
              title="Belum ada permintaan masuk"
              description="Ajak siswa lain berteman lewat tab Tambah Teman, lalu permintaan mereka akan muncul di sini."
              actionLabel="Buka Tambah Teman"
              onAction={onAddClick}
              theme={theme}
              focusRing={focusRing}
            />
          ) : (
            <FriendEmpty
              Icon={Send}
              title="Belum ada permintaan terkirim"
              description="Permintaan yang kamu kirim akan muncul di sini sampai temanmu mengonfirmasi."
              actionLabel="Cari Siswa"
              onAction={onAddClick}
              theme={theme}
              focusRing={focusRing}
            />
          )
        ) : (
          <div className="p-3 social-grid">
            {items.map((item) => (
              <FriendCard
                key={item.id}
                user={item.user}
                theme={theme}
                statusLabel={subTab === 'incoming' ? 'Permintaan Masuk' : 'Menunggu Konfirmasi'}
                subtitle={item.createdAt ? `Dikirim ${new Date(item.createdAt).toLocaleDateString('id-ID')}` : undefined}
                actions={subTab === 'incoming' ? (
                  <>
                    <button disabled={busy} onClick={() => onAccept(item.id)} className={`${theme.btnPrimary} ${button}`}><Check className="w-4 h-4" /> Konfirmasi</button>
                    <button disabled={busy} onClick={() => onReject(item.id)} className={`${theme.btnSecondary} ${button}`}><X className="w-4 h-4" /> Tolak</button>
                  </>
                ) : (
                  <button disabled={busy} onClick={() => onRemove(item.id)} className={`${theme.btnSecondary} ${button}`}><X className="w-4 h-4" /> Batalkan Permintaan</button>
                )}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

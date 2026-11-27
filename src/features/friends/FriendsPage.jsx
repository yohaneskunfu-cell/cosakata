import { useState } from 'react';
import { Users } from 'lucide-react';
import { IconTile } from '../../components/UiPrimitives';
import FriendTabs from './components/FriendTabs';
import AddFriendTab from './components/AddFriendTab';
import RequestsTab from './components/RequestsTab';
import MyFriendsTab from './components/MyFriendsTab';

const successWords = ['diterima', 'diproses', 'dihapus', 'ditolak', 'terkirim', 'disetujui'];

export default function FriendsPage({
  theme, fieldCls, focusRing, friends, query, onQueryChange, username, onUsernameChange,
  onAdd, onAddFromCard, onAccept, onReject, onRemove, onChat, onStudy, currentUserId,
}) {
  const [activeTab, setActiveTab] = useState('add');
  const { data, loading, busy, error } = friends;
  const students = Array.isArray(data.students) ? data.students : [];
  const friendsList = Array.isArray(data.friends) ? data.friends : [];
  const incoming = Array.isArray(data.incoming) ? data.incoming : [];
  const outgoing = Array.isArray(data.outgoing) ? data.outgoing : [];
  const totalStudents = Number(data.totalStudents ?? data.totalUsers ?? 0);
  const showAddTab = () => setActiveTab('add');

  return (
    <div className="space-y-5 anim-fade-up">
      <div className={`${theme.cardStatic} border p-5 sm:p-6 rounded-[24px] flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div className="flex items-start gap-4">
          <IconTile Icon={Users} size="lg" theme={theme} />
          <div>
            <p className={`text-xs font-semibold tracking-[0.16em] uppercase ${theme.accentText} mb-2`}>Komunitas</p>
            <h2 className={`text-2xl font-bold tracking-tight ${theme.titleText}`}>Teman</h2>
            <p className={`text-sm ${theme.subText} mt-1`}>Kelola pertemanan, chat, dan belajar bersama sesama siswa.</p>
          </div>
        </div>
        <div className={`shrink-0 rounded-2xl px-4 py-3 border ${theme.chip}`}>
          <p className={`text-[11px] ${theme.subText}`}>Total Pelajar Terdaftar</p>
          <p className={`text-xl font-bold ${theme.titleText}`}>{totalStudents} Siswa</p>
        </div>
      </div>

      <FriendTabs
        active={activeTab}
        onChange={setActiveTab}
        counts={{ add: totalStudents, requests: incoming.length, friends: friendsList.length }}
        theme={theme}
        focusRing={focusRing}
      />

      {error && (
        <div className={`p-3 rounded-xl border text-xs font-medium ${successWords.some(w => error.includes(w)) ? theme.chip : theme.badBox}`} role="status">
          {error}
        </div>
      )}

      {activeTab === 'add' && (
        <AddFriendTab
          theme={theme}
          fieldCls={fieldCls}
          focusRing={focusRing}
          students={students}
          currentUserId={currentUserId}
          totalStudents={totalStudents}
          query={query}
          onQueryChange={onQueryChange}
          username={username}
          onUsernameChange={onUsernameChange}
          onAdd={onAdd}
          onAddFromCard={onAddFromCard}
          onAccept={onAccept}
          onRemove={onRemove}
          onChat={onChat}
          onStudy={onStudy}
          loading={loading}
          busy={busy}
        />
      )}

      {activeTab === 'requests' && (
        <RequestsTab
          theme={theme}
          focusRing={focusRing}
          incoming={incoming}
          outgoing={outgoing}
          busy={busy}
          onAccept={onAccept}
          onReject={onReject}
          onRemove={onRemove}
          onAddClick={showAddTab}
        />
      )}

      {activeTab === 'friends' && (
        <MyFriendsTab
          theme={theme}
          focusRing={focusRing}
          friendsList={friendsList}
          busy={busy}
          onChat={onChat}
          onStudy={onStudy}
          onRemove={onRemove}
          onAddClick={showAddTab}
        />
      )}
    </div>
  );
}

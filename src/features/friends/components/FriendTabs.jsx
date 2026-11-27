import { Clock, UserPlus, Users } from 'lucide-react';

const TABS = [
  { id: 'add', label: 'Tambah Teman', Icon: UserPlus },
  { id: 'requests', label: 'Permintaan', Icon: Clock },
  { id: 'friends', label: 'Teman Saya', Icon: Users },
];

export default function FriendTabs({ active, onChange, counts, theme, focusRing }) {
  return (
    <div className={`${theme.cardStatic} border p-2 rounded-2xl overflow-x-auto`} role="tablist" aria-label="Navigasi teman">
      <div className="grid grid-cols-3 gap-1.5 min-w-[420px] sm:min-w-0">
        {TABS.map(({ id, label, Icon }) => {
          const isActive = active === id;
          const count = Number(counts?.[id] || 0);
          return (
            <button
              key={id}
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(id)}
              className={`px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition ${focusRing} ${isActive ? theme.navActive : theme.navIdle}`}
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={1.7} />
              <span className="truncate">{label}</span>
              {count > 0 && (
                <span className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center ${isActive ? theme.chip : theme.soft}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Navigasi bawah (mobile). Murni presentasional: daftar item dan aksi
// navigasi dikirim dari App.jsx agar state tab aktif tetap satu sumber.
export default function BottomNav({ items, onNavigate }) {
  return (
    <nav
      aria-label="Navigasi utama"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 px-2 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-2 bg-[#1a4332] border-t border-[#2d5a46]/80 rounded-t-2xl shadow-lg"
    >
      <div
        className="grid items-end gap-1 max-w-lg mx-auto"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map(({ id, label, Icon, active, center, badge }) => center ? (
          <button
            key={id}
            onClick={() => onNavigate(id)}
            className="flex flex-col items-center justify-end gap-1 -mt-6 pb-1"
            aria-label={label}
            aria-current={active ? 'page' : undefined}
          >
            <span className={`w-14 h-14 rounded-2xl flex items-center justify-center border shadow-lg transition-all duration-200 ${active ? 'bg-[#dcebe3] text-[#1a4332] border-[#b9d4c7]' : 'bg-[#245240] text-[#e8f2ed] border-[#3a6854]'}`}>
              <Icon className="w-6 h-6" strokeWidth={1.8} />
            </span>
            <span className={`text-[10px] font-semibold ${active ? 'text-[#dcebe3]' : 'text-[#9fc0b0]'}`}>{label}</span>
          </button>
        ) : (
          <button
            key={id}
            onClick={() => onNavigate(id)}
            className="flex flex-col items-center justify-center gap-1 py-1.5 min-h-[56px] rounded-xl transition"
            aria-label={label}
            aria-current={active ? 'page' : undefined}
          >
            <span className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 ${active ? 'bg-[#dcebe3]/16 text-[#eaf4ef] ring-1 ring-inset ring-[#dcebe3]/25' : 'text-[#a9c7b8]'}`}>
              <Icon className="w-5 h-5" strokeWidth={active ? 2 : 1.7} />
              {badge > 0 && <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#e0aaa2] text-[#1a4332] text-[9px] font-bold flex items-center justify-center">{badge}</span>}
            </span>
            <span className={`text-[10px] font-medium ${active ? 'text-[#eaf4ef]' : 'text-[#9fc0b0]'}`}>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

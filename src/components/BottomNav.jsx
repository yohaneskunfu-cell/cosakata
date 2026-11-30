// Navigasi bawah (mobile). Murni presentasional: daftar item dan aksi
// navigasi dikirim dari App.jsx agar state tab aktif tetap satu sumber.
export default function BottomNav({ items, onNavigate, theme }) {
  const activeItem = `${theme?.navActive || 'bg-[#e3ede8] text-[#2f4f43] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]'}`;
  const idleItem = theme?.subText || 'text-[#697972]';

  return (
    <nav
      aria-label="Navigasi utama"
      className={`md:hidden fixed bottom-0 left-0 right-0 z-50 border-t ${theme?.line || 'border-[#e5ece7]'} ${theme?.sidebarBg || 'bg-[#fbfdfc]/95'} shadow-[0_-6px_24px_rgba(31,43,39,0.06)]`}
    >
      <div
        className="grid items-end gap-0.5 max-w-lg mx-auto px-2 pt-1.5 pb-[max(env(safe-area-inset-bottom),0.5rem)]"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map(({ id, label, Icon, active, center, badge }) => center ? (
          <button
            key={id}
            onClick={() => onNavigate(id)}
            className="flex flex-col items-center justify-end gap-0.5 -mt-6 pb-1"
            aria-label={label}
            aria-current={active ? 'page' : undefined}
          >
            <span className={`w-14 h-14 rounded-2xl flex items-center justify-center border shadow-lg transition-all duration-200 ${active ? `${theme?.btnPrimary || 'bg-[#4f7265] text-white'} border-transparent` : `${theme?.btnSecondary || 'bg-white text-[#3c4944]'} border-transparent`}`}>
              <Icon className="w-6 h-6" strokeWidth={1.8} />
            </span>
            <span className={`text-[10px] font-semibold ${active ? (theme?.accentText || 'text-[#3f6557]') : idleItem}`}>{label}</span>
          </button>
        ) : (
          <button
            key={id}
            onClick={() => onNavigate(id)}
            className="flex flex-col items-center justify-center gap-1 py-1 min-h-[54px] rounded-xl transition"
            aria-label={label}
            aria-current={active ? 'page' : undefined}
          >
            <span className={`relative w-12 h-7 rounded-full flex items-center justify-center transition-all duration-200 ${active ? `${activeItem} shadow-sm` : idleItem}`}>
              <Icon className="w-[19px] h-[19px]" strokeWidth={active ? 2.1 : 1.7} />
              {badge > 0 && (
                <span className="absolute -top-1.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#a2574e] text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white/25">
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
            </span>
            <span className={`text-[10px] leading-none ${active ? 'font-semibold' : 'font-medium opacity-80'}`}>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

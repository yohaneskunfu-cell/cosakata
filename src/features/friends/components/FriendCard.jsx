import { Search, UserPlus } from 'lucide-react';
import { displayName, friendSubtitle, roleLabel } from './friendDisplay';

const StatusChip = ({ label, theme }) => (
  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${theme.chip}`}>{label}</span>
);

export function FriendCard({ user, theme, statusLabel, subtitle, actions }) {
  const name = displayName(user);
  return (
    <div className={`p-4 rounded-2xl border flex items-start gap-3 ${theme.card} ${theme.hoverRow}`}>
      {user?.avatar ? (
        <img src={user.avatar} alt={name} className="w-11 h-11 rounded-xl object-cover shrink-0" />
      ) : (
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${theme.chip}`}>
          {name.charAt(0).toUpperCase()}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className={`text-sm font-semibold truncate ${theme.titleText}`}>{name}</p>
            <p className={`text-[11px] truncate ${theme.subText}`}>@{user?.username || '-'} · {roleLabel(user?.role)}</p>
            <p className={`text-[11px] mt-1 ${theme.subText}`}>{subtitle || friendSubtitle(user)}</p>
          </div>
          {statusLabel && <StatusChip label={statusLabel} theme={theme} />}
        </div>
        {actions && <div className="friend-card-actions mt-3">{actions}</div>}
      </div>
    </div>
  );
}

export function FriendEmpty({ Icon = Search, title, description, actionLabel, onAction, theme, focusRing }) {
  return (
    <div className="p-10 text-center">
      <div className={`w-12 h-12 mx-auto rounded-2xl flex items-center justify-center ${theme.chip}`}>
        <Icon className={`w-5 h-5 ${theme.accentText}`} strokeWidth={1.6} />
      </div>
      <p className={`text-sm font-semibold mt-3 ${theme.titleText}`}>{title}</p>
      <p className={`text-xs mt-1 max-w-sm mx-auto ${theme.subText}`}>{description}</p>
      {actionLabel && onAction && (
        <button onClick={onAction} className={`mt-4 px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${theme.btnPrimary} ${focusRing}`}>
          <UserPlus className="w-4 h-4" /> {actionLabel}
        </button>
      )}
    </div>
  );
}

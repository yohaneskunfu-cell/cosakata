import { BookOpen, Inbox } from 'lucide-react';
import { focusRing } from '../theme/theme';

export const IconTile = ({ Icon, emoji, size = 'md', className = '', theme }) => {
  const box = size === 'lg' ? 'w-13 h-13 p-3.5' : size === 'sm' ? 'w-9 h-9 p-2' : 'w-11 h-11 p-2.5';
  const ico = size === 'lg' ? 'w-6 h-6' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  return (
    <div className={`${box} rounded-2xl flex items-center justify-center shrink-0 ${theme.chip} shadow-sm ${className}`}>
      {Icon ? <Icon className={ico} strokeWidth={1.6} /> : <span className={size === 'lg' ? 'text-2xl' : 'text-lg'}>{emoji}</span>}
    </div>
  );
};

export const EmptyText = ({ children, theme, Icon = Inbox, title, description }) => (
  <div className="px-6 py-10 text-center">
    <div className={`w-12 h-12 mx-auto rounded-2xl flex items-center justify-center ${theme.chip}`}>
      <Icon className={`w-5 h-5 ${theme.accentText}`} strokeWidth={1.6} />
    </div>
    <p className={`text-sm font-semibold mt-3 ${theme.titleText}`}>{title || children}</p>
    {description && <p className={`text-xs mt-1 max-w-xs mx-auto leading-relaxed ${theme.subText}`}>{description}</p>}
  </div>
);

export const Logo = ({ size = 'md', className = '', theme }) => (
  <div className={`${size === 'lg' ? 'w-15 h-15 p-4 rounded-[20px]' : 'w-11 h-11 p-2.5 rounded-2xl'} flex items-center justify-center shrink-0 ${theme.btnPrimary} ${focusRing} ${className}`}>
    <BookOpen className={size === 'lg' ? 'w-7 h-7' : 'w-5 h-5'} strokeWidth={1.7} />
  </div>
);

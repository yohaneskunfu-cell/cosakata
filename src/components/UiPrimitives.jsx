import { BookOpen } from 'lucide-react';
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

export const EmptyText = ({ children, theme }) => (
  <div className="p-8 text-center">
    <p className={`text-sm ${theme.subText}`}>{children}</p>
  </div>
);

export const Logo = ({ size = 'md', className = '', theme }) => (
  <div className={`${size === 'lg' ? 'w-15 h-15 p-4 rounded-[20px]' : 'w-11 h-11 p-2.5 rounded-2xl'} flex items-center justify-center shrink-0 ${theme.btnPrimary} ${focusRing} ${className}`}>
    <BookOpen className={size === 'lg' ? 'w-7 h-7' : 'w-5 h-5'} strokeWidth={1.7} />
  </div>
);

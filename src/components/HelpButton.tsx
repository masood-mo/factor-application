import React from 'react';
import { HelpCircle } from 'lucide-react';
import { HelpSectionId } from '../constants/helpContent';

interface HelpButtonProps {
  section: HelpSectionId;
  onOpenHelp?: (section: HelpSectionId) => void;
  variant?: 'light' | 'dark';
  title?: string;
  className?: string;
}

export const HelpButton: React.FC<HelpButtonProps> = ({
  section,
  onOpenHelp,
  variant = 'light',
  title = 'راهنمای این بخش',
  className = ''
}) => {
  if (!onOpenHelp) return null;

  const styles =
    variant === 'dark'
      ? 'text-amber-200 hover:text-white bg-white/10 hover:bg-white/20 border-white/15'
      : 'text-slate-500 hover:text-amber-800 bg-white hover:bg-amber-50 border-slate-200 hover:border-amber-300';

  return (
    <button
      type="button"
      onClick={() => onOpenHelp(section)}
      title={title}
      aria-label={title}
      className={`inline-flex items-center justify-center w-7 h-7 rounded-full border transition-colors cursor-pointer shrink-0 ${styles} ${className}`}
    >
      <HelpCircle className="w-4 h-4" />
    </button>
  );
};

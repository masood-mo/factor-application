import React, { useEffect, useState } from 'react';
import { X, HelpCircle, BookOpen, Lightbulb, Check } from 'lucide-react';
import { HELP_SECTIONS, HELP_SECTION_MAP, HelpSectionId } from '../constants/helpContent';

interface HelpModalProps {
  isOpen: boolean;
  initialSection: HelpSectionId;
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ isOpen, initialSection, onClose }) => {
  const [selectedId, setSelectedId] = useState<HelpSectionId>(initialSection);

  useEffect(() => {
    if (isOpen) {
      setSelectedId(initialSection);
    }
  }, [isOpen, initialSection]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeSection = HELP_SECTION_MAP[selectedId] || HELP_SECTIONS[0];

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 no-print dir-rtl"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
    >
      <div
        className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-900 text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-700/90 text-amber-200 flex items-center justify-center shrink-0">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="help-modal-title" className="text-sm sm:text-base font-black truncate">
                راهنمای برنامه
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="بستن راهنما"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden">
          {/* Section List */}
          <aside className="md:w-56 shrink-0 bg-slate-50 border-b md:border-b-0 md:border-l border-slate-200 overflow-x-auto md:overflow-y-auto p-2.5 flex md:flex-col gap-1">
            {HELP_SECTIONS.map((sec) => {
              const isSelected = sec.id === selectedId;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setSelectedId(sec.id)}
                  className={`text-right px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 md:whitespace-normal ${
                    isSelected
                      ? 'bg-amber-800 text-white shadow-2xs'
                      : 'text-slate-700 hover:bg-slate-200/70'
                  }`}
                >
                  {sec.title}
                </button>
              );
            })}
          </aside>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            <div className="space-y-1.5 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-amber-900">
                <BookOpen className="w-4 h-4 text-amber-700 shrink-0" />
                <h3 className="text-base sm:text-lg font-black">{activeSection.title}</h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {activeSection.summary}
              </p>
            </div>

            <ul className="space-y-2.5">
              {activeSection.points.map((point, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50/70 border border-slate-100 rounded-2xl px-3.5 py-2.5"
                >
                  <span className="mt-0.5 w-5 h-5 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            {activeSection.tip && (
              <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200/80 rounded-2xl p-3.5 text-xs text-amber-950 leading-relaxed">
                <Lightbulb className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-black ml-1">نکته:</span>
                  <span>{activeSection.tip}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-5 py-3 bg-slate-50 border-t border-slate-200 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            متوجه شدم
          </button>
        </div>
      </div>
    </div>
  );
};

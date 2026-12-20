import React, { useMemo, useRef, useState } from 'react';
import { Plus, Tag, X } from 'lucide-react';
import { normalizePersianText } from '../utils/persianDate';

interface TagAutocompleteInputProps {
  selectedTags: string[];
  availableTags: string[];
  onChange: (tags: string[]) => void;
  onNewTagCreated?: (newTag: string) => void;
  placeholder?: string;
}

export const TagAutocompleteInput: React.FC<TagAutocompleteInputProps> = ({
  selectedTags,
  availableTags,
  onChange,
  onNewTagCreated,
  placeholder = 'تایپ تگ (مثال: سکوت، تعامل، خانوادگی، دوستانه)...'
}) => {
  const [inputValue, setInputValue] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedNormSet = useMemo(
    () => new Set(selectedTags.map((t) => normalizePersianText(t))),
    [selectedTags]
  );

  const suggestions = useMemo(() => {
    const q = normalizePersianText(inputValue);
    const unselected = availableTags.filter((t) => !selectedNormSet.has(normalizePersianText(t)));
    if (!q) return unselected.slice(0, 12);
    // Prioritize prefix matches, then substring matches
    const prefix = unselected.filter((t) => normalizePersianText(t).startsWith(q));
    const contains = unselected.filter(
      (t) => !normalizePersianText(t).startsWith(q) && normalizePersianText(t).includes(q)
    );
    return [...prefix, ...contains].slice(0, 12);
  }, [availableTags, inputValue, selectedNormSet]);

  const trimmedInput = inputValue.trim();
  const normalizedInput = normalizePersianText(trimmedInput);
  const exactExistsInAvailable = availableTags.some(
    (t) => normalizePersianText(t) === normalizedInput
  );
  const alreadySelected = selectedNormSet.has(normalizedInput);

  const addTag = (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    const norm = normalizePersianText(cleaned);
    if (selectedNormSet.has(norm)) {
      setInputValue('');
      return;
    }
    const existingCanonical = availableTags.find((t) => normalizePersianText(t) === norm);
    const finalTag = existingCanonical || cleaned;
    onChange([...selectedTags, finalTag]);
    if (!existingCanonical && onNewTagCreated) {
      onNewTagCreated(finalTag);
    }
    setInputValue('');
    setActiveIndex(0);
    setIsOpen(true);
    inputRef.current?.focus();
  };

  const removeTag = (tagToRemove: string) => {
    onChange(selectedTags.filter((t) => t !== tagToRemove));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) => (suggestions.length > 0 ? (prev + 1) % suggestions.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) =>
        suggestions.length > 0 ? (prev - 1 + suggestions.length) % suggestions.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isOpen && suggestions[activeIndex] && trimmedInput) {
        // If user typed something matching the highlighted suggestion closely, use it unless they typed exact new text
        const highlighted = suggestions[activeIndex];
        if (normalizePersianText(highlighted) === normalizedInput) {
          addTag(highlighted);
        } else if (trimmedInput && !exactExistsInAvailable) {
          addTag(trimmedInput);
        } else {
          addTag(highlighted);
        }
      } else if (trimmedInput) {
        addTag(trimmedInput);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div className="space-y-2">
      {/* Selected Tag Chips */}
      {selectedTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 bg-amber-100 text-amber-950 border border-amber-300 px-2.5 py-1 rounded-full text-[11px] font-bold"
            >
              <Tag className="w-3 h-3 text-amber-700" />
              <span>{tag}</span>
              <button
                type="button"
                onClick={() => removeTag(tag)}
                className="text-amber-700 hover:text-rose-600 cursor-pointer mr-0.5"
                title={`حذف تگ ${tag}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Input with Autocomplete Dropdown */}
      <div className="relative">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                setActiveIndex(0);
                setIsOpen(true);
              }}
              onFocus={() => setIsOpen(true)}
              onBlur={() => setTimeout(() => setIsOpen(false), 180)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              className="w-full pr-8 pl-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden bg-white"
            />
            <Tag className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
          </div>
          {trimmedInput && !alreadySelected && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                addTag(trimmedInput);
              }}
              className="inline-flex items-center gap-1 bg-amber-800 hover:bg-amber-900 text-white px-3 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-amber-300" />
              <span>افزودن</span>
            </button>
          )}
        </div>

        {isOpen && (suggestions.length > 0 || (trimmedInput && !exactExistsInAvailable && !alreadySelected)) && (
          <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-amber-200 rounded-xl shadow-xl overflow-hidden max-h-52 overflow-y-auto">
            {suggestions.map((tag, idx) => (
              <button
                key={tag}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  addTag(tag);
                }}
                className={`w-full text-right px-3 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer border-b border-slate-50 last:border-0 transition-colors ${
                  idx === activeIndex ? 'bg-amber-50 text-amber-950' : 'text-slate-700 hover:bg-amber-50/60'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Tag className="w-3 h-3 text-amber-700" />
                  {tag}
                </span>
                <span className="text-[10px] text-slate-400">انتخاب</span>
              </button>
            ))}

            {trimmedInput && !exactExistsInAvailable && !alreadySelected && (
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  addTag(trimmedInput);
                }}
                className="w-full text-right px-3 py-2 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 flex items-center gap-1.5 cursor-pointer border-t border-emerald-100"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-700" />
                <span>افزودن تگ جدید «{trimmedInput}» و ذخیره در لیست</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Quick Unselected Suggestions Row */}
      {availableTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[10px] font-bold text-slate-400 pl-1">پیشنهادها:</span>
          {availableTags
            .filter((t) => !selectedNormSet.has(normalizePersianText(t)))
            .slice(0, 10)
            .map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => addTag(tag)}
                className="text-[10px] font-semibold bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-950 border border-slate-200 hover:border-amber-300 px-2 py-0.5 rounded-full transition-colors cursor-pointer"
              >
                + {tag}
              </button>
            ))}
        </div>
      )}
    </div>
  );
};

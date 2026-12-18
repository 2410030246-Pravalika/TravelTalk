import { SUPPORTED_LANGUAGES } from '../shared/languages.ts';

interface LanguageSelectProps {
  id?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  includeAutoDetect?: boolean;
  placeholder?: string;
  className?: string;
}

export function LanguageSelect({
  id,
  label,
  value,
  onChange,
  includeAutoDetect = false,
  placeholder,
  className = '',
}: LanguageSelectProps) {
  const indianLangs = SUPPORTED_LANGUAGES.filter((l) => l.group === 'Indian & Regional');
  const intlLangs = SUPPORTED_LANGUAGES.filter((l) => l.group === 'International');

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-[#777B78] mb-1.5">
          {label}
        </label>
      )}
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-h-[42px] rounded-xl border border-[#173F35]/15 bg-white px-3.5 py-2 text-sm font-medium text-[#102D27] transition-colors hover:border-[#173F35]/35 focus:border-[#173F35] focus:outline-none"
      >
        {placeholder && <option value="">{placeholder}</option>}
        {includeAutoDetect && <option value="Auto-detect">Auto-detect language</option>}
        <optgroup label="Indian & Regional Languages">
          {indianLangs.map((lang) => (
            <option key={lang.code} value={lang.name}>
              {lang.name} ({lang.nativeName})
            </option>
          ))}
        </optgroup>
        <optgroup label="International Languages">
          {intlLangs.map((lang) => (
            <option key={lang.code} value={lang.name}>
              {lang.name} ({lang.nativeName})
            </option>
          ))}
        </optgroup>
      </select>
    </div>
  );
}

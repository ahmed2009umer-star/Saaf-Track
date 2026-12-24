import type {InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes} from 'react';
import {Search, ChevronDown, X} from 'lucide-react';

interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
}

export function SearchInput({
  value,
  onChange,
  onClear,
  placeholder = 'Search...',
  className = '',
  ...props
}: SearchInputProps) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search
        className="pointer-events-none absolute left-3 h-4 w-4 text-[#68777D]"
        aria-hidden="true"
      />
      <input
        type="text"
        role="searchbox"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] pl-9 pr-8 text-[13px] text-[#17242B] placeholder:text-[#86969B] transition-colors focus:border-[#39D5CB] focus:outline-none focus:ring-2 focus:ring-[#39D5CB]/25"
        {...props}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            onClear?.();
          }}
          aria-label="Clear search"
          className="absolute right-2 rounded p-1 text-[#68777D] hover:bg-[#EAF0F0] hover:text-[#17242B] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({label, error, hint, id, className = '', ...props}: InputProps) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-[12.5px] font-medium text-[#17242B]">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`h-9 w-full rounded-lg border bg-[#FFFFFF] px-3 text-[13px] text-[#17242B] placeholder:text-[#86969B] transition-colors focus:outline-none focus:ring-2 ${
          error
            ? 'border-[#D9534F] focus:border-[#D9534F] focus:ring-[#D9534F]/20'
            : 'border-[#DDE6E5] focus:border-[#39D5CB] focus:ring-[#39D5CB]/25'
        } ${className}`}
        {...props}
      />
      {error && <p className="text-[12px] text-[#B93834]">{error}</p>}
      {!error && hint && <p className="text-[12px] text-[#68777D]">{hint}</p>}
    </div>
  );
}

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  label?: string;
  options: SelectOption[];
  error?: string;
}

export function Select({label, options, error, id, className = '', ...props}: SelectProps) {
  const selectId = id ?? label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={selectId} className="block text-[12.5px] font-medium text-[#17242B]">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          className={`h-9 w-full appearance-none rounded-lg border bg-[#FFFFFF] pl-3 pr-8 text-[13px] text-[#17242B] transition-colors focus:outline-none focus:ring-2 cursor-pointer ${
            error
              ? 'border-[#D9534F] focus:border-[#D9534F] focus:ring-[#D9534F]/20'
              : 'border-[#DDE6E5] focus:border-[#39D5CB] focus:ring-[#39D5CB]/25'
          } ${className}`}
          {...props}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#68777D]"
          aria-hidden="true"
        />
      </div>
      {error && <p className="text-[12px] text-[#B93834]">{error}</p>}
    </div>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({label, error, id, className = '', ...props}: TextareaProps) {
  const textareaId = id ?? label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={textareaId} className="block text-[12.5px] font-medium text-[#17242B]">
          {label}
        </label>
      )}
      <textarea
        id={textareaId}
        className={`w-full rounded-lg border bg-[#FFFFFF] p-3 text-[13px] text-[#17242B] placeholder:text-[#86969B] transition-colors focus:outline-none focus:ring-2 ${
          error
            ? 'border-[#D9534F] focus:border-[#D9534F] focus:ring-[#D9534F]/20'
            : 'border-[#DDE6E5] focus:border-[#39D5CB] focus:ring-[#39D5CB]/25'
        } ${className}`}
        {...props}
      />
      {error && <p className="text-[12px] text-[#B93834]">{error}</p>}
    </div>
  );
}

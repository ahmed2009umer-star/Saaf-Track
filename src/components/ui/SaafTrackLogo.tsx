interface SaafTrackLogoProps {
  compact?: boolean;
  tone?: 'light' | 'dark';
}

export function SaafTrackLogo({compact = false, tone = 'light'}: SaafTrackLogoProps) {
  const titleColor = tone === 'light' ? 'text-[#EAF0F0]' : 'text-[#101D24]';
  const subtitleColor = tone === 'light' ? 'text-[#8FA3AC]' : 'text-[#68777D]';

  return (
    <div className="flex items-center gap-3 select-none">
      {/* Eco Circuit Emblem: geometric closed-loop circuit leaf */}
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#172831] border border-[#253B46]">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12 3.5C7.30558 3.5 3.5 7.30558 3.5 12C3.5 14.37 4.47 16.51 6.03 18.05"
            stroke="#39D5CB"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M12 20.5C16.6944 20.5 20.5 16.6944 20.5 12C20.5 9.63 19.53 7.49 17.97 5.95"
            stroke="#A6F56B"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M8.5 15.2C8.5 11.4 11.3 8.8 15.6 8.8C15.6 12.6 13 15.4 8.5 15.2Z"
            stroke="#A6F56B"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <circle cx="17.9" cy="6.1" r="1.6" fill="#A6F56B" />
          <circle cx="6.1" cy="17.9" r="1.6" fill="#39D5CB" />
        </svg>
      </div>

      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className={`text-[16px] font-semibold tracking-tight ${titleColor} whitespace-nowrap`}>
            Saaf<span className="text-[#A6F56B]">Track</span>
          </div>
          <div className={`text-[11px] font-medium tracking-normal ${subtitleColor} whitespace-nowrap`}>
            Waste Lifecycle Intelligence
          </div>
        </div>
      )}
    </div>
  );
}

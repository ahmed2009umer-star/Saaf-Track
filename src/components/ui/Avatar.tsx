import {useState} from 'react';

interface AvatarProps {
  src?: string;
  alt: string;
  initials: string;
  bgColor?: string;
  size?: 'sm' | 'md' | 'lg';
}

const sizeClasses = {
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-9 w-9 text-[12px]',
  lg: 'h-11 w-11 text-[14px]',
};

export function Avatar({
  src,
  alt,
  initials,
  bgColor = '#101D24',
  size = 'md',
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClasses[size]} rounded-full object-cover shrink-0 border border-[#DDE6E5] bg-[#EAF0F0]`}
      />
    );
  }

  return (
    <span
      aria-label={alt}
      style={{backgroundColor: bgColor}}
      className={`${sizeClasses[size]} inline-flex items-center justify-center rounded-full font-semibold text-[#EAF0F0] shrink-0`}
    >
      {initials}
    </span>
  );
}

import type {ButtonHTMLAttributes, ReactNode} from 'react';

export type ButtonVariant = 'primary' | 'lime' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[#101D24] text-[#FFFFFF] border border-[#101D24] hover:bg-[#192C36] active:bg-[#0B151A]',
  lime:
    'bg-[#A6F56B] text-[#101D24] border border-[#95E45A] hover:bg-[#95E45A] active:bg-[#86D64B] font-semibold',
  secondary:
    'bg-[#FFFFFF] text-[#17242B] border border-[#DDE6E5] hover:bg-[#F4F7F6] hover:border-[#C5D3D1]',
  ghost:
    'bg-transparent text-[#68777D] border border-transparent hover:bg-[#EAF0F0] hover:text-[#17242B]',
  danger:
    'bg-[#FFFFFF] text-[#B93834] border border-[#EFC2C0] hover:bg-[#FDF2F2] hover:border-[#D9534F]',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[12px] rounded-lg gap-1.5',
  md: 'h-9 px-4 text-[13px] rounded-lg gap-2',
  lg: 'h-10 px-5 text-[14px] rounded-lg gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#39D5CB] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    >
      {leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>}
      <span>{children}</span>
      {rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
    </button>
  );
}

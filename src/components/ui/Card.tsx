import type {ReactNode} from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const paddingMap = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function Card({children, className = '', padding = 'md'}: CardProps) {
  return (
    <section
      className={`bg-[#FFFFFF] border border-[#DDE6E5] rounded-xl ${paddingMap[padding]} ${className}`}
    >
      {children}
    </section>
  );
}

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({title, subtitle, action, className = ''}: CardHeaderProps) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 mb-4 ${className}`}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-[#17242B] leading-snug">{title}</h2>
        {subtitle && (
          <p className="mt-0.5 text-[12px] text-[#68777D] leading-relaxed">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

interface MetricCardProps {
  label: string;
  value: string;
  delta?: string;
  deltaTone?: 'positive' | 'teal' | 'warning' | 'neutral' | 'error';
  helperText: string;
  icon: ReactNode;
  accent?: 'lime' | 'teal' | 'golden' | 'deep';
}

const iconBoxMap = {
  lime: 'bg-[#EFFCE4] text-[#285B0A] border border-[#D4F3BA]',
  teal: 'bg-[#E9FAF8] text-[#106B65] border border-[#BCEBE7]',
  golden: 'bg-[#FDF5E7] text-[#8A5809] border border-[#F4DFBA]',
  deep: 'bg-[#EAF0F0] text-[#101D24] border border-[#D4DFDE]',
};

const deltaToneMap = {
  positive: 'text-[#285B0A]',
  teal: 'text-[#106B65]',
  warning: 'text-[#8A5809]',
  neutral: 'text-[#68777D]',
  error: 'text-[#B93834]',
};

export function MetricCard({
  label,
  value,
  delta,
  deltaTone = 'neutral',
  helperText,
  icon,
  accent = 'deep',
}: MetricCardProps) {
  return (
    <article className="bg-[#FFFFFF] border border-[#DDE6E5] rounded-xl p-5 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-3">
        <span className="text-[13px] font-medium text-[#68777D] leading-tight">{label}</span>
        <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconBoxMap[accent]}`}>
          {icon}
        </span>
      </div>
      <div className="space-y-1">
        <div className="text-[28px] font-semibold tracking-tight text-[#17242B] tabular-nums leading-none">
          {value}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
          {delta && <span className={`font-semibold tabular-nums ${deltaToneMap[deltaTone]}`}>{delta}</span>}
          <span className="text-[#68777D]">{helperText}</span>
        </div>
      </div>
    </article>
  );
}

import type {ReactNode} from 'react';
import {AlertCircle, CheckCircle2, Info, X} from 'lucide-react';
import {Button} from './Button';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#EAF0F0] text-[#68777D]">
        {icon}
      </div>
      <h3 className="text-[14px] font-semibold text-[#17242B]">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] text-[#68777D] leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" onClick={onAction} className="mt-4">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

interface LoadingSkeletonProps {
  rows?: number;
}

export function LoadingSkeleton({rows = 5}: LoadingSkeletonProps) {
  return (
    <div className="space-y-2.5 p-4" aria-busy="true" aria-label="Loading records">
      <div className="h-4 w-48 rounded bg-[#EAF0F0] animate-pulse" />
      <div className="space-y-2 pt-2">
        {Array.from({length: rows}).map((_, idx) => (
          <div
            key={idx}
            className="grid grid-cols-12 gap-3 items-center py-2 border-b border-[#EEF3F2] last:border-b-0"
          >
            <div className="col-span-2 h-3.5 rounded bg-[#EAF0F0] animate-pulse" />
            <div className="col-span-4 h-3.5 rounded bg-[#F0F5F4] animate-pulse" />
            <div className="col-span-2 h-3.5 rounded bg-[#EAF0F0] animate-pulse" />
            <div className="col-span-2 h-5 rounded-md bg-[#F0F5F4] animate-pulse" />
            <div className="col-span-2 h-3.5 rounded bg-[#EAF0F0] animate-pulse justify-self-end w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const toastStyles = {
  success: 'bg-[#101D24] text-[#EAF0F0] border-[#A6F56B]/50',
  info: 'bg-[#101D24] text-[#EAF0F0] border-[#39D5CB]/50',
  warning: 'bg-[#101D24] text-[#EAF0F0] border-[#F0B85B]/60',
  error: 'bg-[#101D24] text-[#EAF0F0] border-[#D9534F]/70',
};

const toastIcons = {
  success: <CheckCircle2 className="h-4 w-4 text-[#A6F56B] shrink-0" />,
  info: <Info className="h-4 w-4 text-[#39D5CB] shrink-0" />,
  warning: <AlertCircle className="h-4 w-4 text-[#F0B85B] shrink-0" />,
  error: <AlertCircle className="h-4 w-4 text-[#D9534F] shrink-0" />,
};

export function ToastStack({toasts, onDismiss}: ToastStackProps) {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border text-[13px] ${toastStyles[toast.tone]}`}
        >
          {toastIcons[toast.tone]}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
            className="text-[#95A8B1] hover:text-[#FFFFFF] p-0.5 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

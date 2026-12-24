import {AlertCircle, ArrowLeft, LogOut, RefreshCw} from 'lucide-react';
import {Button} from '../ui/Button';
import {SaafTrackLogo} from '../ui/SaafTrackLogo';

export function AccessVerifyingScreen() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="min-h-screen flex flex-col items-center justify-center bg-[#101D24] text-[#EAF0F0] p-6"
    >
      <div className="w-full max-w-sm flex flex-col items-center text-center space-y-7">
        <SaafTrackLogo tone="light" />

        {/* Eco Circuit Circular Loading Indicator */}
        <div className="relative h-14 w-14 flex items-center justify-center" aria-hidden="true">
          <div className="absolute inset-0 rounded-full border-[3px] border-[#1F333D]" />
          <div className="h-14 w-14 rounded-full border-[3px] border-transparent border-t-[#A6F56B] border-r-[#39D5CB] animate-spin" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-[20px] font-semibold tracking-tight text-[#FFFFFF]">
            Verifying your access...
          </h1>
          <p className="text-[13.5px] text-[#9FB2BA] leading-relaxed">
            Loading your account and permissions.
          </p>
        </div>
      </div>
    </div>
  );
}

interface AccessErrorScreenProps {
  message: string;
  retrying?: boolean;
  onRetry: () => void;
  onBackToPortals: () => void;
  onSignOut: () => void;
}

export function AccessErrorScreen({
  message,
  retrying = false,
  onRetry,
  onBackToPortals,
  onSignOut,
}: AccessErrorScreenProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#101D24] text-[#EAF0F0]">
      <header className="border-b border-[#1F333D]">
        <div className="max-w-4xl mx-auto px-5 sm:px-8 py-4 flex items-center justify-between gap-4">
          <SaafTrackLogo tone="light" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToPortals}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C4450] px-3 py-1.5 text-[12px] font-medium text-[#C8D6DC] hover:bg-[#192C36] hover:text-[#FFFFFF] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Portals</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C4450] px-3 py-1.5 text-[12px] font-medium text-[#C8D6DC] hover:bg-[#192C36] hover:text-[#FFFFFF] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div
          role="alert"
          className="w-full max-w-md rounded-xl border border-[#2C4450] bg-[#162730] p-7 space-y-5"
        >
          <div className="h-11 w-11 rounded-lg bg-[#D9534F]/15 border border-[#D9534F]/50 flex items-center justify-center text-[#F28B88]">
            <AlertCircle className="h-5 w-5" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-[20px] font-semibold text-[#FFFFFF]">
              Unable to Verify Your Access
            </h1>
            <p className="text-[13.5px] text-[#A9BCC4] leading-relaxed">{message}</p>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <Button
              variant="lime"
              onClick={onRetry}
              disabled={retrying}
              leftIcon={<RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />}
            >
              {retrying ? 'Retrying...' : 'Retry Verification'}
            </Button>
            <Button
              variant="secondary"
              onClick={onSignOut}
              disabled={retrying}
            >
              Sign Out
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}

import {useState} from 'react';
import {Check, Copy, ShieldCheck} from 'lucide-react';
import {FIREBASE_PROJECT_INFO} from '../../lib/firebase';
import type {LifecycleStatus} from '../../types/saaftrack';
import {OFFICIAL_COLOR_TOKENS} from '../../utils/constants';
import {Card, CardHeader} from '../ui/Card';
import {StatusBadge} from '../ui/StatusBadge';

interface SettingsViewProps {
  currentUid: string;
  onNotify: (message: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
}

const ALL_STATUSES: LifecycleStatus[] = [
  'Pending',
  'Verified',
  'Assigned',
  'In Progress',
  'Collected',
  'Received',
  'Processed',
  'Rejected',
  'Cancelled',
];

export function SettingsView({currentUid, onNotify}: SettingsViewProps) {
  const [tab, setTab] = useState<'firebase' | 'design-system'>('firebase');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(value);
      onNotify(`Copied ${label} to clipboard`, 'info');
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      onNotify(`${label}: ${value}`, 'info');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
          Settings &amp; System Reference
        </h2>
        <p className="mt-1 text-[13.5px] text-[#68777D]">
          Firebase project connection details, manual initial-admin setup guide, and Eco Circuit design tokens
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Settings tabs"
        className="flex items-center gap-1 rounded-lg bg-[#E9EFEF] p-1 w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'firebase'}
          onClick={() => setTab('firebase')}
          className={`rounded-md px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap cursor-pointer ${
            tab === 'firebase'
              ? 'bg-[#FFFFFF] text-[#101D24] border border-[#DDE6E5]'
              : 'text-[#68777D] hover:text-[#17242B] border border-transparent'
          }`}
        >
          Firebase &amp; Admin Setup
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'design-system'}
          onClick={() => setTab('design-system')}
          className={`rounded-md px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap cursor-pointer ${
            tab === 'design-system'
              ? 'bg-[#FFFFFF] text-[#101D24] border border-[#DDE6E5]'
              : 'text-[#68777D] hover:text-[#17242B] border border-transparent'
          }`}
        >
          Design System
        </button>
      </div>

      {tab === 'firebase' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="space-y-4">
            <CardHeader
              title="Connected Firebase Configuration"
              subtitle="Client-side SDK only — no Firebase Admin SDK, Storage, or Gemini API"
              className="mb-0"
            />
            <dl className="divide-y divide-[#EAF0F0] text-[13px]">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#68777D]">Project ID</dt>
                <dd className="font-mono text-[#17242B]">{FIREBASE_PROJECT_INFO.projectId}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#68777D]">Firestore Database ID</dt>
                <dd className="font-mono text-[12px] text-[#17242B] break-all text-right">
                  {FIREBASE_PROJECT_INFO.databaseId}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#68777D]">Auth Providers</dt>
                <dd className="text-[#17242B] text-right">Google Sign-In &amp; Email/Password</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#68777D]">Your UID</dt>
                <dd className="flex items-center gap-2 font-mono text-[12px] text-[#17242B]">
                  <span className="truncate max-w-[180px]">{currentUid}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(currentUid, 'UID')}
                    aria-label="Copy your UID"
                    className="p-1 rounded hover:bg-[#EAF0F0] cursor-pointer"
                  >
                    {copiedKey === currentUid ? (
                      <Check className="h-3.5 w-3.5 text-[#285B0A]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[#68777D]" />
                    )}
                  </button>
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="space-y-3">
            <CardHeader
              title="Manual Initial-Admin Setup"
              subtitle="Secure Console bootstrap — prevents self-promotion from the browser"
              action={<ShieldCheck className="h-5 w-5 text-[#158B84]" />}
              className="mb-0"
            />
            <ol className="list-decimal list-inside space-y-2 text-[13px] text-[#17242B] leading-relaxed">
              <li>In Firebase Console → <strong>Authentication → Sign-in method</strong>, ensure both <strong>Google</strong> and <strong>Email/Password</strong> are enabled.</li>
              <li>In <strong>Authentication → Settings → Authorized domains</strong>, confirm your preview and production domains are listed.</li>
              <li>Sign in once through the Public Portal so your default <code className="text-[#101D24]">public_user</code> profile is created at <code className="text-[#101D24]">users/{'{uid}'}</code>.</li>
              <li>Open Firestore Database <code className="font-mono text-[11.5px]">{FIREBASE_PROJECT_INFO.databaseId}</code> in project <code className="font-mono text-[12px]">{FIREBASE_PROJECT_INFO.projectId}</code>.</li>
              <li>Update your document <code className="font-mono text-[12px]">users/{'{your-uid}'}</code> and set <code className="font-mono text-[12px]">role</code> to <code className="font-mono text-[12px]">"admin"</code> (or add <code className="font-mono text-[12px]">admins/{'{your-uid}'}</code>).</li>
              <li>Refresh SaafTrack and sign in through the <strong>Admin Portal</strong> to review pending Collector and Facility Operator access requests.</li>
            </ol>
          </Card>
        </div>
      ) : (
        <div className="space-y-5">
          <Card>
            <CardHeader
              title="Official Eco Circuit Color Palette"
              subtitle="Click any swatch to copy its HEX token"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {OFFICIAL_COLOR_TOKENS.map((token) => (
                <button
                  key={token.hex}
                  type="button"
                  onClick={() => handleCopy(token.hex, token.name)}
                  className="group flex flex-col text-left rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] overflow-hidden hover:border-[#39D5CB] transition-colors cursor-pointer"
                >
                  <div className="h-12 w-full border-b border-[#DDE6E5]" style={{backgroundColor: token.hex}} />
                  <div className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#17242B]">{token.name}</span>
                      <span className="font-mono text-[11px] text-[#68777D]">{token.hex}</span>
                    </div>
                    <p className="text-[11.5px] text-[#68777D] leading-snug">{token.role}</p>
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Lifecycle Status Badges" subtitle="Accessible color-paired labels across all workflows" />
            <div className="flex flex-wrap gap-2">
              {ALL_STATUSES.map((status) => (
                <StatusBadge key={status} status={status} />
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

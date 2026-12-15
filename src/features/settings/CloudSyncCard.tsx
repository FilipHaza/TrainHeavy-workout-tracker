import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  KeyRound,
  LogOut,
  RefreshCw,
  Settings2,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatShortDate } from '../../domain/dates';
import { readCustomFirebaseConfig } from '../../lib/firebase';
import { useAppUiStore } from '../../stores/useAppUiStore';
import { useSyncStore } from '../../stores/useSyncStore';

function formatRelativeSyncTime(iso: string | null): string {
  if (!iso) return 'Not synced yet';
  const parsedMs = Date.parse(iso);
  if (!Number.isFinite(parsedMs)) return 'Not synced yet';
  const diffSec = Math.max(0, Math.floor((Date.now() - parsedMs) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return formatShortDate(iso);
}

export function CloudSyncCard() {
  const pushToast = useAppUiStore((s) => s.pushToast);

  const configured = useSyncStore((s) => s.configured);
  const configSource = useSyncStore((s) => s.configSource);
  const projectId = useSyncStore((s) => s.projectId);
  const authReady = useSyncStore((s) => s.authReady);
  const user = useSyncStore((s) => s.user);
  const status = useSyncStore((s) => s.status);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const pendingCount = useSyncStore((s) => s.pendingCount);
  const errorMessage = useSyncStore((s) => s.errorMessage);
  const signIn = useSyncStore((s) => s.signIn);
  const sendPasswordReset = useSyncStore((s) => s.sendPasswordReset);
  const signOut = useSyncStore((s) => s.signOut);
  const triggerSync = useSyncStore((s) => s.triggerSync);
  const saveCustomConfig = useSyncStore((s) => s.saveCustomConfig);
  const clearCustomConfig = useSyncStore((s) => s.clearCustomConfig);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [signOutDialogOpen, setSignOutDialogOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // BYO Custom Firebase Config state (read once in lazy initializers)
  const [initialCustom] = useState(() => readCustomFirebaseConfig());
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [apiKey, setApiKey] = useState(() => initialCustom?.apiKey ?? '');
  const [authDomain, setAuthDomain] = useState(() => initialCustom?.authDomain ?? '');
  const [customProjectId, setCustomProjectId] = useState(() => initialCustom?.projectId ?? '');
  const [appId, setAppId] = useState(() => initialCustom?.appId ?? '');
  const [savingConfig, setSavingConfig] = useState(false);

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      pushToast('Enter your email and password.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email, password);
      setPassword('');
      pushToast('Signed in! Syncing your workouts…', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Sign-in failed.', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      pushToast('Enter your email address first to reset password.', 'warning');
      return;
    }
    setResetSending(true);
    try {
      await sendPasswordReset(email);
      pushToast('Password reset email sent!', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to send reset email.', 'danger');
    } finally {
      setResetSending(false);
    }
  };

  const handleSyncNow = async (forceFullPull = false) => {
    try {
      const ok = await triggerSync({ forceFullPull });
      if (ok) {
        pushToast(forceFullPull ? 'Full cloud resync completed!' : 'Cloud sync complete!', 'success');
      } else {
        pushToast('Offline — changes will sync automatically when online.', 'warning');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Cloud sync failed.', 'danger');
    }
  };

  const handleSaveCustomConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const ok = await saveCustomConfig({
        apiKey,
        authDomain,
        projectId: customProjectId,
        appId,
      });
      if (!ok) {
        pushToast('Please fill in all 4 valid Firebase config fields.', 'warning');
        return;
      }
      setShowCustomForm(false);
      pushToast('Custom Firebase project saved!', 'success');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleClearCustomConfig = async () => {
    await clearCustomConfig();
    setApiKey('');
    setAuthDomain('');
    setCustomProjectId('');
    setAppId('');
    setShowCustomForm(false);
    pushToast('Removed custom Firebase config.', 'info');
  };

  const renderStatusBadge = () => {
    if (!configured) {
      return <Badge tone="neutral">Local Only</Badge>;
    }
    if (!user) {
      return <Badge tone="neutral">Signed Out</Badge>;
    }
    switch (status) {
      case 'syncing':
        return (
          <Badge tone="blue">
            <span className="inline-flex motion-safe:animate-spin" aria-hidden="true">
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
            </span>
            Syncing
          </Badge>
        );
      case 'synced':
        return (
          <Badge tone="emerald">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            Synced
          </Badge>
        );
      case 'offline':
        return (
          <Badge tone="amber">
            <CloudOff className="h-3 w-3" aria-hidden="true" />
            Offline{pendingCount > 0 ? ` · ${pendingCount}` : ''}
          </Badge>
        );
      case 'error':
        return <Badge tone="danger">Sync Error</Badge>;
      default:
        return (
          <Badge tone="blue">
            <Cloud className="h-3 w-3" aria-hidden="true" />
            Ready
          </Badge>
        );
    }
  };

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cloud className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#8E8EA0]">
            Cloud Sync (Firebase)
          </h2>
        </div>
        {renderStatusBadge()}
      </div>

      {/* Case 1: Signed In */}
      {configured && user && (
        <div className="space-y-3">
          <div className="rounded-xl bg-[#1B1B24]/70 p-3 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-[#8E8EA0]">Account</span>
              <span className="min-w-0 truncate font-semibold text-[#F4F4F7]">
                {user.email ?? user.uid}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-[#8E8EA0]">Project</span>
              <span className="min-w-0 truncate font-mono text-[11px] text-[#C4C4D0]">
                {projectId} {configSource === 'custom' ? '(BYO)' : ''}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#8E8EA0]">Last sync</span>
              <span className="font-semibold tabular-nums text-[#F4F4F7]">
                {formatRelativeSyncTime(lastSyncedAt)}
              </span>
            </div>
            {pendingCount > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8E8EA0]">Pending changes</span>
                <span className="font-semibold tabular-nums text-[#F59E0B]">{pendingCount}</span>
              </div>
            )}
          </div>

          {errorMessage && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-2.5 text-xs text-[#F87171]"
            >
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              disabled={status === 'syncing'}
              onClick={() => void handleSyncNow(false)}
            >
              <span
                className={`inline-flex ${status === 'syncing' ? 'motion-safe:animate-spin' : ''}`}
                aria-hidden="true"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              {status === 'syncing' ? 'Syncing…' : 'Sync Now'}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={status === 'syncing'}
              onClick={() => void handleSyncNow(true)}
            >
              Full Resync
            </Button>
          </div>

          <Button
            size="sm"
            variant="ghost"
            className="w-full text-[#8E8EA0] hover:text-[#F87171]"
            onClick={() => setSignOutDialogOpen(true)}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      )}

      {/* Case 2: Configured, Signed Out */}
      {configured && !user && (
        <form onSubmit={(e) => void handleSignIn(e)} className="space-y-3">
          <p className="text-xs leading-relaxed text-[#8E8EA0]">
            Sign in to your personal Firebase account (<span className="font-mono text-[#C4C4D0]">{projectId}</span>)
            to automatically sync workouts, templates, exercises, and bodyweight across devices.
          </p>

          <div className="space-y-2">
            <input
              type="email"
              name="email"
              aria-label="Email"
              autoComplete="email"
              spellCheck={false}
              placeholder="Email…"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#1B1B24] px-3 text-sm text-[#F4F4F7] placeholder:text-[#8E8EA0] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            />
            <input
              type="password"
              name="password"
              aria-label="Password"
              autoComplete="current-password"
              placeholder="Password…"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#1B1B24] px-3 text-sm text-[#F4F4F7] placeholder:text-[#8E8EA0] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-2.5 text-xs text-[#F87171]"
            >
              {errorMessage}
            </div>
          )}

          <div className="flex items-center gap-2">
            <Button type="submit" className="flex-1" disabled={!authReady || submitting}>
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? 'Signing in…' : 'Sign In'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={resetSending}
              onClick={() => void handleForgotPassword()}
            >
              {resetSending ? 'Sending…' : 'Forgot?'}
            </Button>
          </div>
        </form>
      )}

      {/* Case 3: Not Configured */}
      {!configured && (
        <p className="text-xs leading-relaxed text-[#8E8EA0]">
          Running in 100% local offline mode. Want automatic cloud sync? Connect your own free
          Firebase project below (stored locally in this browser only).
        </p>
      )}

      {/* Collapsible BYO Firebase Project section */}
      {!user && (
        <div className="border-t border-white/[0.06] pt-2.5">
          <button
            type="button"
            aria-expanded={showCustomForm}
            onClick={() => setShowCustomForm((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg py-0.5 text-xs font-semibold text-[#8E8EA0] hover:text-[#F4F4F7] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
              {configSource === 'custom'
                ? 'Edit Custom Firebase Project (BYO)'
                : 'Use Custom Firebase Project (BYO)'}
            </span>
            {showCustomForm ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {showCustomForm && (
            <form onSubmit={(e) => void handleSaveCustomConfig(e)} className="mt-3 space-y-2">
              <input
                type="text"
                name="firebaseApiKey"
                aria-label="Firebase API Key"
                autoComplete="off"
                spellCheck={false}
                placeholder="apiKey (AIza…)"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="h-9 w-full rounded-xl border border-white/[0.1] bg-[#1B1B24] px-3 text-xs font-mono text-[#F4F4F7] placeholder:text-[#8E8EA0] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              />
              <input
                type="text"
                name="firebaseAuthDomain"
                aria-label="Firebase Auth Domain"
                autoComplete="off"
                spellCheck={false}
                placeholder="authDomain (your-app.firebaseapp.com)"
                value={authDomain}
                onChange={(e) => setAuthDomain(e.target.value)}
                className="h-9 w-full rounded-xl border border-white/[0.1] bg-[#1B1B24] px-3 text-xs font-mono text-[#F4F4F7] placeholder:text-[#8E8EA0] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              />
              <input
                type="text"
                name="firebaseProjectId"
                aria-label="Firebase Project ID"
                autoComplete="off"
                spellCheck={false}
                placeholder="projectId (your-app)"
                value={customProjectId}
                onChange={(e) => setCustomProjectId(e.target.value)}
                className="h-9 w-full rounded-xl border border-white/[0.1] bg-[#1B1B24] px-3 text-xs font-mono text-[#F4F4F7] placeholder:text-[#8E8EA0] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              />
              <input
                type="text"
                name="firebaseAppId"
                aria-label="Firebase App ID"
                autoComplete="off"
                spellCheck={false}
                placeholder="appId (1:…:web:…)"
                value={appId}
                onChange={(e) => setAppId(e.target.value)}
                className="h-9 w-full rounded-xl border border-white/[0.1] bg-[#1B1B24] px-3 text-xs font-mono text-[#F4F4F7] placeholder:text-[#8E8EA0] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              />

              <div className="flex gap-2 pt-1">
                <Button type="submit" size="sm" className="flex-1" disabled={savingConfig}>
                  {savingConfig ? 'Saving…' : 'Save Config'}
                </Button>
                {configSource === 'custom' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    onClick={() => setConfirmResetOpen(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset
                  </Button>
                )}
              </div>
            </form>
          )}
        </div>
      )}

      {/* Reset custom Firebase config confirmation */}
      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Custom Firebase Config?"
        description="The custom Firebase project will be removed from this browser. Local workout data is kept."
        confirmLabel="Reset"
        variant="danger"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          setConfirmResetOpen(false);
          void handleClearCustomConfig();
        }}
      />

      {/* Sign Out Confirmation */}
      <ConfirmDialog
        open={signOutDialogOpen}
        title="Sign Out of Cloud Sync?"
        description="Your cloud data stays safe in Firebase. You can keep a local copy on this device or wipe local data if this is a shared device."
        confirmLabel="Sign Out & Keep Local"
        cancelLabel="Cancel"
        onCancel={() => setSignOutDialogOpen(false)}
        onConfirm={() => {
          setSignOutDialogOpen(false);
          void signOut(false).then(() => pushToast('Signed out (local data kept).', 'info'));
        }}
        extraActionLabel="Sign Out & Clear Local Data"
        onExtraAction={() => {
          setSignOutDialogOpen(false);
          void signOut(true).then(() => pushToast('Signed out and local data cleared.', 'info'));
        }}
      />
    </section>
  );
}

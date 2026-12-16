import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  HardDrive,
  Share2,
  Smartphone,
  Upload,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useId, useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { NumericInput } from '../../components/ui/NumericInput';
import { db } from '../../data/db';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { buildBackupPayload, countWorkoutsSinceBackup, workoutsToCsv } from '../../domain/backup';
import { formatShortDateWithYear } from '../../domain/dates';
import { getPersistentStorageStatus, isWakeLockSupported } from '../../lib/pwa';
import { useAppUiStore } from '../../stores/useAppUiStore';
import { useRestTimerStore } from '../../stores/useRestTimerStore';
import { CloudSyncCard } from './CloudSyncCard';
import { LegalAboutCard } from './LegalAboutCard';
const ImportModal = lazy(() =>
  import('./ImportModal').then((m) => ({ default: m.ImportModal })),
);

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const EFFORT_SCALE_OPTIONS = [
  { key: 'rpe', label: 'RPE (6–10)' },
  { key: 'rir', label: 'RIR (Reps Left)' },
] as const;

export function SettingsPage() {
  const pushToast = useAppUiStore((s) => s.pushToast);
  const syncTimerPrefs = useRestTimerStore((s) => s.syncPrefs);
  const restTimerLabelId = useId();

  const settings = useLiveQuery(async () => settingsRepo.get(), []);
  const liveWorkoutsSinceBackup = useLiveQuery(async () => {
    if (!settings) return 0;
    const allWorkouts = await db.workouts.toArray();
    return countWorkoutsSinceBackup(allWorkouts, settings.lastBackupAt);
  }, [settings?.lastBackupAt]);
  const [storageStatus, setStorageStatus] = useState<'persisted' | 'standard' | 'unsupported'>('standard');
  const [importOpen, setImportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const handleCloseImport = useCallback(() => setImportOpen(false), []);

  useEffect(() => {
    void getPersistentStorageStatus().then(setStorageStatus);
  }, []);

  if (!settings) return null;

  const workoutsSinceBackup = liveWorkoutsSinceBackup ?? 0;
  const daysSinceBackup = settings.lastBackupAt
    ? Math.floor((Date.now() - new Date(settings.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24))
    : null;
  const backupDue =
    workoutsSinceBackup >= 10 || (daysSinceBackup !== null && daysSinceBackup >= 14);

  const handleJsonBackup = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await runJsonBackup();
    } catch (err) {
      pushToast(err instanceof Error ? `Backup failed: ${err.message}` : 'Backup failed.', 'danger');
    } finally {
      setExporting(false);
    }
  };

  const runJsonBackup = async () => {
    const [exercises, templates, workouts, bodyWeightEntries, currentSettings] = await Promise.all([
      db.exercises.toArray(),
      db.templates.toArray(),
      db.workouts.toArray(),
      db.bodyWeightEntries.toArray(),
      settingsRepo.get(),
    ]);

    const payload = buildBackupPayload({
      exercises,
      templates,
      workouts,
      bodyWeightEntries,
      settings: currentSettings,
    });

    const dateTag = new Date().toISOString().slice(0, 10);
    const filename = `trainheavy-backup-${dateTag}.json`;
    const jsonString = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });

    // Prefer native Web Share API on mobile so user can save directly to Files/iCloud/Drive
    let shared = false;
    try {
      const file = new File([blob], filename, { type: 'application/json' });
      if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: 'TrainHeavy Backup',
          files: [file],
        });
        shared = true;
      }
    } catch (err) {
      // If user canceled share sheet, don't force duplicate download
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
    }

    if (!shared) {
      downloadBlob(blob, filename);
    }

    await settingsRepo.markBackupCompleted();
    pushToast('JSON backup saved!', 'success');
  };

  const handleCsvExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const workouts = await db.workouts.toArray();
      const csv = workoutsToCsv(workouts);
      const dateTag = new Date().toISOString().slice(0, 10);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      downloadBlob(blob, `trainheavy-workouts-${dateTag}.csv`);
      pushToast('Workouts exported to CSV', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? `Export failed: ${err.message}` : 'Export failed.', 'danger');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-balance text-xl font-extrabold tracking-tight text-[#F4F4F7]">Settings</h1>
        <p className="text-xs text-[#8E8EA0]">Cloud sync, training preferences &amp; backups</p>
      </header>

      {/* Automatic Cloud Sync (Firebase) */}
      <CloudSyncCard />

      {/* Training Preferences */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#8E8EA0]">
          Training Preferences
        </h2>

        {/* Effort Scale: RPE vs RIR */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[#F4F4F7]">Effort Scale</span>
            <span className="text-xs text-[#8E8EA0]">
              {settings.effortScale === 'rpe' ? 'RPE (6–10)' : 'RIR (0–4)'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {EFFORT_SCALE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                aria-pressed={settings.effortScale === opt.key}
                onClick={() => void settingsRepo.update({ effortScale: opt.key })}
                className={`h-10 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                  settings.effortScale === opt.key
                    ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                    : 'border-white/[0.08] bg-[#1B1B24] text-[#8E8EA0] hover:text-[#F4F4F7]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Default Rest Timer */}
        <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
          <div>
            <div id={restTimerLabelId} className="text-sm font-semibold text-[#F4F4F7]">
              Default Rest Timer (sec)
            </div>
            <div className="text-xs text-[#8E8EA0]">Used when an exercise has no custom rest</div>
          </div>
          <div className="w-20">
            <NumericInput
              mode="integer"
              value={settings.defaultRestSec}
              min={15}
              max={600}
              ariaLabel="Default rest timer seconds"
              onCommit={(val) => {
                if (val !== null && val >= 15) {
                  void settingsRepo.update({ defaultRestSec: val });
                }
              }}
            />
          </div>
        </div>

        {/* Auto-start Rest Timer */}
        <label className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3 cursor-pointer">
          <div>
            <div className="text-sm font-semibold text-[#F4F4F7]">Auto-Start Rest Timer</div>
            <div className="text-xs text-[#8E8EA0]">Start countdown when checking off a set</div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoStartRestTimer}
            onChange={(e) => void settingsRepo.update({ autoStartRestTimer: e.target.checked })}
            className="h-5 w-5 accent-[#3B82F6] cursor-pointer"
          />
        </label>

        {/* Keep Screen Awake */}
        <label className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3 cursor-pointer">
          <div>
            <div className="text-sm font-semibold text-[#F4F4F7]">Wake Lock During Rest</div>
            <div className="text-xs text-[#8E8EA0]">
              {isWakeLockSupported()
                ? 'Keep screen on while rest countdown runs'
                : 'Not supported in this browser'}
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.wakeLockDuringRest}
            disabled={!isWakeLockSupported()}
            onChange={(e) => {
              const checked = e.target.checked;
              syncTimerPrefs({ keepAwake: checked });
              void settingsRepo.update({ wakeLockDuringRest: checked });
            }}
            className="h-5 w-5 accent-[#3B82F6] cursor-pointer"
          />
        </label>

        {/* Timer Sound & Haptics */}
        <label className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3 cursor-pointer">
          <div>
            <div className="text-sm font-semibold text-[#F4F4F7]">Rest Completion Chime</div>
            <div className="text-xs text-[#8E8EA0]">Chime &amp; vibrate when rest finishes in foreground</div>
          </div>
          <input
            type="checkbox"
            checked={settings.timerSoundEnabled}
            onChange={(e) => {
              const checked = e.target.checked;
              syncTimerPrefs({ soundEnabled: checked });
              void settingsRepo.update({ timerSoundEnabled: checked });
            }}
            className="h-5 w-5 accent-[#3B82F6] cursor-pointer"
          />
        </label>
      </section>

      {/* Backup & Export */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#8E8EA0]">
            Backup &amp; Export
          </h2>
          {backupDue && (
            <Badge tone="amber">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              Backup Due
            </Badge>
          )}
        </div>

        <div className="rounded-xl bg-[#1B1B24]/70 px-3.5 py-2.5 text-xs text-[#C4C4D0] space-y-1">
          <div className="flex justify-between">
            <span className="text-[#8E8EA0]">Last JSON backup</span>
            <span className="font-semibold text-[#F4F4F7]">
              {settings.lastBackupAt ? formatShortDateWithYear(settings.lastBackupAt) : 'Never'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8E8EA0]">Workouts since backup</span>
            <span className="font-semibold tabular-nums text-[#F4F4F7]">
              {workoutsSinceBackup}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          <Button className="w-full" disabled={exporting} onClick={handleJsonBackup}>
            <Share2 className="h-4 w-4" aria-hidden="true" />
            Backup Data (JSON)
          </Button>
          <Button variant="secondary" className="w-full" disabled={exporting} onClick={handleCsvExport}>
            <FileSpreadsheet className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
            Export Workouts (CSV)
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => setImportOpen(true)}>
            <Upload className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
            Import Workouts (CSV / JSON)
          </Button>
        </div>
      </section>

      {/* PWA & Storage Status */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-3 text-xs">
        <h2 className="font-bold uppercase tracking-wider text-[#8E8EA0]">Offline &amp; Storage</h2>

        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[#C4C4D0]">
            <HardDrive className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
            Browser Persistent Storage
          </span>
          <Badge tone={storageStatus === 'persisted' ? 'emerald' : 'neutral'}>
            {storageStatus === 'persisted'
              ? 'Persistent'
              : storageStatus === 'standard'
                ? 'Standard'
                : 'Browser Default'}
          </Badge>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl bg-[#1B1B24]/60 p-3 text-[#8E8EA0] leading-relaxed">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" aria-hidden="true" />
          <span>
            <strong className="text-[#F4F4F7]">Install TrainHeavy:</strong> On iOS Safari tap{' '}
            <span className="text-[#F4F4F7]">Share → Add to Home Screen</span>. On Android Chrome
            tap <span className="text-[#F4F4F7]">Menu → Install App</span> for full-screen offline
            gym mode.
          </span>
        </div>

        <div className="flex items-center justify-between pt-1 text-[11px] text-[#555568]">
          <span>TrainHeavy PWA v{__APP_VERSION__}</span>
          <span className="inline-flex items-center gap-1">
            <Download className="h-3 w-3" aria-hidden="true" />
            Metric (kg) · Local IndexedDB
          </span>
        </div>
      </section>

      {/* About, Privacy & Open-Source Licenses */}
      <LegalAboutCard />

      {importOpen ? (
        <Suspense fallback={null}>
          <ImportModal open onClose={handleCloseImport} />
        </Suspense>
      ) : null}
    </div>
  );
}

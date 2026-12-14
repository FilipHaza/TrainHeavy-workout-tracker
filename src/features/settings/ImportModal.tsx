import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Copy, FileSpreadsheet, FileUp, Sparkles, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { db } from '../../data/db';
import { workoutRepo } from '../../data/repositories/workoutRepo';
import { validateBackupPayload, type BackupValidationResult } from '../../domain/backup';
import {
  ARROW_AI_EXTRACTION_PROMPT,
  buildWorkoutsFromCsvRows,
  detectCsvColumnMapping,
  matchExercisesToLibrary,
  parseCsvText,
  type CsvColumnMapping,
  type ExerciseMatchSuggestion,
} from '../../domain/importer';
import { parseDecimalInput } from '../../domain/numbers';
import { TRACKING_TYPE_LABELS, type TrackingType } from '../../domain/types';
import { useAppUiStore } from '../../stores/useAppUiStore';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
}

type ImportTab = 'arrow_csv' | 'json_backup';

const TRACKING_TYPES: TrackingType[] = [
  'weight_reps',
  'bodyweight_reps',
  'weighted_bodyweight',
  'assisted_bodyweight',
  'duration',
  'weighted_duration',
];

export function ImportModal({ open, onClose }: ImportModalProps) {
  const pushToast = useAppUiStore((s) => s.pushToast);

  const [tab, setTab] = useState<ImportTab>('arrow_csv');

  // JSON Backup state
  const [jsonValidation, setJsonValidation] = useState<BackupValidationResult | null>(null);
  const [jsonMode, setJsonMode] = useState<'merge' | 'replace'>('merge');
  const [importing, setImporting] = useState(false);

  // CSV / Arrow state
  const [rawCsv, setRawCsv] = useState('');
  const [csvStep, setCsvStep] = useState<'input' | 'map' | 'preview'>('input');
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lbs'>('kg');
  const [mapping, setMapping] = useState<CsvColumnMapping | null>(null);
  const [suggestions, setSuggestions] = useState<ExerciseMatchSuggestion[]>([]);
  const [promptCopied, setPromptCopied] = useState(false);

  const exercises = useLiveQuery(async () => {
    const all = await db.exercises.toArray();
    return all
      .filter((e) => e.deletedAt === null)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, []);

  const parsedCsv = useMemo(() => parseCsvText(rawCsv), [rawCsv]);

  const previewBuild = useMemo(() => {
    if (!mapping || !exercises || parsedCsv.rows.length === 0) return null;
    return buildWorkoutsFromCsvRows({
      rows: parsedCsv.rows,
      mapping,
      suggestions,
      library: exercises,
      weightUnit,
    });
  }, [mapping, exercises, parsedCsv.rows, suggestions, weightUnit]);

  const resetAll = () => {
    setJsonValidation(null);
    setRawCsv('');
    setCsvStep('input');
    setMapping(null);
    setSuggestions([]);
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const handleJsonFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setJsonValidation(validateBackupPayload(text));
  };

  const handleConfirmJsonImport = async () => {
    if (!jsonValidation?.valid || !jsonValidation.payload) return;
    setImporting(true);
    try {
      await workoutRepo.importJsonBackup(jsonValidation.payload, jsonMode);
      pushToast('Backup restored successfully!', 'success');
      handleClose();
    } finally {
      setImporting(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(ARROW_AI_EXTRACTION_PROMPT);
      setPromptCopied(true);
      pushToast('AI extraction prompt copied!', 'success');
      setTimeout(() => setPromptCopied(false), 2500);
    } catch {
      pushToast('Could not copy automatically; copy manually from below.', 'warning');
    }
  };

  const handleCsvFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setRawCsv(text);
  };

  const handleProceedToMap = () => {
    if (parsedCsv.headers.length === 0 || parsedCsv.rows.length === 0) {
      pushToast('Could not find valid CSV rows. Check your text or file.', 'warning');
      return;
    }
    const detected = detectCsvColumnMapping(parsedCsv.headers);
    setMapping(detected);
    setCsvStep('map');
  };

  const handleProceedToPreview = () => {
    if (!mapping?.exercise) {
      pushToast('Select which column contains Exercise names.', 'warning');
      return;
    }

    const sampleStats = new Map<
      string,
      { hasNegativeWeight: boolean; hasPositiveWeight: boolean; hasDuration: boolean; hasReps: boolean }
    >();
    const uniqueNames: string[] = [];

    for (const row of parsedCsv.rows) {
      const name = row[mapping.exercise]?.trim();
      if (!name) continue;
      if (!sampleStats.has(name)) {
        uniqueNames.push(name);
        sampleStats.set(name, {
          hasNegativeWeight: false,
          hasPositiveWeight: false,
          hasDuration: false,
          hasReps: false,
        });
      }
      const stat = sampleStats.get(name)!;
      if (mapping.weight) {
        const w = parseDecimalInput(row[mapping.weight] ?? '');
        if (w !== null) {
          if (w < 0) stat.hasNegativeWeight = true;
          else if (w > 0) stat.hasPositiveWeight = true;
        }
      }
      if (mapping.durationSec && (row[mapping.durationSec] ?? '').trim()) {
        stat.hasDuration = true;
      }
      if (mapping.reps && (row[mapping.reps] ?? '').trim()) {
        stat.hasReps = true;
      }
    }

    const matched = matchExercisesToLibrary(uniqueNames, exercises ?? [], sampleStats);
    setSuggestions(matched);
    setCsvStep('preview');
  };

  const handleCommitCsvImport = async () => {
    if (!previewBuild || previewBuild.workouts.length === 0) return;
    setImporting(true);
    try {
      await workoutRepo.importCsvWorkouts(previewBuild.workouts, previewBuild.newCustomExercises);
      pushToast(
        `Imported ${previewBuild.workouts.length} workouts (${previewBuild.totalSets} sets)!`,
        'success',
      );
      handleClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title="Import Data"
      subtitle="Restore JSON backup or import from Arrow / CSV"
      maxHeightClass="max-h-[92dvh]"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.08] bg-[#1B1B24] p-1">
          <button
            type="button"
            onClick={() => setTab('arrow_csv')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'arrow_csv' ? 'bg-[#3B82F6] text-white' : 'text-[#8E8EA0]'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Arrow / CSV
          </button>
          <button
            type="button"
            onClick={() => setTab('json_backup')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'json_backup' ? 'bg-[#3B82F6] text-white' : 'text-[#8E8EA0]'
            }`}
          >
            <FileUp className="h-3.5 w-3.5" />
            JSON Backup
          </button>
        </div>

        {/* TAB 1: ARROW / CSV */}
        {tab === 'arrow_csv' && (
          <div className="space-y-4">
            {csvStep === 'input' && (
              <>
                <div className="rounded-2xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#60A5FA]">
                    <Sparkles className="h-4 w-4" />
                    Migrating from Arrow: Workout &amp; Macro Tracker
                  </div>
                  <p className="text-xs leading-relaxed text-[#C4C4D0]">
                    Arrow has no direct CSV export button yet. You can either request your data from{' '}
                    <span className="font-semibold text-[#F4F4F7]">support@arrowfitnessapp.com</span>{' '}
                    or upload screenshots of your Arrow workouts to ChatGPT/Gemini/Claude using our
                    ready-made extraction prompt and paste the CSV below:
                  </p>
                  <Button size="sm" variant="secondary" className="w-full" onClick={handleCopyPrompt}>
                    {promptCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#10B981]" />
                        Copied AI Extraction Prompt
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy AI Extraction Prompt
                      </>
                    )}
                  </Button>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
                    Upload CSV File
                  </label>
                  <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.18] bg-[#1B1B24]/60 text-xs font-semibold text-[#C4C4D0] hover:border-[#3B82F6]">
                    <Upload className="h-4 w-4 text-[#3B82F6]" />
                    Choose .csv file
                    <input
                      type="file"
                      accept=".csv,text/csv,text/plain"
                      onChange={(e) => void handleCsvFile(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
                    Or Paste CSV Text
                  </label>
                  <textarea
                    value={rawCsv}
                    onChange={(e) => setRawCsv(e.target.value)}
                    rows={5}
                    placeholder="date,workout_name,exercise,set_type,weight_kg,reps,duration_sec,rir,notes&#10;2026-10-01,Upper A,Barbell Bench Press,working,80,8,,1.5,"
                    className="w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] p-3 font-mono text-xs text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>

                <Button className="w-full" disabled={!rawCsv.trim()} onClick={handleProceedToMap}>
                  Continue to Column Mapping ({parsedCsv.rows.length} rows detected)
                </Button>
              </>
            )}

            {csvStep === 'map' && mapping && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#8E8EA0]">
                    Map CSV Columns
                  </span>
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-[#8E8EA0]">Source weights:</span>
                    {(['kg', 'lbs'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setWeightUnit(u)}
                        className={`rounded-md px-2 py-0.5 font-bold uppercase cursor-pointer ${
                          weightUnit === u ? 'bg-[#3B82F6] text-white' : 'bg-[#1B1B24] text-[#8E8EA0]'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      { key: 'date', label: 'Date' },
                      { key: 'workoutName', label: 'Workout Name' },
                      { key: 'exercise', label: 'Exercise *' },
                      { key: 'setType', label: 'Set Type' },
                      { key: 'weight', label: 'Weight' },
                      { key: 'reps', label: 'Reps' },
                      { key: 'durationSec', label: 'Duration (sec)' },
                      { key: 'rpe', label: 'RPE' },
                      { key: 'rir', label: 'RIR' },
                      { key: 'notes', label: 'Notes' },
                    ] as const
                  ).map(({ key, label }) => (
                    <div key={key}>
                      <label className="mb-1 block text-[11px] font-semibold text-[#8E8EA0]">
                        {label}
                      </label>
                      <select
                        value={mapping[key] ?? ''}
                        onChange={(e) =>
                          setMapping({ ...mapping, [key]: e.target.value || null })
                        }
                        className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#1B1B24] px-2 text-xs text-[#F4F4F7] focus:outline-none"
                      >
                        <option value="" className="bg-[#121217]">
                          — Ignore —
                        </option>
                        {parsedCsv.headers.map((h) => (
                          <option key={h} value={h} className="bg-[#121217]">
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 pt-2">
                  <Button variant="secondary" className="flex-1" onClick={() => setCsvStep('input')}>
                    Back
                  </Button>
                  <Button className="flex-1" onClick={handleProceedToPreview}>
                    Match Exercises
                  </Button>
                </div>
              </div>
            )}

            {csvStep === 'preview' && previewBuild && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-white/[0.08] bg-[#1B1B24] p-2.5 text-center">
                    <div className="text-[10px] font-semibold uppercase text-[#8E8EA0]">Workouts</div>
                    <div className="mt-0.5 text-base font-extrabold tabular-nums text-[#F4F4F7]">
                      {previewBuild.workouts.length}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#1B1B24] p-2.5 text-center">
                    <div className="text-[10px] font-semibold uppercase text-[#8E8EA0]">Sets</div>
                    <div className="mt-0.5 text-base font-extrabold tabular-nums text-[#F4F4F7]">
                      {previewBuild.totalSets}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#1B1B24] p-2.5 text-center">
                    <div className="text-[10px] font-semibold uppercase text-[#8E8EA0]">New Custom</div>
                    <div className="mt-0.5 text-base font-extrabold tabular-nums text-[#38BDF8]">
                      {previewBuild.newCustomExercises.length}
                    </div>
                  </div>
                </div>

                {previewBuild.earliestDate && (
                  <div className="text-center text-xs text-[#8E8EA0]">
                    Date range: <span className="font-semibold text-[#F4F4F7]">{previewBuild.earliestDate}</span> →{' '}
                    <span className="font-semibold text-[#F4F4F7]">{previewBuild.latestDate}</span>
                  </div>
                )}

                <div className="max-h-52 space-y-2 overflow-y-auto pr-0.5">
                  {suggestions.map((sug, idx) => (
                    <div
                      key={sug.rawName}
                      className="rounded-xl border border-white/[0.08] bg-[#1B1B24]/60 p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-[#F4F4F7]">
                          {sug.rawName}
                        </span>
                        <Badge tone={sug.matchedExerciseId ? 'emerald' : 'cyan'}>
                          {sug.matchedExerciseId ? 'Matched' : 'New Custom'}
                        </Badge>
                      </div>
                      <select
                        value={sug.matchedExerciseId ?? '__custom__'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSuggestions((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    matchedExerciseId: val === '__custom__' ? null : val,
                                  }
                                : item,
                            ),
                          );
                        }}
                        className="h-8 w-full rounded-lg border border-white/[0.08] bg-[#121217] px-2 text-xs text-[#C4C4D0]"
                      >
                        <option value="__custom__">+ Create custom exercise &ldquo;{sug.rawName}&rdquo;</option>
                        {(exercises ?? []).map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.name}
                          </option>
                        ))}
                      </select>
                      {!sug.matchedExerciseId && (
                        <select
                          value={sug.customTrackingType}
                          onChange={(e) => {
                            const tt = e.target.value as TrackingType;
                            setSuggestions((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, customTrackingType: tt } : item,
                              ),
                            );
                          }}
                          className="h-8 w-full rounded-lg border border-white/[0.08] bg-[#121217] px-2 text-[11px] text-[#60A5FA]"
                        >
                          {TRACKING_TYPES.map((t) => (
                            <option key={t} value={t}>
                              Mode: {TRACKING_TYPE_LABELS[t]}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 pt-1">
                  <Button variant="secondary" className="flex-1" onClick={() => setCsvStep('map')}>
                    Back
                  </Button>
                  <Button
                    variant="success"
                    className="flex-1"
                    disabled={importing || previewBuild.workouts.length === 0}
                    onClick={handleCommitCsvImport}
                  >
                    {importing ? 'Importing...' : 'Confirm Import'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: TRAINHEAVY JSON BACKUP */}
        {tab === 'json_backup' && (
          <div className="space-y-4">
            <label className="flex h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-white/[0.18] bg-[#1B1B24]/50 text-xs font-semibold text-[#C4C4D0] hover:border-[#3B82F6]">
              <Upload className="h-5 w-5 text-[#3B82F6]" />
              <span>Select TrainHeavy .json backup file</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleJsonFile(e.target.files?.[0])}
                className="hidden"
              />
            </label>

            {jsonValidation && !jsonValidation.valid && (
              <div className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-3 text-xs text-[#F87171]">
                {jsonValidation.error}
              </div>
            )}

            {jsonValidation?.valid && jsonValidation.stats && (
              <div className="space-y-3 rounded-2xl border border-[#10B981]/30 bg-[#10B981]/10 p-4">
                <div className="text-xs font-bold text-[#34D399]">Valid TrainHeavy Backup Found</div>
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-[#121217] p-2">
                    <div className="text-[#8E8EA0]">Exercises</div>
                    <div className="font-bold tabular-nums text-[#F4F4F7]">
                      {jsonValidation.stats.exercises}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#121217] p-2">
                    <div className="text-[#8E8EA0]">Templates</div>
                    <div className="font-bold tabular-nums text-[#F4F4F7]">
                      {jsonValidation.stats.templates}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#121217] p-2">
                    <div className="text-[#8E8EA0]">Workouts</div>
                    <div className="font-bold tabular-nums text-[#F4F4F7]">
                      {jsonValidation.stats.completedWorkouts}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#121217] p-2">
                    <div className="text-[#8E8EA0]">Weights</div>
                    <div className="font-bold tabular-nums text-[#10B981]">
                      {jsonValidation.stats.bodyWeightEntries}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setJsonMode('merge')}
                    className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer ${
                      jsonMode === 'merge'
                        ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                        : 'border-white/[0.1] bg-[#121217] text-[#8E8EA0]'
                    }`}
                  >
                    Merge with Existing
                  </button>
                  <button
                    type="button"
                    onClick={() => setJsonMode('replace')}
                    className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer ${
                      jsonMode === 'replace'
                        ? 'border-[#EF4444] bg-[#EF4444]/20 text-[#F87171]'
                        : 'border-white/[0.1] bg-[#121217] text-[#8E8EA0]'
                    }`}
                  >
                    Replace All Data
                  </button>
                </div>

                <Button
                  variant="success"
                  className="w-full"
                  disabled={importing}
                  onClick={handleConfirmJsonImport}
                >
                  {importing ? 'Restoring...' : 'Restore Backup'}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

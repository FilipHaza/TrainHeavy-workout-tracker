import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Copy, FileSpreadsheet, FileUp, Sparkles, Upload } from 'lucide-react';
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { db } from '../../data/db';
import { workoutRepo } from '../../data/repositories/workoutRepo';
import {
  MAX_IMPORT_FILE_BYTES,
  validateBackupPayload,
  type BackupValidationResult,
} from '../../domain/backup';
import {
  AI_WORKOUT_EXTRACTION_PROMPT,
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
import { JsonBackupImportTab } from './JsonBackupImportTab';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
}

type ImportTab = 'csv' | 'json_backup';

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

  const [tab, setTab] = useState<ImportTab>('csv');

  // JSON Backup state
  const [jsonValidation, setJsonValidation] = useState<BackupValidationResult | null>(null);
  const [jsonMode, setJsonMode] = useState<'merge' | 'replace'>('merge');
  const [importing, setImporting] = useState(false);

  // CSV state
  const [rawCsv, setRawCsv] = useState('');
  const [csvStep, setCsvStep] = useState<'input' | 'map' | 'preview'>('input');
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lbs'>('kg');
  const [mapping, setMapping] = useState<CsvColumnMapping | null>(null);
  const [suggestions, setSuggestions] = useState<ExerciseMatchSuggestion[]>([]);
  const [promptCopied, setPromptCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const csvTextareaId = useId();

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const deferredCsv = useDeferredValue(rawCsv);

  const exercises = useLiveQuery(async () => {
    const all = await db.exercises.toArray();
    return all
      .filter((e) => e.deletedAt === null)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, []);

  const parsedCsv = useMemo(() => parseCsvText(deferredCsv), [deferredCsv]);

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
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setJsonValidation({
        valid: false,
        error: 'Backup file exceeds the 20 MB size limit.',
      });
      return;
    }
    try {
      const text = await file.text();
      setJsonValidation(validateBackupPayload(text));
    } catch {
      setJsonValidation({
        valid: false,
        error: 'Failed to read the selected file.',
      });
    }
  };

  const handleConfirmJsonImport = async () => {
    if (!jsonValidation?.valid || !jsonValidation.payload) return;
    setImporting(true);
    try {
      await workoutRepo.importJsonBackup(jsonValidation.payload, jsonMode);
      pushToast('Backup restored successfully!', 'success');
      handleClose();
    } catch (err) {
      pushToast(
        err instanceof Error ? `Backup restore failed: ${err.message}` : 'Backup restore failed.',
        'danger',
      );
    } finally {
      setImporting(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_WORKOUT_EXTRACTION_PROMPT);
      setPromptCopied(true);
      pushToast('AI extraction prompt copied!', 'success');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setPromptCopied(false), 2500);
    } catch {
      pushToast('Could not copy automatically; copy manually from below.', 'warning');
    }
  };

  const handleCsvFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      pushToast('CSV file exceeds the 20 MB size limit.', 'warning');
      return;
    }
    try {
      const text = await file.text();
      setRawCsv(text);
    } catch {
      pushToast('Failed to read the selected CSV file.', 'danger');
    }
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
    } catch (err) {
      pushToast(
        err instanceof Error ? `CSV import failed: ${err.message}` : 'CSV import failed.',
        'danger',
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title="Import Data"
      subtitle="Restore JSON backup or import workouts from CSV"
      maxHeightClass="max-h-[92dvh]"
    >
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Import format"
          className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.08] bg-[#1B1B24] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'csv'}
            onClick={() => setTab('csv')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'csv' ? 'bg-[#3B82F6] text-white' : 'text-[#8E8EA0] hover:text-[#F4F4F7]'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            CSV / AI Import
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'json_backup'}
            onClick={() => setTab('json_backup')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'json_backup'
                ? 'bg-[#3B82F6] text-white'
                : 'text-[#8E8EA0] hover:text-[#F4F4F7]'
            }`}
          >
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            JSON Backup
          </button>
        </div>

        {/* TAB 1: CSV / AI IMPORT */}
        {tab === 'csv' && (
          <div className="space-y-4">
            {csvStep === 'input' && (
              <>
                <div className="rounded-2xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#60A5FA]">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Migrating from another workout app?
                  </div>
                  <p className="text-xs leading-relaxed text-[#C4C4D0]">
                    Export your workout history as CSV from your previous app and upload or paste it
                    below. If your app does not offer direct CSV export, copy the prompt below and
                    ask your preferred AI assistant to convert screenshots of your own workout logs
                    into CSV:
                  </p>
                  <Button size="sm" variant="secondary" className="w-full" onClick={handleCopyPrompt}>
                    {promptCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                        Copied AI Extraction Prompt
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy AI Extraction Prompt
                      </>
                    )}
                  </Button>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
                    Upload CSV File
                  </span>
                  <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.18] bg-[#1B1B24]/60 text-xs font-semibold text-[#C4C4D0] hover:border-[#3B82F6] focus-within:ring-2 focus-within:ring-[#3B82F6]">
                    <Upload className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
                    Choose .csv file
                    <input
                      type="file"
                      accept=".csv,text/csv,text/plain"
                      onChange={(e) => {
                        void handleCsvFile(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>

                <div>
                  <label
                    htmlFor={csvTextareaId}
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]"
                  >
                    Or Paste CSV Text
                  </label>
                  <textarea
                    id={csvTextareaId}
                    name="rawCsv"
                    spellCheck={false}
                    value={rawCsv}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (next.length > MAX_IMPORT_FILE_BYTES) {
                        pushToast('Pasted CSV exceeds the 20 MB size limit.', 'warning');
                        return;
                      }
                      setRawCsv(next);
                    }}
                    rows={5}
                    placeholder="date,workout_name,exercise,set_type,weight_kg,reps,duration_sec,rir,notes&#10;2026-10-01,Upper A,Barbell Bench Press,working,80,8,,1.5,"
                    className="w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] p-3 font-mono text-xs text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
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
                        aria-pressed={weightUnit === u}
                        onClick={() => setWeightUnit(u)}
                        className={`rounded-md px-2 py-0.5 font-bold uppercase cursor-pointer ${
                          weightUnit === u
                            ? 'bg-[#3B82F6] text-white'
                            : 'bg-[#1B1B24] text-[#8E8EA0] hover:text-[#F4F4F7]'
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
                      <label
                        htmlFor={`csv-col-${key}`}
                        className="mb-1 block text-[11px] font-semibold text-[#8E8EA0]"
                      >
                        {label}
                      </label>
                      <select
                        id={`csv-col-${key}`}
                        name={`csvCol-${key}`}
                        value={mapping[key] ?? ''}
                        onChange={(e) =>
                          setMapping((prev) =>
                            prev ? { ...prev, [key]: e.target.value || null } : prev,
                          )
                        }
                        className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#1B1B24] px-2 text-xs text-[#F4F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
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
                      className="content-auto rounded-xl border border-white/[0.08] bg-[#1B1B24]/60 p-2.5 space-y-1.5"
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
                        aria-label={`Match exercise for ${sug.rawName}`}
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
                        <option value="__custom__">+ Create custom exercise “{sug.rawName}”</option>
                        {(exercises ?? []).map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.name}
                          </option>
                        ))}
                      </select>
                      {!sug.matchedExerciseId && (
                        <select
                          aria-label={`Tracking mode for ${sug.rawName}`}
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
                    {importing ? 'Importing…' : 'Confirm Import'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: TRAINHEAVY JSON BACKUP */}
        {tab === 'json_backup' && (
          <JsonBackupImportTab
            validation={jsonValidation}
            mode={jsonMode}
            importing={importing}
            onSelectFile={(file) => void handleJsonFile(file)}
            onChangeMode={setJsonMode}
            onConfirm={() => void handleConfirmJsonImport()}
          />
        )}
      </div>
    </BottomSheet>
  );
}

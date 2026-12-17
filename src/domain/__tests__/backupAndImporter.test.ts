import { describe, expect, it } from 'vitest';
import {
  buildBackupPayload,
  countWorkoutsSinceBackup,
  escapeCsvCell,
  MAX_IMPORT_FILE_BYTES,
  sanitizeBackupSettings,
  validateBackupPayload,
  workoutsToCsv,
} from '../backup';
import {
  AI_WORKOUT_EXTRACTION_PROMPT,
  buildWorkoutsFromCsvRows,
  detectCsvColumnMapping,
  matchExercisesToLibrary,
  parseCsvText,
} from '../importer';
import { SEED_EXERCISES } from '../../data/seedExercises';
import { createDefaultSettings } from '../../data/seed';
import type { Workout } from '../types';

describe('JSON backup & CSV export', () => {
  it('builds and validates round-trip JSON backup', () => {
    const payload = buildBackupPayload({
      exercises: SEED_EXERCISES.slice(0, 3),
      templates: [],
      workouts: [],
      settings: createDefaultSettings(),
    });
    const json = JSON.stringify(payload);
    const check = validateBackupPayload(json);
    expect(check.valid).toBe(true);
    expect(check.stats?.exercises).toBe(3);
  });

  it('rejects malformed records, oversized payloads, and strips unknown settings keys', () => {
    // Reject invalid exercise record
    const badExercise = validateBackupPayload(
      JSON.stringify({
        schemaVersion: 2,
        exercises: [{ id: 'x1', name: 'Bad', trackingType: 'invalid_mode', createdAt: '', updatedAt: '', deletedAt: null }],
        templates: [],
        workouts: [],
        settings: createDefaultSettings(),
      }),
    );
    expect(badExercise.valid).toBe(false);
    expect(badExercise.error).toContain('exercise record');

    // Reject invalid bodyweight record
    const badWeight = validateBackupPayload(
      JSON.stringify({
        schemaVersion: 2,
        exercises: [],
        templates: [],
        workouts: [],
        bodyWeightEntries: [
          { id: 'bw1', date: 'not-a-date', weightKg: -5, note: '', createdAt: '', updatedAt: '', deletedAt: null },
        ],
        settings: createDefaultSettings(),
      }),
    );
    expect(badWeight.valid).toBe(false);
    expect(badWeight.error).toContain('bodyweight entry');

    // Reject oversized text payload
    const tooLarge = validateBackupPayload('x'.repeat(MAX_IMPORT_FILE_BYTES + 1));
    expect(tooLarge.valid).toBe(false);
    expect(tooLarge.error).toContain('size limit');

    // Sanitize unexpected fields and coerce invalid setting values safely
    const sanitized = sanitizeBackupSettings({
      effortScale: 'invalid',
      defaultRestSec: 999999,
      profileName: 'Filip',
      heightCm: 182,
      weeklyRoutines: [
        {
          id: 'r1',
          name: 'Upper / Lower',
          days: [
            { kind: 'workout', templateId: 'tpl-1' },
            { kind: 'rest' },
            { kind: 'workout', templateId: null },
            { kind: 'rest' },
            { kind: 'workout', templateId: 'tpl-2' },
            { kind: 'rest' },
            { kind: 'rest' },
          ],
          createdAt: '2026-12-14T10:00:00.000Z',
          updatedAt: '2026-12-14T10:00:00.000Z',
        },
      ],
      activeRoutineId: 'non-existent',
      routineLastEvaluatedDate: '2026-12-15',
      restDayLog: {
        '2026-12-14': { active: true, source: 'manual', updatedAt: '2026-12-14T10:00:00.000Z' },
        'bad-date': { active: true, source: 'manual', updatedAt: '2026-12-14T10:00:00.000Z' },
      },
      injectedKey: 'evil',
    });
    expect(sanitized.effortScale).toBe('rpe');
    expect(sanitized.defaultRestSec).toBe(90);
    expect(sanitized.profileName).toBe('Filip');
    expect(sanitized.heightCm).toBe(182);
    expect(sanitized.weeklyRoutines).toHaveLength(1);
    expect(sanitized.activeRoutineId).toBeNull(); // dangling ID coerced to null
    expect(sanitized.routineLastEvaluatedDate).toBe('2026-12-15');
    expect(sanitized.restDayLog?.['2026-12-14']?.active).toBe(true);
    expect(sanitized.restDayLog?.['bad-date']).toBeUndefined();
    expect('injectedKey' in sanitized).toBe(false);
  });

  it('neutralizes CSV formula injection while keeping numeric cells intact', () => {
    expect(escapeCsvCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(escapeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(escapeCsvCell('-2+3')).toBe("'-2+3");
    expect(escapeCsvCell('@SUM(1,2)')).toBe('"\'@SUM(1,2)"');
    // Plain numbers and numeric strings should stay unprefixed
    expect(escapeCsvCell(82.5)).toBe('82.5');
    expect(escapeCsvCell('-15')).toBe('-15');
    expect(escapeCsvCell('82.5')).toBe('82.5');
  });

  it('exports completed workouts to RFC 4180 CSV', () => {
    const workout: Workout = {
      id: 'w-csv-1',
      name: 'Push "Heavy"',
      templateId: null,
      status: 'completed',
      startedAt: '2026-03-01T10:00:00.000Z',
      completedAt: '2026-03-01T11:00:00.000Z',
      durationSec: 3600,
      notes: 'Great session',
      createdAt: '2026-03-01T10:00:00.000Z',
      updatedAt: '2026-03-01T11:00:00.000Z',
      deletedAt: null,
      exercises: [
        {
          id: 'ex-1',
          exerciseId: 'ex-bench-press-barbell',
          exerciseNameSnapshot: 'Barbell Bench Press',
          trackingTypeSnapshot: 'weight_reps',
          supersetGroupId: null,
          restSecOverride: null,
          notes: 'Paused',
          sets: [
            {
              id: 's1',
              setType: 'working',
              weightKg: 82.5,
              reps: 6,
              durationSec: null,
              rpe: 8.5,
              completed: true,
              completedAt: '2026-03-01T10:15:00.000Z',
              prFlags: ['weight'],
            },
          ],
        },
      ],
    };

    const csv = workoutsToCsv([workout]);
    expect(csv).toContain('"Push ""Heavy"""');
    expect(csv).toContain('Barbell Bench Press');
    expect(csv).toContain('82.5');
    expect(csv).toContain('8.5');
    expect(csv).toContain('1.5'); // RIR column
  });

  it('counts workouts since backup excluding deleted and active workouts', () => {
    const base: Workout = {
      id: 'w1',
      name: 'W',
      templateId: null,
      status: 'completed',
      startedAt: '2026-03-01T10:00:00.000Z',
      completedAt: '2026-03-01T11:00:00.000Z',
      durationSec: 3600,
      notes: '',
      createdAt: '2026-03-01T10:00:00.000Z',
      updatedAt: '2026-03-01T11:00:00.000Z',
      deletedAt: null,
      exercises: [],
    };
    const deleted: Workout = { ...base, id: 'w2', deletedAt: '2026-03-02T10:00:00.000Z' };
    const afterBackup: Workout = {
      ...base,
      id: 'w3',
      startedAt: '2026-03-05T10:00:00.000Z',
      completedAt: '2026-03-05T11:00:00.000Z',
      createdAt: '2026-03-05T10:00:00.000Z',
    };
    const active: Workout = { ...afterBackup, id: 'w4', status: 'active', completedAt: null };

    expect(countWorkoutsSinceBackup([base, deleted, afterBackup, active], null)).toBe(2);
    expect(
      countWorkoutsSinceBackup([base, deleted, afterBackup, active], '2026-03-02T00:00:00.000Z'),
    ).toBe(1);
    expect(
      countWorkoutsSinceBackup([base, deleted, afterBackup, active], '2026-03-06T00:00:00.000Z'),
    ).toBe(0);
  });
});

describe('CSV smart importer', () => {
  it('provides a generic AI extraction prompt with expected CSV headers and no third-party brands', () => {
    expect(AI_WORKOUT_EXTRACTION_PROMPT).toContain(
      'date,workout_name,exercise,set_type,weight_kg,reps,duration_sec,rir,notes',
    );
    expect(AI_WORKOUT_EXTRACTION_PROMPT.toLowerCase()).not.toContain('arrow');
    expect(AI_WORKOUT_EXTRACTION_PROMPT.toLowerCase()).not.toContain('arrow' + 'fitnessapp.com');
  });

  it('parses fenced CSV, decimal commas, RIR, and matches English exercises', () => {
    const raw = `\`\`\`csv
date;workout_name;exercise;set_type;weight_kg;reps;duration_sec;rir;notes
2026-03-05;Upper A;Barbell Bench Press;working;"72,5";8;;1,5;Paused
2026-03-05;Upper A;Weighted Pull-Up;working;15;6;;2;
2026-03-05;Upper A;Plank;working;;;60;;Core
\`\`\``;

    const parsed = parseCsvText(raw);
    expect(parsed.headers).toHaveLength(9);
    expect(parsed.rows).toHaveLength(3);

    const mapping = detectCsvColumnMapping(parsed.headers);
    expect(mapping.date).toBe('date');
    expect(mapping.weight).toBe('weight_kg');
    expect(mapping.rir).toBe('rir');

    const suggestions = matchExercisesToLibrary(
      ['Barbell Bench Press', 'Weighted Pull-Up', 'Plank'],
      SEED_EXERCISES,
      new Map(),
    );
    expect(suggestions.every((s) => s.matchedExerciseId !== null)).toBe(true);

    const built = buildWorkoutsFromCsvRows({
      rows: parsed.rows,
      mapping,
      suggestions,
      library: SEED_EXERCISES,
    });

    expect(built.workouts).toHaveLength(1);
    expect(built.totalSets).toBe(3);
    expect(built.workouts[0].exercises[0].sets[0].weightKg).toBe(72.5);
    expect(built.workouts[0].exercises[0].sets[0].rpe).toBe(8.5); // RIR 1.5 -> RPE 8.5
    expect(built.workouts[0].exercises[2].sets[0].durationSec).toBe(60);
  });

  it('derives each imported workout duration from its own set count', () => {
    const lines = ['date;workout_name;exercise;set_type;weight_kg;reps'];
    for (let i = 0; i < 16; i += 1) lines.push('2026-03-01;Big;Barbell Bench Press;working;60;8');
    for (let i = 0; i < 2; i += 1) lines.push('2026-03-08;Small;Barbell Bench Press;working;60;8');

    const parsed = parseCsvText(lines.join('\n'));
    const mapping = detectCsvColumnMapping(parsed.headers);
    const suggestions = matchExercisesToLibrary(['Barbell Bench Press'], SEED_EXERCISES, new Map());
    const built = buildWorkoutsFromCsvRows({
      rows: parsed.rows,
      mapping,
      suggestions,
      library: SEED_EXERCISES,
    });

    expect(built.workouts).toHaveLength(2);
    expect(built.workouts[0].durationSec).toBe(1920); // 16 sets * 120s
    expect(built.workouts[1].durationSec).toBe(1800); // 2 sets -> floor of 1800s
  });
});

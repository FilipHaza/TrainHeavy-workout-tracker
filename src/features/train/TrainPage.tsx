import { useLiveQuery } from 'dexie-react-hooks';
import { Copy, MoreVertical, Pencil, Play, Plus, Trash2, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { MuscleBodyMap, MuscleBodyMini } from '../../components/ui/MuscleBodyMap';
import { db } from '../../data/db';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { templateRepo } from '../../data/repositories/templateRepo';
import { workoutRepo } from '../../data/repositories/workoutRepo';
import { toLocalDateKey } from '../../domain/calendar';
import { computeTemplateMuscles } from '../../domain/muscles';
import { formatShortDate } from '../../domain/dates';
import { MUSCLE_LABELS, type Template, type WeeklyRoutine } from '../../domain/types';
import { useAppUiStore } from '../../stores/useAppUiStore';
import { TemplateEditorSheet } from '../templates/TemplateEditorSheet';
import { RoutineEditorSheet } from './RoutineEditorSheet';
import { RoutinesManagerSheet } from './RoutinesManagerSheet';
import { WeeklyRoutineCard } from './WeeklyRoutineCard';

export function TrainPage() {
  const pushToast = useAppUiStore((s) => s.pushToast);
  const setWorkoutMinimized = useAppUiStore((s) => s.setWorkoutMinimized);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [menuTemplateId, setMenuTemplateId] = useState<string | null>(null);
  const [deletingTemplate, setDeletingTemplate] = useState<Template | null>(null);
  const [expandedMapId, setExpandedMapId] = useState<string | null>(null);
  const [routineManagerOpen, setRoutineManagerOpen] = useState(false);
  const [routineEditorOpen, setRoutineEditorOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<WeeklyRoutine | null>(null);
  const [deletingRoutine, setDeletingRoutine] = useState<WeeklyRoutine | null>(null);

  const settings = useLiveQuery(async () => settingsRepo.get(), []);
  const completedWorkouts = useLiveQuery(async () => workoutRepo.listCompleted(), []);

  const completedDateKeys = useMemo(
    () => new Set((completedWorkouts ?? []).map((w) => toLocalDateKey(w.startedAt))),
    [completedWorkouts],
  );

  const activeWorkout = useLiveQuery(async () => {
    return workoutRepo.getActiveWorkout();
  }, []);

  const templates = useLiveQuery(async () => {
    return templateRepo.list();
  }, []);

  const exercisesMap = useLiveQuery(async () => {
    const all = await db.exercises.toArray();
    return new Map(all.map((e) => [e.id, e]));
  }, []);

  const templateMusclesById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeTemplateMuscles>>();
    if (!templates || !exercisesMap) return map;
    for (const tpl of templates) {
      map.set(tpl.id, computeTemplateMuscles(tpl, exercisesMap));
    }
    return map;
  }, [templates, exercisesMap]);

  const handleStartEmpty = async () => {
    if (activeWorkout) {
      setWorkoutMinimized(false);
      return;
    }
    await workoutRepo.startEmptyWorkout('Workout');
    setWorkoutMinimized(false);
  };

  const handleStartTemplate = async (templateId: string) => {
    if (activeWorkout) {
      pushToast('Finish or discard your active workout first.', 'warning');
      setWorkoutMinimized(false);
      return;
    }
    await workoutRepo.startFromTemplate(templateId);
    setWorkoutMinimized(false);
  };

  const handleDuplicate = async (tpl: Template) => {
    setMenuTemplateId(null);
    await templateRepo.duplicate(tpl.id);
    pushToast(`Duplicated “${tpl.name}”`, 'success');
  };

  const handleDeleteConfirmed = async () => {
    if (!deletingTemplate) return;
    await templateRepo.softDelete(deletingTemplate.id);
    pushToast(`Deleted “${deletingTemplate.name}”`, 'info');
    setDeletingTemplate(null);
  };

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 translate="no" className="text-balance text-xl font-extrabold tracking-tight text-[#F4F4F7]">
            TrainHeavy
          </h1>
          <p className="text-xs text-[#8E8EA0]">Strength & calisthenics training log</p>
        </div>
      </header>

      <section>
        <Button size="lg" className="w-full justify-between px-5" onClick={handleStartEmpty}>
          <span className="flex items-center gap-2.5">
            <Zap className="h-5 w-5" aria-hidden="true" />
            {activeWorkout ? 'Resume Active Workout' : 'Start Empty Workout'}
          </span>
          <span className="rounded-lg bg-white/15 px-2 py-0.5 text-xs font-bold">
            {activeWorkout ? 'Live' : 'Freeform'}
          </span>
        </Button>
      </section>

      {settings && (
        <WeeklyRoutineCard
          settings={settings}
          templates={templates ?? []}
          onCreateRoutine={() => {
            setEditingRoutine(null);
            setRoutineEditorOpen(true);
          }}
          onEditRoutine={(routine) => {
            setEditingRoutine(routine);
            setRoutineEditorOpen(true);
          }}
          onOpenManager={() => setRoutineManagerOpen(true)}
        />
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#8E8EA0]">
            My Templates ({templates?.length ?? 0})
          </h2>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setEditingTemplate(null);
              setEditorOpen(true);
            }}
          >
            <Plus className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
            Template
          </Button>
        </div>

        {templates && templates.length === 0 ? (
          <EmptyState
            icon={<Plus className="h-5 w-5" aria-hidden="true" />}
            title="No templates yet"
            description="Create reusable routines like Push / Pull / Legs or save any finished workout as a template."
            action={
              <Button
                size="sm"
                onClick={() => {
                  setEditingTemplate(null);
                  setEditorOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Template
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {(templates ?? []).map((tpl) => {
              const isMenuOpen = menuTemplateId === tpl.id;
              const isMapExpanded = expandedMapId === tpl.id;
              const previewItems = tpl.exercises.slice(0, 4).map((item) => ({
                id: item.id,
                setsCount: item.sets.length,
                name: exercisesMap?.get(item.exerciseId)?.name ?? 'Exercise',
                isUnilateral: Boolean(item.isUnilateral),
              }));
              const extraCount = Math.max(0, tpl.exercises.length - 4);
              const tplMuscles = templateMusclesById.get(tpl.id) ?? null;

              return (
                <div
                  key={tpl.id}
                  className="relative rounded-2xl border border-white/[0.08] bg-[#121217] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-[#F4F4F7]">{tpl.name}</h3>
                      <p className="mt-0.5 text-xs text-[#8E8EA0]">
                        {tpl.exercises.length} exercise{tpl.exercises.length === 1 ? '' : 's'}
                        {tpl.lastUsedAt && (
                          <>
                            {' · '}Last: {formatShortDate(tpl.lastUsedAt)}
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-expanded={isMenuOpen}
                        aria-label={`Template options for ${tpl.name}`}
                        onClick={() => setMenuTemplateId(isMenuOpen ? null : tpl.id)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-[#8E8EA0] hover:bg-white/[0.07] hover:text-[#F4F4F7] cursor-pointer"
                      >
                        <MoreVertical className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <Button size="sm" onClick={() => handleStartTemplate(tpl.id)}>
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        Start
                      </Button>
                    </div>
                  </div>

                  {isMenuOpen && (
                    <div className="mt-3 flex items-center gap-2 border-t border-white/[0.06] pt-3">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => {
                          setMenuTemplateId(null);
                          setEditingTemplate(tpl);
                          setEditorOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => handleDuplicate(tpl)}
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Duplicate
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        aria-label={`Delete ${tpl.name}`}
                        onClick={() => {
                          setMenuTemplateId(null);
                          setDeletingTemplate(tpl);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  )}

                  {(previewItems.length > 0 || (tplMuscles && tplMuscles.muscleTags.length > 0)) && (
                    <div className="mt-3 flex items-start justify-between gap-3 border-t border-white/[0.06] pt-2.5">
                      <div className="min-w-0 flex-1 space-y-1 text-xs text-[#8E8EA0]">
                        {previewItems.map((item) => (
                          <div key={item.id} className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate">
                              {item.setsCount}× {item.name}
                            </span>
                            {item.isUnilateral && (
                              <span className="shrink-0 rounded bg-[#38BDF8]/15 px-1 py-0.5 text-[9px] font-bold text-[#38BDF8]">
                                R/L
                              </span>
                            )}
                          </div>
                        ))}
                        {extraCount > 0 && (
                          <div className="text-[11px] font-medium text-[#555568]">
                            +{extraCount} more exercise{extraCount > 1 ? 's' : ''}
                          </div>
                        )}
                        {tplMuscles && tplMuscles.primary.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {tplMuscles.primary.slice(0, 4).map((m) => (
                              <span
                                key={m}
                                className="rounded-md bg-[#3B82F6]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#60A5FA]"
                              >
                                {MUSCLE_LABELS[m]}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {tplMuscles && tplMuscles.muscleTags.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedMapId(isMapExpanded ? null : tpl.id)}
                          aria-expanded={isMapExpanded}
                          aria-label="Toggle template muscle map"
                          title={isMapExpanded ? 'Collapse muscle map' : 'Expand muscle map'}
                          className={`shrink-0 rounded-xl transition-opacity cursor-pointer ${
                            isMapExpanded ? 'ring-1 ring-[#3B82F6]' : 'hover:opacity-90'
                          }`}
                        >
                          <MuscleBodyMini
                            primary={tplMuscles.primary}
                            secondary={tplMuscles.secondary}
                            intensityByMuscle={tplMuscles.intensityByMuscle}
                          />
                        </button>
                      )}
                    </div>
                  )}

                  {isMapExpanded && tplMuscles && tplMuscles.muscleTags.length > 0 && (
                    <div className="mt-3">
                      <MuscleBodyMap
                        compact
                        primary={tplMuscles.primary}
                        secondary={tplMuscles.secondary}
                        intensityByMuscle={tplMuscles.intensityByMuscle}
                        muscleTags={tplMuscles.muscleTags}
                        title="Muscles Targeted"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {editorOpen && (
        <TemplateEditorSheet
          key={editingTemplate?.id ?? 'new'}
          open
          onClose={() => setEditorOpen(false)}
          editingTemplate={editingTemplate}
          exercisesMap={exercisesMap}
        />
      )}

      {routineManagerOpen && settings && (
        <RoutinesManagerSheet
          open
          onClose={() => setRoutineManagerOpen(false)}
          routines={settings.weeklyRoutines ?? []}
          activeRoutineId={settings.activeRoutineId ?? null}
          onActivate={async (routineId) => {
            await settingsRepo.setActiveRoutine(routineId, completedDateKeys);
            pushToast(routineId ? 'Routine activated!' : 'Routine deactivated.', 'info');
          }}
          onEdit={(routine) => {
            setRoutineManagerOpen(false);
            setEditingRoutine(routine);
            setRoutineEditorOpen(true);
          }}
          onDelete={(routine) => setDeletingRoutine(routine)}
          onCreateNew={() => {
            setRoutineManagerOpen(false);
            setEditingRoutine(null);
            setRoutineEditorOpen(true);
          }}
        />
      )}

      {routineEditorOpen && settings && (
        <RoutineEditorSheet
          key={editingRoutine?.id ?? 'new'}
          open
          onClose={() => setRoutineEditorOpen(false)}
          editingRoutine={editingRoutine}
          isCurrentlyActive={Boolean(
            editingRoutine && settings.activeRoutineId === editingRoutine.id,
          )}
          templates={templates ?? []}
          completedDateKeys={completedDateKeys}
        />
      )}

      <ConfirmDialog
        open={Boolean(deletingRoutine)}
        title="Delete Routine?"
        description={`“${deletingRoutine?.name ?? ''}” will be removed. Past rest days already logged remain in your History.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deletingRoutine) return;
          await settingsRepo.deleteRoutine(deletingRoutine.id, completedDateKeys);
          pushToast(`Deleted “${deletingRoutine.name}”`, 'info');
          setDeletingRoutine(null);
        }}
        onCancel={() => setDeletingRoutine(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingTemplate)}
        title="Delete Template?"
        description={`“${deletingTemplate?.name ?? ''}” will be removed. Past workouts logged from this template stay in your History.`}
        confirmLabel="Delete"
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setDeletingTemplate(null)}
      />
    </div>
  );
}

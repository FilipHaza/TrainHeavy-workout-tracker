import type { WorkoutExercise, TemplateExercise } from '../domain/types';

// Palette strictly avoids purple/violet on dark backgrounds
const SUPERSET_COLORS = [
  { border: 'border-l-[#06B6D4]', badgeBg: 'bg-[#06B6D4]/15', text: 'text-[#22D3EE]', hex: '#06B6D4' },
  { border: 'border-l-[#F59E0B]', badgeBg: 'bg-[#F59E0B]/15', text: 'text-[#FBBF24]', hex: '#F59E0B' },
  { border: 'border-l-[#10B981]', badgeBg: 'bg-[#10B981]/15', text: 'text-[#34D399]', hex: '#10B981' },
  { border: 'border-l-[#F97316]', badgeBg: 'bg-[#F97316]/15', text: 'text-[#FB923C]', hex: '#F97316' },
];

export interface SupersetMeta {
  groupLabel: string; // e.g. "A1", "A2", "B1"
  style: (typeof SUPERSET_COLORS)[number];
}

export function computeSupersetMeta(
  exercises: Array<Pick<WorkoutExercise | TemplateExercise, 'supersetGroupId'>>,
): Map<number, SupersetMeta> {
  const result = new Map<number, SupersetMeta>();
  const groupOrder: string[] = [];

  for (const ex of exercises) {
    if (ex.supersetGroupId && !groupOrder.includes(ex.supersetGroupId)) {
      groupOrder.push(ex.supersetGroupId);
    }
  }

  const groupCounters = new Map<string, number>();

  exercises.forEach((ex, index) => {
    const gid = ex.supersetGroupId;
    if (!gid) return;
    // Only show superset styling if >= 2 exercises actually share the group
    const totalInGroup = exercises.filter((x) => x.supersetGroupId === gid).length;
    if (totalInGroup < 2) return;

    const gIdx = groupOrder.indexOf(gid);
    const letter = String.fromCharCode(65 + (gIdx % 26));
    const count = (groupCounters.get(gid) ?? 0) + 1;
    groupCounters.set(gid, count);

    result.set(index, {
      groupLabel: `${letter}${count}`,
      style: SUPERSET_COLORS[gIdx % SUPERSET_COLORS.length],
    });
  });

  return result;
}

import { BACK_MUSCLES, FRONT_MUSCLES, type MuscleDef } from 'body-muscles';

export interface SplitBodyPath {
  id: string;
  rawId: string;
  path: string;
}

/**
 * Splits compound SVG path strings (multiple subpaths separated by `Z`/`z` or `M`/`m`)
 * into individual absolute-coordinate subpath strings rounded to 2 decimal places.
 */
export function splitSvgSubpaths(d: string): string[] {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
  let i = 0;
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let cmd = '';
  const subpaths: string[] = [];
  let cur = '';
  const n = () => parseFloat(tokens[i++]);
  const fmt = (v: number) => Number(v.toFixed(2));

  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) {
      cmd = tokens[i++];
      if (cmd === 'z' || cmd === 'Z') {
        cur += 'Z';
        x = sx;
        y = sy;
        subpaths.push(cur);
        cur = '';
        continue;
      }
    }

    if (cmd === 'M') {
      if (cur) {
        subpaths.push(cur);
        cur = '';
      }
      x = n();
      y = n();
      sx = x;
      sy = y;
      cur = `M${fmt(x)} ${fmt(y)}`;
      cmd = 'L';
    } else if (cmd === 'm') {
      if (cur) {
        subpaths.push(cur);
        cur = '';
      }
      x += n();
      y += n();
      sx = x;
      sy = y;
      cur = `M${fmt(x)} ${fmt(y)}`;
      cmd = 'l';
    } else if (cmd === 'L') {
      x = n();
      y = n();
      cur += `L${fmt(x)} ${fmt(y)}`;
    } else if (cmd === 'l') {
      x += n();
      y += n();
      cur += `L${fmt(x)} ${fmt(y)}`;
    } else if (cmd === 'H') {
      x = n();
      cur += `L${fmt(x)} ${fmt(y)}`;
    } else if (cmd === 'h') {
      x += n();
      cur += `L${fmt(x)} ${fmt(y)}`;
    } else if (cmd === 'V') {
      y = n();
      cur += `L${fmt(x)} ${fmt(y)}`;
    } else if (cmd === 'v') {
      y += n();
      cur += `L${fmt(x)} ${fmt(y)}`;
    } else if (cmd === 'C') {
      const x1 = n();
      const y1 = n();
      const x2 = n();
      const y2 = n();
      x = n();
      y = n();
      cur += `C${fmt(x1)} ${fmt(y1)} ${fmt(x2)} ${fmt(y2)} ${fmt(x)} ${fmt(y)}`;
    } else if (cmd === 'c') {
      const x1 = x + n();
      const y1 = y + n();
      const x2 = x + n();
      const y2 = y + n();
      x += n();
      y += n();
      cur += `C${fmt(x1)} ${fmt(y1)} ${fmt(x2)} ${fmt(y2)} ${fmt(x)} ${fmt(y)}`;
    } else if (cmd === 'S') {
      const x2 = n();
      const y2 = n();
      x = n();
      y = n();
      cur += `S${fmt(x2)} ${fmt(y2)} ${fmt(x)} ${fmt(y)}`;
    } else if (cmd === 's') {
      const x2 = x + n();
      const y2 = y + n();
      x += n();
      y += n();
      cur += `S${fmt(x2)} ${fmt(y2)} ${fmt(x)} ${fmt(y)}`;
    } else if (cmd === 'Q') {
      const x1 = n();
      const y1 = n();
      x = n();
      y = n();
      cur += `Q${fmt(x1)} ${fmt(y1)} ${fmt(x)} ${fmt(y)}`;
    } else if (cmd === 'q') {
      const x1 = x + n();
      const y1 = y + n();
      x += n();
      y += n();
      cur += `Q${fmt(x1)} ${fmt(y1)} ${fmt(x)} ${fmt(y)}`;
    } else {
      throw new Error(`Unhandled SVG path command: ${cmd}`);
    }
  }

  if (cur) {
    subpaths.push(cur);
  }
  return subpaths;
}

export function splitMuscleDefs(defs: MuscleDef[]): SplitBodyPath[] {
  const result: SplitBodyPath[] = [];
  for (const def of defs) {
    const parts = splitSvgSubpaths(def.path);
    parts.forEach((partPath, idx) => {
      result.push({
        id: parts.length === 1 ? def.id : `${def.id}#${idx}`,
        rawId: def.id,
        path: partPath,
      });
    });
  }
  return result;
}

export const SPLIT_FRONT_PATHS: SplitBodyPath[] = splitMuscleDefs(FRONT_MUSCLES);
export const SPLIT_BACK_PATHS: SplitBodyPath[] = splitMuscleDefs(BACK_MUSCLES);
export const ALL_SPLIT_BODY_PATHS: SplitBodyPath[] = [...SPLIT_FRONT_PATHS, ...SPLIT_BACK_PATHS];

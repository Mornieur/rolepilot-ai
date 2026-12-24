import { BULLET_LINE, BULLET_ONLY, cleanCharacters } from '../text/characters';
import { isSectionTitle } from '../text/sections';

/** A run of text as pdf.js reports it, in page coordinates (y grows upwards). */
export type TextRun = { text: string; x: number; y: number; width: number; size: number };

type Segment = { text: string; x: number; right: number; y: number; size: number };
type Line = Segment & { bullet: boolean; columnRight: number; region: number; step: number };

const PAGE_NUMBER = /^(?:p[áa]gina|page|p[áa]g\.?)\s+\d+(?:\s*(?:de|of|\/)\s*\d+)?$/i;
/** Dates usually sit beside a role; a column made of them belongs to the rows next to it. */
const DATE_LIKE = /\b(?:19|20)\d{2}\b|\b(?:atual|presente|present|current)\b/i;
const MIN_COLUMN_ROWS = 4;

/** Runs that share a baseline, split where the horizontal gap is wider than a word space. */
function toSegments(runs: TextRun[]): Segment[][] {
  const rows: TextRun[][] = [];
  for (const run of [...runs].filter((r) => r.text.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].y - run.y) <= Math.max(row[0].size, run.size) * 0.4) row.push(run);
    else rows.push([run]);
  }
  return rows.map((row) => {
    const segments: Segment[] = [];
    for (const run of row.sort((a, b) => a.x - b.x)) {
      const last = segments.at(-1);
      const gap = last ? run.x - last.right : 0;
      const afterBullet = last && (BULLET_ONLY.test(last.text.trim()) || last.text === 'o');
      if (last && (gap <= Math.max(last.size, run.size) * 1.2 || (afterBullet && gap < 40))) {
        // Word's second-level bullet is a lone "o" in Courier New.
        if (last.text === 'o' && gap > run.size * 0.8) last.text = '•';
        const spaced = gap > run.size * 0.15 || afterBullet;
        last.text += `${spaced && !/\s$/.test(last.text) ? ' ' : ''}${run.text}`;
        last.right = Math.max(last.right, run.x + run.width);
        last.size = Math.max(last.size, run.size);
      } else
        segments.push({
          text: run.text,
          x: run.x,
          right: run.x + run.width,
          y: run.y,
          size: run.size,
        });
    }
    return segments;
  });
}

function isColumn(side: Segment[], other: Segment[]) {
  if (side.length < MIN_COLUMN_ROWS) return false;
  if (side.filter((s) => DATE_LIKE.test(s.text)).length > side.length / 2) return false;
  const steps = side.slice(1).filter((s, i) => side[i].y - s.y <= s.size * 2.4).length;
  const unpaired = side.filter((s) => !other.some((o) => Math.abs(o.y - s.y) <= s.size * 0.4));
  return steps >= (side.length - 1) / 2 || unpaired.length >= side.length * 0.4;
}

/** The x of the empty strip between two text columns, or null for a single-column page. */
function findGutter(rows: Segment[][]): number | null {
  const all = rows.flat();
  if (all.length < MIN_COLUMN_ROWS * 2) return null;
  const left = Math.min(...all.map((s) => s.x));
  const right = Math.max(...all.map((s) => s.right));
  let best: { x: number; rows: number; crossing: number } | null = null;
  for (const x of new Set(all.map((s) => s.x - 1))) {
    if (x < left + (right - left) * 0.15 || x > left + (right - left) * 0.85) continue;
    const before = all.filter((s) => s.right <= x);
    const after = all.filter((s) => s.x >= x);
    const crossing = all.length - before.length - after.length;
    const smaller = Math.min(before.length, after.length);
    if (crossing > all.length * 0.35 || smaller <= crossing) continue;
    if (!isColumn(before, after) || !isColumn(after, before)) continue;
    if (!best || smaller > best.rows || (smaller === best.rows && crossing < best.crossing))
      best = { x, rows: smaller, crossing };
  }
  return best?.x ?? null;
}

function joinRow(row: Segment[]): Segment {
  return {
    text: row.map((s) => s.text.trim()).join(' '),
    x: row[0].x,
    right: Math.max(...row.map((s) => s.right)),
    y: row[0].y,
    size: Math.max(...row.map((s) => s.size)),
  };
}

/** Lines in reading order: full-width text as it comes, then each column from top to bottom. */
function orderPage(runs: TextRun[]): Segment[][] {
  const rows = toSegments(runs);
  const gutter = findGutter(rows);
  if (gutter === null) return [rows.map(joinRow)];
  const regions: Segment[][] = [];
  let before: Segment[] = [];
  let after: Segment[] = [];
  const flush = () => {
    if (before.length) regions.push(before);
    if (after.length) regions.push(after);
    before = [];
    after = [];
  };
  for (const row of rows) {
    if (row.some((s) => s.x < gutter && s.right > gutter)) {
      flush();
      regions.push([joinRow(row)]);
      continue;
    }
    const [onLeft, onRight] = [row.filter((s) => s.x < gutter), row.filter((s) => s.x >= gutter)];
    if (onLeft.length) before.push(joinRow(onLeft));
    if (onRight.length) after.push(joinRow(onRight));
  }
  flush();
  return regions;
}

const mode = (values: number[]) => {
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
};
const isUpper = (text: string) => /\p{Lu}/u.test(text) && text === text.toUpperCase();

/**
 * Rebuilds the résumé markup (`# ` titles, `- ` items) from positioned text. Nothing is invented
 * or dropped except page numbers: wrapped lines are rejoined, columns are read one at a time and a
 * line becomes a title only when it is a usual section name or is set exactly like one.
 */
export function layoutToMarkup(pages: TextRun[][]): string {
  const lines: Line[] = [];
  let region = 0;
  for (const page of pages)
    for (const group of orderPage(page)) {
      region += 1;
      const columnRight = Math.max(...group.map((s) => s.right));
      // The usual distance between lines here: some résumés are set with wide spacing.
      const step = mode(group.slice(1).map((s, index) => Math.round(group[index].y - s.y)));
      for (const segment of group) {
        const raw = segment.text.trim();
        const bullet = BULLET_LINE.test(raw);
        const text = cleanCharacters(bullet ? raw.replace(BULLET_LINE, '') : raw)
          .replace(/\s+/g, ' ')
          .trim();
        if (!text || PAGE_NUMBER.test(text)) continue;
        lines.push({ ...segment, text, bullet, columnRight, region, step });
      }
    }

  const bodySize = mode(lines.map((line) => Math.round(line.size * 2)));
  const style = (line: Line) => `${Math.round(line.size * 2)}|${isUpper(line.text)}`;
  const titleStyles = new Set(
    lines
      .filter((line) => !line.bullet && isSectionTitle(line.text))
      .filter((line) => Math.round(line.size * 2) > bodySize || isUpper(line.text))
      .map(style),
  );
  const firstTitle = lines.findIndex((line) => !line.bullet && isSectionTitle(line.text));
  const isTitle = (line: Line, index: number) =>
    !line.bullet &&
    (isSectionTitle(line.text) ||
      // Text above the first section is the name and contact block, whatever its size.
      (index > firstTitle && line.text.length <= 60 && titleStyles.has(style(line))));

  const output: string[] = [];
  let previous: Line | null = null;
  let previousTitle = false;
  lines.forEach((line, index) => {
    const title = isTitle(line, index);
    if (title) {
      output.push(...(output.length ? [''] : []), `# ${line.text}`);
    } else if (line.bullet) {
      output.push(`- ${line.text}`);
    } else {
      const firstWord = line.text.split(' ')[0];
      const wordWidth = ((line.right - line.x) * (firstWord.length + 1)) / line.text.length;
      const sameRegion = previous?.region === line.region;
      const wrapped =
        previous !== null &&
        !previousTitle &&
        Math.abs(previous.size - line.size) < 0.6 &&
        // The next word would not have fitted, so the break came from the page width…
        previous.right + wordWidth > previous.columnRight &&
        (sameRegion
          ? previous.y - line.y <= Math.max(line.size * 1.9, line.step * 1.1) &&
            (previous.bullet || previous.x >= line.x - 1) &&
            !(previous.bullet && line.x < previous.x + 1)
          : // …and across columns or pages only a sentence that clearly continues is joined.
            /^\p{Ll}/u.test(line.text) && !/[.!?:;]$/.test(previous.text));
      if (wrapped) output[output.length - 1] += ` ${line.text}`;
      else {
        const spaced =
          previous &&
          sameRegion &&
          !previousTitle &&
          previous.y - line.y > Math.max(line.size * 2.1, line.step * 1.3);
        output.push(...(spaced ? [''] : []), line.text);
      }
      // A continuation keeps the item's own margin for the next comparison.
      if (wrapped && previous) {
        previous = { ...line, bullet: previous.bullet, x: previous.x };
        previousTitle = false;
        return;
      }
    }
    previous = line;
    previousTitle = title;
  });
  return output.join('\n').trim();
}

// Nonogram solver for make.fun's nonogram-solver-01.
// One program answers all 10 instances of a set in one run.
// Approach: exact line solving by forward/backward DP, propagation to a
// fixed point, full probing (each unknown cell tried both ways), and
// depth-first search branching on one cell of the most constrained line.
// All work is counted in line solves, never the clock, so two runs always
// agree.
//
// Input:  /input/<id>/puzzle.txt  (MAKEFUN_INPUT_DIR, default /input)
// Output: /output/<id>/solution.txt (MAKEFUN_OUTPUT_DIR, default /output)
//   one line per row, '#' filled and '.' empty.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const UNKNOWN = 0;
const FILLED = 1;
const EMPTY = 2;

interface Puzzle {
  width: number;
  height: number;
  rows: number[][];
  cols: number[][];
}

interface Budget {
  left: number;
}

function readPuzzle(text: string): Puzzle {
  const lines = text.trim().split('\n');
  const parts = lines[0]!.trim().split(/\s+/).map(Number);
  const width = parts[0]!;
  const height = parts[1]!;
  const clue = (l: string): number[] =>
    l.trim() === '0' ? [] : l.trim().split(/\s+/).map(Number);
  const rows = lines.slice(1, 1 + height).map(clue);
  const cols = lines.slice(1 + height, 1 + height + width).map(clue);
  return { width, height, rows, cols };
}

/**
 * One line solved exactly: `cells` against `clue`. Writes the cells every
 * consistent placement agrees on into `out` and returns true, or false
 * when no placement fits. Forward/backward DP over block boundaries.
 */
function solveLine(cells: Int8Array, clue: number[], out: Int8Array): boolean {
  const L = cells.length;
  const k = clue.length;
  // prefix counts so "no EMPTY in [a,b)" / "no FILLED in [a,b)" are O(1)
  const emptyBefore = new Int32Array(L + 1);
  const filledBefore = new Int32Array(L + 1);
  for (let i = 0; i < L; i++) {
    emptyBefore[i + 1] = emptyBefore[i] + (cells[i] === EMPTY ? 1 : 0);
    filledBefore[i + 1] = filledBefore[i] + (cells[i] === FILLED ? 1 : 0);
  }
  const noEmpty = (a: number, b: number): boolean => emptyBefore[b] - emptyBefore[a] === 0;
  const noFilled = (a: number, b: number): boolean => filledBefore[b] - filledBefore[a] === 0;

  // fwd[j][i]: blocks 0..j-1 fit in [0, i). bwd[j][i]: blocks j..k-1 fit in [i, L).
  const W = L + 1;
  const fwd = new Uint8Array((k + 1) * W);
  for (let i = 0; i <= L; i++) fwd[i] = noFilled(0, i) ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1]!;
    for (let i = 1; i <= L; i++) {
      let ok = fwd[j * W + i - 1] === 1 && cells[i - 1] !== FILLED;
      const s = i - len;
      if (!ok && s >= 0 && noEmpty(s, i)) {
        if (j === 1) ok = fwd[s] === 1;
        else ok = s >= 1 && cells[s - 1] !== FILLED && fwd[(j - 1) * W + s - 1] === 1;
      }
      fwd[j * W + i] = ok ? 1 : 0;
    }
  }
  if (fwd[k * W + L] !== 1) return false;
  const bwd = new Uint8Array((k + 1) * W);
  for (let i = 0; i <= L; i++) bwd[k * W + i] = noFilled(i, L) ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j]!;
    for (let i = L - 1; i >= 0; i--) {
      let ok = cells[i] !== FILLED && bwd[j * W + i + 1] === 1;
      const e = i + len;
      if (!ok && e <= L && noEmpty(i, e)) {
        if (j === k - 1) ok = bwd[k * W + e] === 1;
        else ok = e < L && cells[e] !== FILLED && bwd[(j + 1) * W + e + 1] === 1;
      }
      bwd[j * W + i] = ok ? 1 : 0;
    }
  }
  // A cell can be empty when some split of the blocks leaves it uncovered;
  // a cell is filled in some placement when a block covers it in a valid split.
  const canEmpty = new Uint8Array(L);
  for (let c = 0; c < L; c++) {
    if (cells[c] === FILLED) continue;
    for (let j = 0; j <= k; j++) {
      if (fwd[j * W + c] === 1 && bwd[j * W + c + 1] === 1) {
        canEmpty[c] = 1;
        break;
      }
    }
  }
  const fillMark = new Int32Array(L + 1);
  for (let j = 0; j < k; j++) {
    const len = clue[j]!;
    for (let s = 0; s + len <= L; s++) {
      if (!noEmpty(s, s + len)) continue;
      const left =
        j === 0 ? fwd[s] === 1 : s >= 1 && cells[s - 1] !== FILLED && fwd[j * W + s - 1] === 1;
      if (!left) continue;
      const e = s + len;
      const right =
        j === k - 1
          ? bwd[k * W + e] === 1
          : e < L && cells[e] !== FILLED && bwd[(j + 1) * W + e + 1] === 1;
      if (!right) continue;
      fillMark[s]++;
      fillMark[e]--;
    }
  }
  let run = 0;
  for (let c = 0; c < L; c++) {
    run += fillMark[c];
    const f = run > 0;
    const e = canEmpty[c] === 1;
    if (!f && !e) return false;
    out[c] = f && e ? UNKNOWN : f ? FILLED : EMPTY;
  }
  return true;
}

/** Whether a full grid satisfies every clue. */
function verify(p: Puzzle, grid: Int8Array): boolean {
  const clueOf = (cells: Int8Array | number[]): number[] => {
    const out: number[] = [];
    let run = 0;
    for (const c of cells) {
      if (c === FILLED) run++;
      else if (run > 0) {
        out.push(run);
        run = 0;
      }
    }
    if (run > 0) out.push(run);
    return out;
  };
  const same = (a: number[], b: number[]): boolean =>
    a.length === b.length && a.every((v, i) => v === b[i]);
  for (let y = 0; y < p.height; y++) {
    if (!same(clueOf(grid.subarray(y * p.width, (y + 1) * p.width)), p.rows[y]!)) return false;
  }
  const col = new Int8Array(p.height);
  for (let x = 0; x < p.width; x++) {
    for (let y = 0; y < p.height; y++) col[y] = grid[y * p.width + x]!;
    if (!same(clueOf(col), p.cols[x]!)) return false;
  }
  return true;
}

type Status = 'solved' | 'stuck' | 'contradiction' | 'out';

/**
 * Line solving to a fixed point on `grid` (changed in place). Dirty sets
 * seed which lines are (re)solved first; by default every line is dirty.
 */
function propagate(
  p: Puzzle,
  grid: Int8Array,
  budget: Budget,
  dirtyRows: Uint8Array | null = null,
  dirtyCols: Uint8Array | null = null,
): Status {
  const W = p.width;
  const H = p.height;
  const rowDirty = dirtyRows ?? new Uint8Array(H).fill(1);
  const colDirty = dirtyCols ?? new Uint8Array(W).fill(1);
  const rowBuf = new Int8Array(W);
  const rowOut = new Int8Array(W);
  const colBuf = new Int8Array(H);
  const colOut = new Int8Array(H);
  for (let more = true; more; ) {
    more = false;
    for (let y = 0; y < H; y++) {
      if (!rowDirty[y]) continue;
      rowDirty[y] = 0;
      let unknown = 0;
      for (let x = 0; x < W; x++) {
        rowBuf[x] = grid[y * W + x]!;
        if (rowBuf[x] === UNKNOWN) unknown++;
      }
      if (unknown === 0) continue;
      if (--budget.left < 0) return 'out';
      if (!solveLine(rowBuf, p.rows[y]!, rowOut)) return 'contradiction';
      for (let x = 0; x < W; x++) {
        if (rowOut[x] !== rowBuf[x]) {
          grid[y * W + x] = rowOut[x]!;
          colDirty[x] = 1;
          more = true;
        }
      }
    }
    for (let x = 0; x < W; x++) {
      if (!colDirty[x]) continue;
      colDirty[x] = 0;
      let unknown = 0;
      for (let y = 0; y < H; y++) {
        colBuf[y] = grid[y * W + x]!;
        if (colBuf[y] === UNKNOWN) unknown++;
      }
      if (unknown === 0) continue;
      if (--budget.left < 0) return 'out';
      if (!solveLine(colBuf, p.cols[x]!, colOut)) return 'contradiction';
      for (let y = 0; y < H; y++) {
        if (colOut[y] !== colBuf[y]) {
          grid[y * W + x] = colOut[y]!;
          rowDirty[y] = 1;
          more = true;
        }
      }
    }
  }
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) return 'stuck';
  return verify(p, grid) ? 'solved' : 'contradiction';
}

/** One cell set on a copy, propagated from just that cell's row and column. */
function trial(
  p: Puzzle,
  grid: Int8Array,
  cell: number,
  value: number,
  budget: Budget,
): { grid: Int8Array; status: Status } {
  const g = grid.slice();
  g[cell] = value;
  const dr = new Uint8Array(p.height);
  const dc = new Uint8Array(p.width);
  dr[(cell / p.width) | 0] = 1;
  dc[cell % p.width] = 1;
  const status = propagate(p, g, budget, dr, dc);
  return { grid: g, status };
}

/**
 * Probing on `grid` (changed in place): line solving, then every unknown
 * cell tried filled and empty; a value that contradicts is ruled out (the
 * other trial's grid is adopted), until a full pass moves nothing. Stops
 * early at `cap` work spent, returning 'stuck' with a valid partial grid.
 */
function probe(p: Puzzle, grid: Int8Array, budget: Budget, cap: number): Status {
  const startLeft = budget.left;
  let r = propagate(p, grid, budget);
  if (r !== 'stuck') return r;
  for (let moved = true; moved; ) {
    moved = false;
    for (let cell = 0; cell < grid.length; cell++) {
      if (startLeft - budget.left > cap) return 'stuck';
      if (budget.left < 0) return 'out';
      if (grid[cell] !== UNKNOWN) continue;
      const a = trial(p, grid, cell, FILLED, budget);
      if (a.status === 'solved') {
        grid.set(a.grid);
        return 'solved';
      }
      if (a.status === 'out') return 'out';
      const b = trial(p, grid, cell, EMPTY, budget);
      if (b.status === 'solved') {
        grid.set(b.grid);
        return 'solved';
      }
      if (b.status === 'out') return 'out';
      if (a.status === 'contradiction' && b.status === 'contradiction') return 'contradiction';
      if (a.status === 'contradiction') {
        grid.set(b.grid);
        moved = true;
      } else if (b.status === 'contradiction') {
        grid.set(a.grid);
        moved = true;
      }
    }
  }
  return 'stuck';
}

/** The unknown cell to branch on: the first unknown cell of the line with
 *  the fewest unknown cells. */
function branchCell(p: Puzzle, grid: Int8Array): number {
  const W = p.width;
  const H = p.height;
  let best = -1;
  let bestCount = Infinity;
  for (let y = 0; y < H; y++) {
    let n = 0;
    let first = -1;
    for (let x = 0; x < W; x++) {
      if (grid[y * W + x] === UNKNOWN) {
        n++;
        if (first < 0) first = y * W + x;
      }
    }
    if (n > 0 && n < bestCount) {
      bestCount = n;
      best = first;
    }
  }
  for (let x = 0; x < W; x++) {
    let n = 0;
    let first = -1;
    for (let y = 0; y < H; y++) {
      if (grid[y * W + x] === UNKNOWN) {
        n++;
        if (first < 0) first = y * W + x;
      }
    }
    if (n > 0 && n < bestCount) {
      bestCount = n;
      best = first;
    }
  }
  return best;
}

/** Depth-first search: propagate, probe (near the root), then branch on one
 *  cell. Returns the solved grid or null. */
function search(p: Puzzle, start: Int8Array, budget: Budget): Int8Array | null {
  const visit = (grid: Int8Array, depth: number): Int8Array | null => {
    if (budget.left < 0) return null;
    const st = propagate(p, grid, budget);
    if (st === 'solved') return grid;
    if (st === 'contradiction' || st === 'out') return null;
    if (depth <= 6) {
      const pst = probe(p, grid, budget, 30000);
      if (pst === 'solved') return grid;
      if (pst === 'contradiction' || pst === 'out') return null;
      const st2 = propagate(p, grid, budget);
      if (st2 === 'solved') return grid;
      if (st2 === 'contradiction' || st2 === 'out') return null;
    }
    const cell = branchCell(p, grid);
    if (cell < 0) return null;
    for (const v of [FILLED, EMPTY]) {
      if (budget.left < 0) return null;
      const g = grid.slice();
      g[cell] = v;
      const r = visit(g, depth + 1);
      if (r) return r;
    }
    return null;
  };
  return visit(start, 0);
}

function solveOne(p: Puzzle, budget: Budget): { grid: Int8Array; solved: boolean } {
  const grid = new Int8Array(p.width * p.height);
  const solved = search(p, grid, budget);
  if (solved) return { grid: solved, solved: true };
  // Unsolved: answer the partial grid with unknowns empty (valid, 0 pts).
  const g = grid.slice();
  propagate(p, g, { left: 100000 });
  return { grid: g, solved: false };
}

function gridText(p: Puzzle, grid: Int8Array): string {
  const out: string[] = [];
  for (let y = 0; y < p.height; y++) {
    let row = '';
    for (let x = 0; x < p.width; x++) row += grid[y * p.width + x] === FILLED ? '#' : '.';
    out.push(row);
  }
  return out.join('\n') + '\n';
}

// Total work budget shared by the set, in line solves. Small puzzles settle
// in a few hundred; the 40-50 ones get the most; the 60-70 ones are kept on
// a short leash because they are designed to resist ordinary search.
const TOTAL_BUDGET = 600000;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
let remaining = TOTAL_BUDGET;
for (const id of readdirSync(I).sort()) {
  const puzzle = readPuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  const big = Math.max(puzzle.width, puzzle.height) > 50;
  const given = Math.min(remaining, big ? 30000 : 250000);
  const share: Budget = { left: given };
  const { grid, solved } = solveOne(puzzle, share);
  const spent = Math.max(0, Math.min(given, given - share.left));
  remaining -= spent;
  if (process.env.MAKEFUN_DEBUG) {
    console.error(`${id}: ${puzzle.width}x${puzzle.height} solved=${solved} spent=${spent}`);
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), gridText(puzzle, grid));
}

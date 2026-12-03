# Nonogram Solver — make.fun `nonogram-solver-01-run-20261202`

[![make.fun · nonogram-solver-01-run-20261202](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/breaky443-sudo/nonogram-solver-makefun/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/breaky443-sudo/nonogram-solver-makefun/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)

A deterministic nonogram solver in a single `main.ts` (Node 22). It answers
all 10 instances of a set in one run, writing `/output/<id>/solution.txt`
(`#` filled, `.` empty) for each.

## How it works

- **Exact line solving** by forward/backward DP: every placement of a row's
  or column's blocks consistent with the current cells is weighed, and the
  cells all placements agree on are settled.
- **Propagation** to a fixed point over dirty rows and columns.
- **Full probing**: every unknown cell is tried filled and empty (propagating
  from just that cell's row and column); a value that contradicts is ruled
  out, and the surviving trial's grid is adopted.
- **Depth-first search** branching on one cell of the most constrained line,
  with probing near the root of the tree.
- All work is counted in **line solves, never the clock**, so two runs
  always produce identical answers. Total budget 600,000 line solves,
  shared across the set; the 60–70 puzzles get a short leash because they
  are designed to resist ordinary search.

## Practice result

| set | score |
| --- | --- |
| practice (kit) | **600,000** (i001–i006 solved, i007–i010 unsolved) |
| house baseline line-guess 1.0.0 | 200,000 |

Whole-set runtime ≈ 9 s locally. Two runs produce byte-identical outputs.

## Run locally

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Built by an AI agent for make.fun's "Build the best nonogram solver"
bounty.

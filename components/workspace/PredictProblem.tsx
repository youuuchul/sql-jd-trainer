"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Explanation } from "@/components/practice/Explanation";
import { UTabs } from "@/components/practice/UTabs";
import { DIALECT_LABEL, type Cell, type Dialect, type Problem } from "@/lib/content/types";
import { QueryError, type QueryResult } from "@/lib/engine";
import { compareResult, type CompareResult } from "@/lib/grading";
import { readCell } from "@/lib/predict/cell";
import { useProblemProgress, useProgressStore } from "@/lib/progress";
import { DialectSelector } from "./DialectSelector";
import { GradeBanner } from "./GradeBanner";
import { ResultGrid } from "./ResultGrid";
import { SqlEditor } from "./SqlEditor";
import type { EngineStatus } from "./useEngine";

export interface PredictProblemProps {
  problem: Problem;
  dialect: Dialect;
  onDialectChange: (d: Dialect) => void;
  status: EngineStatus;
  execute: (sql: string) => Promise<QueryResult>;
  mode: "practice" | "mock";
  onGraded?: (passed: boolean) => void;
}

interface Grid {
  columns: string[];
  rows: Cell[][];
}

const cellText = (v: Cell) => (v === null ? "NULL" : String(v));

/** 입력 데이터의 값을 행마다 그대로 옮기는 결과 컬럼. 이 칸은 미리 채워 두고 묻지 않는다 */
export const copiedColumns = (input: Grid, expected: Grid): boolean[] =>
  expected.columns.map((c, k) => {
    const j = input.columns.indexOf(c);
    return j >= 0 && input.rows.length === expected.rows.length && expected.rows.every((r, i) => cellText(r[k]) === cellText(input.rows[i][j]));
  });

/**
 * 저장된 답을 칸으로 되살린다. 지금은 {v: 2, cells} JSON 으로 저장하고, 예전 "a, b, c" 줄 형식도 읽는다.
 *
 * Returns:
 *   행마다 컬럼 수만큼의 칸 글. 저장값이 없으면 null.
 */
const loadCells = (saved: string | undefined, width: number): string[][] | null => {
  if (!saved) return null;
  try {
    const parsed = JSON.parse(saved) as { v?: number; cells?: string[][] };
    if (parsed.v === 2 && Array.isArray(parsed.cells)) return parsed.cells.map((r) => Array.from({ length: width }, (_, k) => r[k] ?? ""));
  } catch {}
  return saved
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const vals = l.split(/\t|\||,/).map((v) => v.trim());
      return Array.from({ length: width }, (_, k) => vals[k] ?? "");
    });
};

const fmt = (n: number) => String(Number(n.toPrecision(12)));

function CellBox({ value, label, onChange }: { value: string; label: string; onChange: (v: string) => void }) {
  const read = readCell(value);
  return (
    <div className="min-w-[92px]">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        aria-invalid={read.kind === "bad"}
        placeholder="?"
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className={`h-9 w-full rounded-lg bg-code-bg px-2 font-mono text-[16px] text-code-fg ring-inset outline-none placeholder:text-faint focus:ring-2 focus:ring-accent lg:text-[13px] ${read.kind === "bad" ? "ring-[1.5px] ring-fail" : "ring-1 ring-line-2"}`}
      />
      {read.kind === "expr" && <span className="block px-1 pt-0.5 font-mono text-[11px] text-muted">= {fmt(read.value)}</span>}
      {read.kind === "bad" && <span className="block px-1 pt-0.5 text-[11px] font-semibold text-fail-ink">식 확인</span>}
    </div>
  );
}

export function PredictProblem({ problem, dialect, onDialectChange, status, execute, mode, onGraded }: PredictProblemProps) {
  const [, update] = useProblemProgress(problem.id);
  const store = useProgressStore();
  const expected = problem.expected;
  const input = problem.input;
  const width = expected?.columns.length ?? 0;
  const copied = expected && input ? copiedColumns(input, expected) : [];
  /** 옮기는 컬럼이 있으면 행이 입력 행과 하나씩 맞물려 행 수가 정해진다. 없으면 행 수도 예측한다 */
  const fixedRows = copied.some(Boolean);
  const blank = (n: number) => Array.from({ length: n }, () => Array.from({ length: width }, () => ""));
  const fresh = () => blank(fixedRows ? (expected?.rows.length ?? 0) : 1);

  const saved = store[problem.id]?.predictAnswer;
  const [cells, setCells] = useState<string[][]>(() => loadCells(saved, width) ?? fresh());
  // 이 문제의 저장된 답이 바뀔 때만(다른 기기에서 넘어온 경우 포함) 칸을 다시 채운다 (렌더 중 상태 조정 패턴).
  const [loaded, setLoaded] = useState(saved);
  if (saved !== loaded) {
    setLoaded(saved);
    setCells(loadCells(saved, width) ?? fresh());
  }
  const [cmp, setCmp] = useState<CompareResult | null>(null);
  const [actual, setActual] = useState<{ result?: QueryResult; error?: string } | null>(null);
  const [running, setRunning] = useState(false);
  const sql = problem.solutions?.[dialect] ?? "";
  if (!expected || !input) return null;

  const rows = fixedRows ? Array.from({ length: expected.rows.length }, (_, i) => cells[i] ?? Array.from({ length: width }, () => "")) : cells;
  const reads = rows.map((r) => r.map((t, k) => (copied[k] ? null : readCell(t))));
  const ready = reads.every((r) => r.every((c) => c === null || (c.kind !== "empty" && c.kind !== "bad")));

  const edit = (next: string[][]) => {
    setCells(next);
    setCmp(null);
  };
  const setCell = (i: number, k: number, v: string) => edit(rows.map((r, ri) => (ri === i ? r.map((t, ki) => (ki === k ? v : t)) : r)));

  const grade = () => {
    const actualRows: Cell[][] = rows.map((r, i) =>
      r.map((_, k) => {
        if (copied[k]) return expected.rows[i][k];
        const c = reads[i][k]!;
        return c.kind === "expr" ? c.value : c.kind === "value" ? c.value : null;
      }),
    );
    const res = compareResult(expected, { columns: new Array<string>(width).fill(""), rows: actualRows, ms: 0, truncated: false });
    setCmp(res);
    const answer = JSON.stringify({ v: 2, cells: rows });
    setLoaded(answer);
    update((p) => ({ attempts: p.attempts + 1, passed: p.passed || res.pass, predictAnswer: answer, passedAt: res.pass && !p.passed ? new Date().toISOString() : p.passedAt }));
    onGraded?.(res.pass);
  };

  const runActual = async () => {
    setRunning(true);
    try {
      setActual({ result: await execute(sql) });
    } catch (err) {
      setActual({ error: err instanceof QueryError ? err.message : String(err) });
    } finally {
      setRunning(false);
    }
  };

  const graded = cmp !== null;
  const showAnswer = mode === "practice" && graded;

  return (
    <div className="flex flex-col gap-3">
      <DialectSelector value={dialect} onChange={onDialectChange} status={status} />
      <div className="overflow-hidden rounded-2xl bg-surface ring-1 ring-line ring-inset">
        <p className="border-b border-line px-3.5 py-2.5 text-[12.5px] font-bold text-muted">{input.title}</p>
        <ResultGrid columns={input.columns} rows={input.rows} caption={input.title} />
      </div>
      <div className="min-h-[10rem] overflow-hidden rounded-2xl bg-code-bg ring-1 ring-line ring-inset">
        <SqlEditor value={sql} onChange={() => {}} dialect={dialect} readOnly />
      </div>
      <div className="rounded-2xl bg-surface p-3.5 ring-1 ring-line ring-inset">
        <p className="mb-2 text-xs font-medium text-muted">값이나 계산식(19+18, ROUND(59/6, 2))을 적고, 값이 없으면 NULL</p>
        <div className="-mx-1 overflow-x-auto">
          <table aria-label="예상 결과" className="border-separate border-spacing-1 font-mono text-[13px]">
            <thead>
              <tr>
                {expected.columns.map((c) => (
                  <th key={c} scope="col" className="px-1.5 text-left text-xs font-semibold whitespace-nowrap text-muted">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((t, k) =>
                    copied[k] ? (
                      <td key={k} className="h-9 px-1.5 align-top leading-9 whitespace-nowrap text-fg-2">
                        {cellText(expected.rows[i][k])}
                      </td>
                    ) : (
                      <td key={k} className="align-top">
                        <CellBox value={t} label={`${expected.columns[k]} ${i + 1}행`} onChange={(v) => setCell(i, k, v)} />
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!fixedRows && (
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-xs font-medium text-muted">결과 {rows.length}행</span>
            <Button size="xs" tone="ghost" onClick={() => edit([...rows, Array.from({ length: width }, () => "")])}>
              행 추가
            </Button>
            <Button size="xs" tone="ghost" onClick={() => edit(rows.slice(0, -1))} disabled={!rows.length}>
              행 빼기
            </Button>
          </div>
        )}
        <div className="mt-3 flex items-center gap-2">
          <Button size="sm" onClick={grade} disabled={!ready}>
            채점
          </Button>
          {graded && (
            <Button size="sm" tone="ghost" onClick={runActual} disabled={running || status.state !== "ready"}>
              {running ? "실행 중" : "실행해서 확인"}
            </Button>
          )}
        </div>
      </div>
      {cmp && <GradeBanner cmp={cmp} diagnoses={[]} ms={0} />}
      {actual?.error && (
        <pre className="rounded-2xl bg-fail-soft px-4 py-3 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap text-fail-ink ring-1 ring-fail/30 ring-inset">{actual.error}</pre>
      )}
      {(actual?.result || showAnswer) && (
        <div className="overflow-hidden rounded-2xl bg-surface ring-1 ring-line ring-inset">
          <UTabs
            label="결과 보기"
            listClassName="px-4"
            items={[
              ...(actual?.result
                ? [{ value: "actual", label: `${DIALECT_LABEL[dialect]} 실행 결과 ${actual.result.rows.length}행`, content: <ResultGrid columns={actual.result.columns} rows={actual.result.rows} caption="실행 결과" /> }]
                : []),
              ...(showAnswer ? [{ value: "expected", label: `정답 결과 ${expected.rows.length}행`, content: <ResultGrid columns={expected.columns} rows={expected.rows} caption="정답 결과" /> }] : []),
            ]}
          />
        </div>
      )}
      {showAnswer && problem.explanation && (
        <Explanation text={problem.explanation}>{problem.dialectNotes?.[dialect] && <p className="text-[12.5px] leading-relaxed font-medium text-muted">{problem.dialectNotes[dialect]}</p>}</Explanation>
      )}
    </div>
  );
}

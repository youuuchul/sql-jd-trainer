import type { Cell } from "@/lib/content/types";

/** 칸에 적은 값. 계산식이면 계산한 숫자, 식이 깨졌으면 bad */
export type CellInput = { kind: "empty" } | { kind: "value"; value: Cell } | { kind: "expr"; value: number } | { kind: "bad" };

const FUNCS: Record<string, (x: number, n?: number) => number> = {
  /** SQL 처럼 0.5 는 0 에서 먼 쪽으로 올린다. 1.005 같은 이진 오차는 15자리에서 자른다 */
  ROUND: (x, n = 0) => {
    const f = 10 ** n;
    return (Math.sign(x) * Math.round(Number((Math.abs(x) * f).toPrecision(15)))) / f;
  },
  FLOOR: (x) => Math.floor(x),
  CEIL: (x) => Math.ceil(x),
};

const tokenize = (s: string): string[] | null => {
  const tokens = s.match(/\d+(?:\.\d+)?|[A-Za-z]+|[-+*/(),]|\S/g) ?? [];
  return tokens.every((t) => /^(\d+(\.\d+)?|[A-Za-z]+|[-+*/(),])$/.test(t)) ? tokens : null;
};

/** 숫자·괄호·+ - * / 와 ROUND·FLOOR·CEIL 만 계산한다. 깨진 식이면 null */
const evaluate = (tokens: string[]): number | null => {
  let i = 0;
  const peek = () => tokens[i];
  const expr = (): number => {
    let v = term();
    while (peek() === "+" || peek() === "-") v = tokens[i++] === "+" ? v + term() : v - term();
    return v;
  };
  const term = (): number => {
    let v = factor();
    while (peek() === "*" || peek() === "/") {
      const op = tokens[i++];
      const r = factor();
      if (op === "/" && r === 0) throw new Error("0 으로 나눔");
      v = op === "*" ? v * r : v / r;
    }
    return v;
  };
  const factor = (): number => {
    const t = tokens[i++];
    if (t === "-") return -factor();
    if (t === "(") {
      const v = expr();
      if (tokens[i++] !== ")") throw new Error("괄호");
      return v;
    }
    if (t !== undefined && /^\d/.test(t)) return Number(t);
    const fn = t === undefined ? undefined : FUNCS[t.toUpperCase()];
    if (!fn || tokens[i++] !== "(") throw new Error("식");
    const x = expr();
    const n = peek() === "," ? (i++, expr()) : undefined;
    if (tokens[i++] !== ")") throw new Error("괄호");
    return fn(x, n);
  };
  try {
    const v = expr();
    return i === tokens.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
};

/**
 * 출력 예측 칸에 적은 글을 채점용 값으로 바꾼다.
 * NULL 은 null, 19+18 이나 ROUND(59/6, 2) 같은 계산식은 계산한 숫자, 나머지는 따옴표를 뗀 글자 그대로다.
 * 날짜(2025-05-01)·시각(18:00)·맨 앞의 마이너스 하나(-45000)는 계산식으로 보지 않는다.
 */
export const readCell = (text: string): CellInput => {
  const s = text.trim().replace(/^["']|["']$/g, "");
  if (s === "") return { kind: "empty" };
  if (/^null$/i.test(s)) return { kind: "value", value: null };
  const looksDate = /^\d{4}-\d{2}(-\d{2})?( \d{1,2}:\d{2}(:\d{2})?)?$/.test(s) || /^\d{1,2}:\d{2}(:\d{2})?$/.test(s);
  const looksExpr = !looksDate && /[+*/()]|.-/.test(s) && /^[\d\s.+\-*/(),]+$/.test(s.replace(/\b(round|floor|ceil)\b/gi, ""));
  if (!looksExpr) return { kind: "value", value: s };
  const tokens = tokenize(s);
  const v = tokens && evaluate(tokens);
  return v === null || v === undefined ? { kind: "bad" } : { kind: "expr", value: v };
};

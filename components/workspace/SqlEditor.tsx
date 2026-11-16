"use client";
import CodeMirror, { EditorView, keymap, Prec, type Extension } from "@uiw/react-codemirror";
import { acceptCompletion, type Completion, type CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { indentMore, toggleComment } from "@codemirror/commands";
import { MySQL, PostgreSQL, StandardSQL, sql, type SQLNamespace } from "@codemirror/lang-sql";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { useMemo } from "react";
import type { Dialect, SchemaDef } from "@/lib/content/types";

const theme = EditorView.theme(
  {
    "&": { backgroundColor: "var(--color-code-bg)", color: "var(--color-code-fg)" },
    ".cm-content": { caretColor: "var(--color-fg)", padding: "12px 0" },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--color-fg)" },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection": {
      backgroundColor: "color-mix(in srgb, var(--color-accent) 35%, transparent)",
    },
    ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--color-fg) 4%, transparent)" },
    ".cm-gutters": { backgroundColor: "var(--color-code-bg)", color: "var(--color-faint)", border: "none", paddingLeft: "6px" },
    ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--color-fg-2)" },
    ".cm-lineNumbers .cm-gutterElement": { minWidth: "2.4em" },
    ".cm-tooltip": { backgroundColor: "var(--color-surface)", color: "var(--color-fg)", border: "1px solid var(--color-line-2)", borderRadius: "12px", overflow: "hidden", boxShadow: "0 10px 28px -12px rgb(0 0 0 / 0.35)" },
    ".cm-tooltip-autocomplete > ul": { fontFamily: "var(--font-mono)", fontSize: "12.5px" },
    ".cm-tooltip-autocomplete > ul > li": { padding: "3px 10px" },
    ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "var(--color-accent-soft)", color: "var(--color-accent-ink)" },
    ".cm-completionDetail": { color: "var(--color-muted)", fontStyle: "normal" },
    ".cm-completionMatchedText": { textDecoration: "none", fontWeight: "700", color: "var(--color-accent-ink)" },
    ".cm-completionInfo": { backgroundColor: "var(--color-surface)", color: "var(--color-fg-2)", border: "1px solid var(--color-line-2)" },
    ".cm-matchingBracket": { backgroundColor: "color-mix(in srgb, var(--color-accent) 25%, transparent)", outline: "none" },
    ".cm-prewritten": { backgroundColor: "color-mix(in srgb, var(--color-fg) 4.5%, transparent)" },
    ".cm-writespot": { boxShadow: "inset 3px 0 0 var(--color-accent)" },
  },
  { dark: true },
);

const highlight = HighlightStyle.define([
  { tag: t.keyword, color: "var(--color-syntax-keyword)", fontWeight: "500" },
  { tag: [t.string, t.special(t.string)], color: "var(--color-syntax-string)" },
  { tag: [t.number, t.bool, t.null], color: "var(--color-syntax-number)" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "var(--color-syntax-comment)", fontStyle: "italic" },
  { tag: [t.function(t.variableName), t.standard(t.name)], color: "var(--color-syntax-function)" },
  { tag: t.operator, color: "var(--color-fg)" },
  { tag: t.typeName, color: "var(--color-dialect-bq)" },
]);

const DIALECT_MAP = { postgres: PostgreSQL, mysql: MySQL, bigquery: StandardSQL } as const;

/** 테이블과 "테이블." "별칭." 뒤 컬럼 자동완성용 네임스페이스 */
const toNamespace = (schema: SchemaDef): SQLNamespace =>
  Object.fromEntries(
    schema.tables.map((t) => [
      t.name,
      {
        self: { label: t.name, type: "type", detail: t.grain, info: t.description },
        children: t.columns.map((c) => ({ label: c.name, type: "property", detail: c.type, info: c.description })),
      },
    ]),
  );

/** 접두어 없이 입력한 컬럼 이름. 점 뒤는 스키마 자동완성이 맡는다 */
const columnSource = (schema: SchemaDef) => {
  const seen = new Map<string, Completion>();
  for (const t of schema.tables)
    for (const c of t.columns) {
      const prev = seen.get(c.name);
      seen.set(c.name, { label: c.name, type: "property", detail: prev ? `${prev.detail}, ${t.name}` : t.name, boost: -1 });
    }
  const options = [...seen.values()];
  return (ctx: CompletionContext): CompletionResult | null => {
    const word = ctx.matchBefore(/\w+/);
    if (!word || (word.from === word.to && !ctx.explicit)) return null;
    if (ctx.state.sliceDoc(word.from - 1, word.from) === ".") return null;
    return { from: word.from, options, validFor: /^\w*$/ };
  };
};

/** Tab: 자동완성 목록이 떠 있으면 고르고, 여러 글자를 골랐으면 그 줄들을 들이고, 아니면 커서 자리에 들여쓰기를 넣는다 */
const tabKey = (view: EditorView): boolean => {
  if (acceptCompletion(view)) return true;
  if (view.state.selection.ranges.some((r) => !r.empty)) return indentMore(view);
  if (view.state.readOnly) return false;
  view.dispatch(view.state.update(view.state.replaceSelection(view.state.facet(indentUnit)), { scrollIntoView: true, userEvent: "input" }));
  return true;
};

/** 한글 입력 상태처럼 key 가 "/" 로 오지 않아도 Cmd(Ctrl)+슬래시 자리 키면 주석을 넣고 뺀다 */
const commentByKeyPosition = EditorView.domEventHandlers({
  keydown: (e, view) => (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.code === "Slash" && e.key !== "/" && toggleComment(view),
});

const PREWRITTEN = Decoration.line({ class: "cm-prewritten" });
const WRITESPOT = Decoration.line({ class: "cm-writespot" });

/** 미리 써 준 줄은 옅은 배경, 작성 자리([작성] 표시 줄)와 새로 쓴 줄은 왼쪽 강조선. 편집은 막지 않는다 */
const prewrittenLines = (starter: string): Extension => {
  const given = new Set(starter.split("\n").map((l) => l.trim()).filter(Boolean));
  const build = (view: EditorView): DecorationSet => {
    const b = new RangeSetBuilder<Decoration>();
    let last = 0;
    for (const { from, to } of view.visibleRanges) {
      for (let pos = from; pos <= to; ) {
        const line = view.state.doc.lineAt(pos);
        const t = line.text.trim();
        if (line.number > last && t) b.add(line.from, line.from, t.includes("[작성]") || !given.has(t) ? WRITESPOT : PREWRITTEN);
        last = line.number;
        pos = line.to + 1;
      }
    }
    return b.finish();
  };
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view);
      }
      update(u: ViewUpdate) {
        if (u.docChanged || u.viewportChanged) this.decorations = build(u.view);
      }
    },
    { decorations: (v) => v.decorations },
  );
};

export interface SqlEditorProps {
  value: string;
  onChange: (v: string) => void;
  dialect: Dialect;
  onRun?: () => void;
  readOnly?: boolean;
  /** 주면 테이블·컬럼을 자동완성한다 */
  schema?: SchemaDef;
  /** 미리 써 준 시작 쿼리. 주면 미리 쓴 줄과 작성 자리를 구분해 표시한다 */
  prewritten?: string;
  /** 커서·선택 위치가 바뀔 때마다 받는다 */
  onSelection?: (from: number, to: number) => void;
}

export function SqlEditor({ value, onChange, dialect, onRun, readOnly = false, schema, prewritten, onSelection }: SqlEditorProps) {
  const extensions = useMemo<Extension[]>(() => {
    const lang = sql({ dialect: DIALECT_MAP[dialect], upperCaseKeywords: true, schema: schema ? toNamespace(schema) : undefined });
    return [
      lang,
      ...(schema ? [lang.language.data.of({ autocomplete: columnSource(schema) })] : []),
      theme,
      syntaxHighlighting(highlight),
      Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => (onRun?.(), true) }, { key: "Tab", run: tabKey }])),
      commentByKeyPosition,
      EditorView.lineWrapping,
      ...(prewritten ? [prewrittenLines(prewritten)] : []),
    ];
  }, [dialect, onRun, schema, prewritten]);
  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      onUpdate={onSelection ? (u) => (u.selectionSet || u.docChanged) && onSelection(u.state.selection.main.from, u.state.selection.main.to) : undefined}
      extensions={extensions}
      height="100%"
      readOnly={readOnly}
      theme="none"
      basicSetup={{ foldGutter: false, highlightActiveLineGutter: true, autocompletion: true, searchKeymap: false }}
      className="h-full"
      aria-label="SQL 편집기"
    />
  );
}

"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { normalizeSyncCode } from "@/lib/sync/code";
import { createSync, joinSync, leaveSync, syncNow, useSyncStatus } from "@/lib/sync/client";

const timeLabel = (ms: number) => new Date(ms).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });

/** 기기 동기화: 코드를 만들거나 다른 기기의 코드를 넣어 학습 기록을 합친다 */
export function SyncPanel() {
  const { link, phase, message } = useSyncStatus();
  const [input, setInput] = useState("");
  const [copied, setCopied] = useState(false);
  const valid = normalizeSyncCode(input) !== null;

  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(`${window.location.origin}/#sync=${link.code}`).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const state = phase === "syncing" ? "동기화 중" : phase === "error" ? message : link?.lastAt ? `마지막 동기화 ${timeLabel(link.lastAt)}` : "";

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-fg-2">기기 동기화</p>
      {link ? (
        <>
          <div className="flex items-center gap-2">
            <code data-testid="sync-code" className="flex-1 font-mono text-[17px] font-bold tracking-[0.04em]">
              {link.code}
            </code>
            <Button size="xs" tone="ghost" onClick={copy}>
              {copied ? "복사됨" : "링크 복사"}
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted">다른 기기에서 이 코드를 넣거나 링크를 열면 기록이 합쳐집니다</p>
          <div className="mt-2.5 flex items-center gap-2">
            <span role="status" className={`flex-1 text-xs ${phase === "error" ? "font-semibold text-fail-ink" : "text-muted"}`}>
              {state}
            </span>
            <Button size="xs" tone="ghost" onClick={() => void syncNow()} disabled={phase === "syncing"}>
              지금 동기화
            </Button>
            <Button size="xs" tone="ghost" onClick={leaveSync}>
              끊기
            </Button>
          </div>
        </>
      ) : (
        <>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (joinSync(input)) setInput("");
            }}
          >
            <label htmlFor="sync-code-input" className="sr-only">
              동기화 코드
            </label>
            <input
              id="sync-code-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="ABCD-EFGH-JKMN"
              className="h-10 min-w-0 flex-1 rounded-xl bg-surface px-3 font-mono text-[16px] text-fg uppercase shadow-[inset_0_0_0_1.5px_var(--color-line)] outline-none placeholder:text-faint focus:shadow-[inset_0_0_0_2px_var(--color-accent)]"
            />
            <Button type="submit" size="sm" disabled={!valid}>
              연결
            </Button>
          </form>
          <Button full size="sm" tone="ghost" className="mt-2" onClick={() => void createSync()}>
            이 기기에서 새 코드 만들기
          </Button>
          {phase === "error" && (
            <p role="alert" className="mt-2 text-xs font-semibold text-fail-ink">
              {message}
            </p>
          )}
        </>
      )}
    </div>
  );
}

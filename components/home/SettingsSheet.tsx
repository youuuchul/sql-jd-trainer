"use client";
import { SegmentedControl } from "@/components/ui-lab/components/segmented-control/SegmentedControl";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { DIALECT_LABEL, UI_DIALECTS } from "@/lib/content/types";
import type { DialectFilter } from "@/lib/daily/srs";
import type { DailySettings } from "@/lib/daily/store";
import { PushToggle } from "@/components/daily/PushToggle";
import { SyncPanel } from "./SyncPanel";

const GOALS = [5, 10, 20, 30] as const;
const DIALECT_OPTIONS: { value: DialectFilter; label: string }[] = [{ value: "all", label: "전체" }, ...UI_DIALECTS.map((d) => ({ value: d, label: DIALECT_LABEL[d] }))];

/** 하루 목표·방언·알림. 모바일은 아래에서 올라오는 시트, 데스크톱은 가운데 상자 */
export function SettingsSheet({ goal, dialect, onChange, onClose }: { goal: number; dialect: DialectFilter; onChange: (patch: Partial<DailySettings>) => void; onClose: () => void }) {
  return (
    <Sheet label="설정" onClose={onClose}>
      <h2 className="mb-4 text-xl font-extrabold tracking-[-0.03em]">설정</h2>
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-semibold text-fg-2">하루 목표</p>
          <SegmentedControl label="하루 목표" size="sm" options={GOALS.map((g) => ({ value: String(g), label: `${g}장` }))} value={String(goal)} onChange={(v) => onChange({ goal: Number(v) })} />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-fg-2">방언</p>
          <SegmentedControl label="방언" size="sm" options={DIALECT_OPTIONS} value={dialect} onChange={(v) => onChange({ dialect: v })} />
        </div>
        <PushToggle goal={goal} />
        <SyncPanel />
      </div>
      <Button full tone="ghost" size="sm" className="mt-6" onClick={onClose}>
        닫기
      </Button>
    </Sheet>
  );
}

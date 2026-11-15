/** 저장소가 기록을 바꿨을 때 */
export const LOCAL_WRITE = "sjt:local-write";
/** 동기화가 localStorage 를 바꿨을 때. 저장소는 캐시를 버리고 다시 읽는다 */
export const SYNC_APPLIED = "sjt:sync-applied";

export const announceWrite = () => window.dispatchEvent(new Event(LOCAL_WRITE));

/** 모듈을 처음 읽을 때 한 번 건다. 서버에서는 아무것도 하지 않는다 */
export const onSyncApplied = (reload: () => void) => {
  if (typeof window !== "undefined") window.addEventListener(SYNC_APPLIED, reload);
};

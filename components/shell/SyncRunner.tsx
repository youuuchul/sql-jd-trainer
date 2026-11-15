"use client";
import { useEffect } from "react";
import { startSync } from "@/lib/sync/client";

/** 앱을 열면 기기 동기화를 시작한다. 연결된 코드가 없으면 아무것도 하지 않는다 */
export function SyncRunner() {
  useEffect(() => startSync(), []);
  return null;
}

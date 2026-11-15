/** 헷갈리는 0·O·1·I 를 뺀 32자 */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const SYNC_CODE = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

const random = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHABET[b % 32]).join("");

/** ABCD-EFGH-JKMN 꼴 12자(60비트) */
export const newSyncCode = () => random(12).replace(/(.{4})(?=.)/g, "$1-");
export const newDeviceId = () => random(10);

/** 공백·대시 없이 쳐도 코드 꼴로 맞춘다. 맞출 수 없으면 null */
export const normalizeSyncCode = (input: string): string | null => {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const code = raw.replace(/(.{4})(?=.)/g, "$1-");
  return SYNC_CODE.test(code) ? code : null;
};

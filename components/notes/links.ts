/** 노트 보기 주소. 노트는 이 기기·동기화 기록에만 있어 경로 대신 쿼리로 id 를 넘긴다 */
export const noteHref = (id: string) => `/skills/notes/view?id=${encodeURIComponent(id)}`;

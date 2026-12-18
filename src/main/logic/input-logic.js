// 패널 안 사용자 입력 시각 기반 판단.
export const EXTERNAL_OPEN_WINDOW_MS = 5000;

/** 새 탭 링크를 외부 브라우저로 열어도 되는가: 최근 5초 안에 사용자가 패널을 조작했을 때만. */
export const allowExternalOpen = (now, lastInputAt) => lastInputAt > 0 && now - lastInputAt < EXTERNAL_OPEN_WINDOW_MS;

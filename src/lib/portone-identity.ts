/**
 * 포트원 본인인증 — 인증 창 띄우기(아이디 · 비밀번호 찾기 · 회원가입의 연락처, 2026-12-02 사용자).
 *
 * 흐름(포트원 V2 브라우저 SDK · KG이니시스 통합인증):
 *  1. [본인인증] → 포트원 인증 창(requestIdentityVerification). 인증 수단 선택 · 이름 · 생년월일 · 휴대폰 확인은 그 창에서만 한다.
 *  2. 창이 끝나면 결과가 돌아온다 — code 가 없으면 성공.
 *  3. (아직 없음) 서버가 API Secret 으로 인증 결과(이름 · CI 등)를 조회해 회원과 맞는지 본다. POC 는 창이 성공으로 끝났는지만 본다
 *     — 회원은 화면에 넣은 이름(아이디) + 휴대폰 번호로 찾는다. API Secret 은 프런트 · 채팅 · 깃에 두지 않는다.
 *
 * 키는 .env(커밋한다) 의 NEXT_PUBLIC_PORTONE_STORE_ID(상점 아이디) · NEXT_PUBLIC_PORTONE_IDV_CHANNEL_KEY(채널 키) — 둘 다 브라우저에 실리는 공개용 값.
 * 지금 채널은 '테스트 연동'(계약 전 공용 테스트 상점)이다. 깃에 올라가는 .env 에 있어 어디서 빌드하든 창이 뜬다.
 */
import { EXTERNAL } from '@/lib/external-services';

const STORE_ID = process.env.NEXT_PUBLIC_PORTONE_STORE_ID ?? '';
const CHANNEL_KEY = process.env.NEXT_PUBLIC_PORTONE_IDV_CHANNEL_KEY ?? '';
/** 인증 창을 띄울 수 있는지 — 두 키가 다 있을 때만 */
export const identityReady = () => STORE_ID.length > 0 && CHANNEL_KEY.length > 0;

interface IdentityResponse {
  identityVerificationId?: string;
  code?: string;
  message?: string;
}
interface PortOneSdk {
  requestIdentityVerification: (opts: {
    storeId: string;
    channelKey: string;
    identityVerificationId: string;
    redirectUrl?: string;
    bypass?: { inicisUnified?: { flgFixedUser: 'Y' | 'N' } };
  }) => Promise<IdentityResponse | undefined>;
}
declare global {
  interface Window {
    PortOne?: PortOneSdk;
  }
}

let loading: Promise<PortOneSdk> | null = null;
function loadSdk(): Promise<PortOneSdk> {
  if (typeof window === 'undefined') return Promise.reject(new Error('브라우저에서만'));
  if (window.PortOne) return Promise.resolve(window.PortOne);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = EXTERNAL.portoneScript;
      s.async = true;
      s.onload = () => (window.PortOne ? resolve(window.PortOne) : reject(new Error('포트원 SDK 를 불러오지 못했습니다')));
      s.onerror = () => {
        loading = null;
        reject(new Error('포트원 SDK 를 불러오지 못했습니다'));
      };
      document.head.appendChild(s);
    });
  }
  return loading;
}

/** 인증 창을 띄운다 — 성공이면 ok, 닫았거나 실패면 인증사가 준 문구 */
export async function requestIdentity(): Promise<{ ok: true } | { ok: false; message?: string }> {
  const sdk = await loadSdk();
  const res = await sdk.requestIdentityVerification({
    storeId: STORE_ID,
    channelKey: CHANNEL_KEY,
    // 인증 한 번에 번호 하나 — 끝난 번호로 다시 요청하면 실패한다
    identityVerificationId: `idv-${crypto.randomUUID()}`,
    redirectUrl: window.location.href,
    // KG이니시스 통합인증 필수 값 — N = 인증할 사람을 미리 정하지 않는다(창에서 직접 입력)
    bypass: { inicisUnified: { flgFixedUser: 'N' } },
  });
  if (!res || res.code) return { ok: false, message: res?.message };
  return { ok: true };
}

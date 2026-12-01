/**
 * 지금 날씨(실시간) — 관제 홈 상단의 기온 · 풍향/풍속. 기상청 API허브 방재기상관측(AWS) 매분자료(nph-aws2_min).
 * 로컬 서버(npm run toss 의 /weather/now) 또는 배포 워커(/api/weather/now)가 기상청을 부르고, 화면은 그 답만 받는다
 * (키가 주소에 들어가서 화면이 직접 부르지 않는다 — 기상특보 lib/weather-warning 과 같은 방식).
 *
 * · 너무 자주 부르지 않는다(2026-12-01 사용자) — 서버 · 워커가 10분 동안 같은 답을 쓰고, 화면도 10분에 한 번만 다시 받는다.
 * · 지점은 장생포(898, 남구 매암동 — 산단 기준점에서 약 3.3 km로 가장 가까운 AWS 지점. 2026-12-01 지점정보 API 로 확인, 전에는 울산 152 · 약 8.4 km) — 서버 · 워커의 KMA_AWS_STN 한 곳.
 * · 기온은 1분 평균(TA), 바람은 10분 평균(WD10 · WS10 — 1분 값보다 덜 흔들린다).
 * · 서버가 꺼져 있거나 키가 없으면 값이 없다 — 화면은 '-' 로 둔다(지어낸 값을 넣지 않는다. 전에는 '25.4°C · 남남동 3.1m/s'가 고정으로 적혀 있었다).
 * 2026-12-01 실제 응답으로 확인: disp=3 이면 JSON { data: [{ YYMMDDHHMI, STN, WD10, WS10, TA, … }] }, 관측이 없으면 -50 아래 값.
 */
import { useEffect, useState } from 'react';
import { TOSS_SERVER_URL } from '@/lib/toss-billing';

export interface WeatherNow {
  /** 관측 시각(KST) — YYYY-MM-DDTHH:mm:00 */
  observedAt: string;
  station: number;
  /** 기온(°C) — 관측이 없으면 null */
  tempC: number | null;
  /** 풍향(도, 0 = 북 · 90 = 동) · 풍속(m/s) — 10분 평균 */
  windDeg: number | null;
  windMs: number | null;
}

const REFRESH_MS = 10 * 60_000;
let cached: WeatherNow | null = null;
let loadedAt = 0;
let inflight: Promise<WeatherNow | null> | null = null;

async function load(): Promise<WeatherNow | null> {
  const read = async (r: Response) => (r.ok ? ((await r.json()) as WeatherNow) : null);
  // 로컬 서버가 있으면 그쪽, 없거나 실패하면 배포 워커
  if (TOSS_SERVER_URL) {
    try {
      const got = await read(await fetch(`${TOSS_SERVER_URL}/weather/now`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }));
      if (got) return got;
    } catch {
      /* 서버 꺼짐 — 아래로 */
    }
  }
  try {
    const got = await read(await fetch('/api/weather/now'));
    if (got) return got;
  } catch {
    /* 연결 안 됨 */
  }
  return null;
}

function fetchWeatherNow(): Promise<WeatherNow | null> {
  if (cached && Date.now() - loadedAt < REFRESH_MS) return Promise.resolve(cached);
  inflight ??= load()
    .then((got) => {
      if (got) cached = got;
      loadedAt = Date.now();
      return cached;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** 지금 날씨 — 처음 한 번 받고 10분마다 다시. 아직 못 받았으면 null */
export function useWeatherNow(): WeatherNow | null {
  const [now, setNow] = useState<WeatherNow | null>(cached);
  useEffect(() => {
    let alive = true;
    const run = () => void fetchWeatherNow().then((w) => alive && setNow(w));
    run();
    const id = setInterval(run, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return now;
}

const DIR16 = ['북', '북북동', '북동', '동북동', '동', '동남동', '남동', '남남동', '남', '남남서', '남서', '서남서', '서', '서북서', '북서', '북북서'];
/** 풍향(도) → 16방위 이름 */
export const windDirName = (deg: number) => DIR16[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16]!;

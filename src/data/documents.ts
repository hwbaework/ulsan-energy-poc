/**
 * 문서 목록 — 화면이 보여 주거나 만들어 주는 문서가 무엇이고 어디 있는지 한 표로.
 * 파일은 `public/docs/` 아래 두 폴더로 나눈다.
 *   · official/ — **실제 문서**: 법령 서식(별지) · 지침 · 고시 · 실제 보고서. 원본 그대로 두고 고치지 않는다.
 *   · samples/  — **제작 샘플**: 화면을 보여 주려고 만든 문서. 지어낸 값이 들어 있어 화면에 '샘플'이라고 표시한다.
 * 파일 이름은 영문(주소가 되므로), 한글 이름은 이 표의 title 에 적는다.
 * 문서를 더하거나 옮기면 이 표를 같이 고친다.
 */

/** 실제 문서인지 제작한 것인지 */
export type DocKind = '실제 문서' | '제작 샘플' | '확인 필요';

/** 폴더 — 코드에서 경로를 직접 적지 않고 여기서 가져다 쓴다 */
export const DOC_DIR = {
  /** 외부사업 타당성 평가 및 감축량 인증에 관한 지침 별지 제1호 ~ 제36호 (법제처 원본, PDF · HWPX) */
  offsetForms: '/docs/official/offset-forms',
  /** 온실가스 배출권의 거래에 관한 고시 별지 (법제처 원본) */
  tradeForms: '/docs/official/trade-forms',
  /** 카본 마켓 참고 문서 — 방법론 · 업체 명단 */
  carbon: '/docs/official/carbon',
  /** 실제 보고서 — 컨설팅 결과보고서 */
  reports: '/docs/official/reports',
  /** RE100 교육 자료 — 가이던스 · K-RE100 흐름도 · 고시 */
  re100: '/docs/official/re100',
  /** 제작 샘플 */
  samples: '/docs/samples',
} as const;

/** 별지 파일 이름(확장자 빼고) — 번호 '11의2' 는 offset-form-11-2 */
export const offsetFormFile = (no: string) => {
  const [n, sub] = no.split('의');
  return `${DOC_DIR.offsetForms}/offset-form-${sub ? `${n}-${sub}` : n}`;
};
export const tradeFormFile = (no: string) => `${DOC_DIR.tradeForms}/trade-form-${no}`;

/** 파일 하나짜리 문서 — 코드는 이 값을 가져다 쓴다 */
export const DOC_FILE = {
  offsetMethod: `${DOC_DIR.carbon}/offset-method-01b-011.pdf`,
  ghgTargetCompanies: `${DOC_DIR.carbon}/ghg-target-companies-2025.xls`,
  hanilRe100Report: `${DOC_DIR.reports}/hanil-re100-report-v2.0.pdf`,
  taxInvoiceSample: `${DOC_DIR.samples}/tax-invoice-2026-09-hanil.pdf`,
  bizLicenseSample: `${DOC_DIR.samples}/biz-license-sample.webp`,
  /** 계약서 양식 — 실제 양식인지 제작한 것인지 확인 전이라 아직 옮기지 않았다 */
  contractTemplate: '/docs/lease-contract-template.pdf',
} as const;

export interface DocEntry {
  /** 한글 이름 — 사람이 보는 이름 */
  title: string;
  kind: DocKind;
  /** 파일(또는 폴더) 위치 — public 기준 */
  path: string;
  /** 어디서 온 문서인지 */
  source: string;
  /** 쓰는 화면 */
  usedBy: string;
}

/** 파일로 있는 문서 */
export const DOCUMENTS: DocEntry[] = [
  { title: '외부사업 지침 별지 제1호 ~ 제36호 서식 (39종, PDF · HWPX)', kind: '실제 문서', path: DOC_DIR.offsetForms, source: '법제처 현행 별지(2025-10-07 시행)', usedBy: '카본 마켓 › 외부감축사업 보고서 · 준비 서류 (목록: src/lib/carbon-docs.ts OFFSET_FORMS)' },
  { title: '장외 거래 신고서 (거래 고시 별지 제7호)', kind: '실제 문서', path: `${tradeFormFile('7')}.pdf`, source: '법제처 현행 별지', usedBy: '카본 마켓 › 장외거래' },
  { title: '재생에너지 자가 사용 · 계통 연계 사업 방법론 (01B-011-Ver02)', kind: '실제 문서', path: DOC_FILE.offsetMethod, source: 'GIR 상쇄등록부 승인 방법론', usedBy: '카본 마켓 › 외부감축사업' },
  { title: '온실가스 명세서(할당대상업체 + 관리업체) 주요정보', kind: '실제 문서', path: DOC_FILE.ghgTargetCompanies, source: '온실가스종합정보센터', usedBy: '카본 마켓 › 장외거래' },
  { title: '(한일튜브) RE100 컨설팅 결과보고서 v2.0', kind: '실제 문서', path: DOC_FILE.hanilRe100Report, source: '실제 컨설팅 결과물', usedBy: 'RE100 › 컨설팅 › 문서 관리' },
  { title: 'RE100 가이던스 3종 · K-RE100 흐름도 6장 · 신재생에너지 지원 고시', kind: '실제 문서', path: DOC_DIR.re100, source: 'RE100 · 한국에너지공단 공개 자료', usedBy: 'RE100 › 교육' },
  { title: '세금계산서 샘플 (2026-09 한일튜브)', kind: '제작 샘플', path: DOC_FILE.taxInvoiceSample, source: '제작 — 사업자 정보가 지어낸 값이라 화면에 샘플 표시', usedBy: 'RE100 › 수익·정산 › 세금계산서' },
  { title: '사업자등록증 샘플', kind: '제작 샘플', path: DOC_FILE.bizLicenseSample, source: '제작', usedBy: '관리 › 기업 정보 · 기업 관리' },
  { title: '계약서 양식', kind: '확인 필요', path: DOC_FILE.contractTemplate, source: '실제 양식인지 제작한 것인지 확인 전', usedBy: 'RE100 › 전력거래 › 문서 관리' },
];

/** 파일이 없고 코드가 만드는 문서 — 양식이 코드 안에 있다 */
export const GENERATED_DOCUMENTS: { title: string; code: string; usedBy: string }[] = [
  { title: '청구서', code: 'src/lib/utils/exportBillingInvoice.ts · src/components/features/trading-poc/BillingPaper.tsx', usedBy: 'RE100 › 수익·정산 › 청구서' },
  { title: '세금계산서', code: 'src/lib/utils/taxInvoiceForm.ts · taxInvoiceFormSpec.json', usedBy: 'RE100 › 수익·정산 › 세금계산서' },
  { title: '계약서 · 변경 합의서 · 해지 합의서', code: 'src/components/features/trading-poc/DocumentSheet.tsx · ChangeProcessScreens.tsx', usedBy: 'RE100 › 전력거래 › 거래 이력 · 변경·해지 · 문서 관리' },
  { title: '온실가스 명세서', code: 'src/lib/utils/ghgStatementForm.ts', usedBy: 'E-데이터마켓 › 온실가스 인벤토리 › 명세서' },
  { title: '온실가스 보고서 · 통합관제 보고서', code: 'src/lib/utils/export.ts', usedBy: '온실가스 인벤토리 › 보고서, 통합관제 › 보고서' },
  { title: '교육 수료증', code: 'src/lib/utils/exportCertificate.ts', usedBy: 'RE100 › 교육' },
  { title: '무료진단 검토서', code: 'src/components/features/consulting/SimReport.tsx', usedBy: 'RE100 › 컨설팅 › 무료진단' },
];

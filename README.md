# 함성호 포트폴리오

웹 서비스, AI, 업무 자동화, 게임 및 콘텐츠 제작 경험을 소개하는 포트폴리오입니다. 공개 화면에서 프로젝트를 탐색하고, `/admin/`에서 로그인해 프로젝트·자격증·회사 이력을 등록·수정·삭제할 수 있습니다. 항목마다 공개 여부를 따로 관리합니다.

**Cloudflare Workers + Static Assets + D1**으로 운영 배포했습니다. 공개 화면과 관리자 API는 같은 주소를 사용합니다.

- [포트폴리오](https://ham-seongho-portfolio.haams704.workers.dev/)
- [관리자 로그인](https://ham-seongho-portfolio.haams704.workers.dev/admin/)

D1 생성·마이그레이션과 관리자 인증 설정을 완료했고 운영 API에서 로그인·데이터 편집·로그아웃을 확인했습니다. GitHub `portfolio/main` 푸시로 Cloudflare Workers Builds가 실행되고 운영 Worker에 자동 배포되는 것을 확인했습니다.

## 로컬 실행

Node.js 22 이상이 필요합니다. 앱의 서버는 Node 표준 기능을 사용하며, 배포 도구 Wrangler 4.171.0을 개발 의존성으로 고정했습니다. `npm ci`로 잠금 파일과 일치하는 도구를 설치합니다. 모든 명령은 이 저장소의 루트에서 실행합니다.

```sh
node --version
npm ci
npm run dev
```

- 공개 화면: <http://127.0.0.1:4173/>
- 관리자 화면: <http://127.0.0.1:4173/admin/>

첫 실행 시 로컬 관리자 비밀번호를 생성합니다. `.local/admin-password.txt`를 자신의 편집기에서 열어 확인하고 로그인합니다. 이 파일과 `.local/admin-config.json`의 인증 설정은 비공개 로컬 파일이며 Git과 정적 배포 대상에서 제외됩니다. 비밀번호를 공개 문서나 이슈에 붙여 넣지 않습니다.

개발 서버는 파일 변경을 감지해 다시 빌드합니다. 화면은 새로고침해 확인하며 종료는 `Ctrl+C`입니다. 다른 포트는 `PORT=4174 npm run dev`로 지정합니다.

| 명령 | 용도 |
|---|---|
| `npm ci` | 잠금 파일 기준 개발·배포 도구 설치 |
| `npm run dev` | 변경 감시·빌드·로컬 화면 및 관리자 API 실행 |
| `npm run build` | 공개 정적 파일 `dist/`와 초기 데이터 생성 |
| `npm run preview` | 빌드된 화면과 로컬 API 확인 |
| `npm test` | 자동 검증 실행 |
| `npm run check` | 테스트 후 빌드 |
| `npm run deploy` | Worker·정적 화면 배포 |
| `npm run db:migrate` | 스키마 변경 시 승인된 로컬 CLI 자격증명으로 운영 D1 마이그레이션 적용 |

로컬 편집 데이터는 `.local/content.json`에 저장됩니다. 운영 데이터는 D1 `portfolio-content`에 저장되며 로컬 파일과 자동 동기화되지 않습니다. 같은 DB를 유지한 재배포는 관리자에서 작성한 항목을 초기 데이터로 덮어쓰지 않습니다.

## 관리자에서 편집하는 내용

| 종류 | 입력 내용 |
|---|---|
| 프로젝트 | 프로젝트명, 주요 역할, 개발 기간, 기술 스택, 성과 및 기대효과 |
| 자격증 | 자격증명, 발급기관, 취득 연월, 선택적 증명 URL |
| 회사 이력 | 회사명, 직무, 시작·종료 연월 또는 재직 중, 업무 설명 |

기존 프로젝트는 확인된 공개 콘텐츠에서 초기화합니다. 확인되지 않은 개발 기간은 비워 두었으며 해당 프로젝트를 저장할 때 직접 입력합니다. 자격증과 회사 이력은 초기 항목이 없습니다. 실제 이력만 직접 등록하고, 공개 전에는 비공개 초안으로 저장할 수 있습니다. 사용 방법과 필드 기준은 [콘텐츠 편집 가이드](CONTENT_GUIDE.md)를 참고합니다.

## 파일 구성

```text
content/                 공개 프로필·초기 프로젝트 콘텐츠
src/                     공개 화면 동작과 스타일
public/                  배포용 정적 파일
public/admin/            관리자 화면·스크립트·스타일
server/                  공통 API·인증·로컬 및 D1 저장소
worker/                  Cloudflare 진입점·초기 데이터
migrations/              D1 스키마 변경
scripts/                 빌드·검증·로컬 실행 도구
tests/                   자동 검증
.github/workflows/       CI와 수동 Pages 배포
.local/                  로컬 콘텐츠·인증 정보; Git 제외
dist/                    정적 빌드 결과; 직접 편집하지 않음
```

`content/profile.json`은 소개·공개 연락 링크·대표 사이트 주소를 관리합니다. `apiBaseUrl`은 GitHub Pages에서 별도 Worker의 공개 데이터를 조회할 때 설정합니다. 관리자 로그인은 Worker 또는 로컬 서버의 같은 주소에서 사용합니다.

## 공개 범위와 운영 상태

정적 자산은 `dist/`만 배포합니다. 내부 근거인 `evidence`와 비공개 로컬 파일은 웹 출력에 포함하지 않습니다. 관리자 비밀번호 해시는 서버에서만 사용하며 운영 환경에서는 Cloudflare Secret에 등록합니다.

현재 운영 검증 범위는 [검증 기록](VALIDATION.md)에 정리했습니다. 일반 업데이트는 `npm ci` → `npm run check` → 변경 커밋 → `main` 푸시 순서로 수행합니다. Workers Builds가 테스트 성공 후 운영 Worker와 정적 화면을 자동 배포합니다. DB 스키마가 바뀐 경우에는 승인된 로컬 CLI 자격증명으로 `npm run db:migrate`를 먼저 적용한 뒤 GitHub에 푸시합니다. Workers Builds는 마이그레이션을 실행하지 않습니다. 수동 배포가 필요하면 로컬 인증 후 `npm run deploy`를 사용합니다. 연결 상태와 새 계정 최초 설정은 [배포 가이드](DEPLOYMENT.md)를 참고합니다. GitHub Pages는 별도의 선택 기능입니다.

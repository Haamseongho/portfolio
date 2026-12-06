# 배포 가이드

포트폴리오는 **Cloudflare Workers + Static Assets + D1**으로 운영 중입니다.

| 항목 | 현재 상태 |
|---|---|
| 공개 화면 | [ham-seongho-portfolio.haams704.workers.dev](https://ham-seongho-portfolio.haams704.workers.dev/) |
| 관리자 | [동일 Worker의 /admin/](https://ham-seongho-portfolio.haams704.workers.dev/admin/) |
| Worker | `ham-seongho-portfolio` — 배포 완료 |
| D1 | `portfolio-content`, 바인딩 `DB` — 생성·마이그레이션 적용 완료 |
| 관리자 인증 | Secret 등록 및 운영 로그인·로그아웃 검증 완료 |
| GitHub 자동 배포 | `portfolio/main` 푸시 → 테스트 → 운영 Worker 자동 배포 성공 확인 |
| Preview 배포 | 비활성화 구성 |
| 기존 청첩장 | `hnk-wedding`·`hoyakoong-wedding` Git 연결 해제, 공개·Preview 주소 비활성화, 기존 공개 주소 HTTP 404 확인 |

기존 청첩장의 코드·버전·데이터는 보존했습니다. 이전 청첩장 저장소를 수동으로 다시 배포하면 기존 설정에 따라 공개 주소가 재활성화될 수 있으므로, 현재 운영 업데이트에는 이 포트폴리오 저장소만 사용합니다.

## 1. 현재 운영 배포 업데이트

Node.js 22 이상을 사용합니다. Wrangler **4.171.0**이 개발 의존성으로 고정되어 있으며 `package-lock.json`을 함께 유지합니다.

```sh
npm ci
npm run check
```

검증을 통과한 변경을 커밋하고 `main`에 푸시합니다. Cloudflare Workers Builds가 테스트·빌드·운영 배포를 실행합니다. GitHub Actions의 검증 결과와 Cloudflare의 해당 커밋 배포 성공을 확인합니다. GitHub Actions만 성공했다고 운영 반영이 끝난 것은 아닙니다.

수동 배포가 필요하면 로컬 인증 후 `npm run deploy`를 사용합니다. 이 명령은 `wrangler deploy`를 실행합니다. Wrangler는 `wrangler.jsonc`의 `build.command`에 따라 `npm run build`를 실행한 뒤 Worker와 `dist/`를 배포합니다. 로컬에서 배포할 때는 해당 계정의 인증과 권한이 필요합니다.

DB 스키마가 바뀐 경우에는 **GitHub에 푸시하기 전에** 승인된 로컬 CLI 자격증명으로 마이그레이션을 적용합니다.

```sh
npm run db:migrate
```

이 명령은 `wrangler d1 migrations apply DB --remote`를 실행합니다. 적용 결과를 확인한 뒤 새 스키마를 사용하는 코드를 푸시·배포합니다. 스키마 변경이 없는 일반 배포에서는 실행할 필요가 없습니다. 최초 운영 마이그레이션은 이미 로컬 CLI로 적용했습니다.

같은 `DB` 바인딩을 유지하면 D1의 기존 항목·초안·삭제 상태가 보존됩니다. 마이그레이션은 아직 적용하지 않은 파일을 적용하며, `worker/seed.json`의 초기 항목은 최초 초기화 시에만 들어갑니다. 일반 업데이트에서 DB를 새로 만들거나 초기화 표시를 지우지 않습니다. 관리자 편집 내용은 Git 커밋이나 `.local/content.json`과 별개입니다.

### GitHub Workers Builds 연결

아래 설정으로 GitHub 연동을 완료했습니다. GitHub의 Cloudflare Workers and Pages 앱에서 `Haamseongho/portfolio`를 연결 대상으로 추가해 저장소 접근 경고를 해결했습니다. `main` 푸시로 시작된 Workers Builds의 테스트·배포 성공과 운영 반영을 확인했습니다.

저장소를 옮기거나 Git 연결을 다시 설정할 때는 GitHub 앱의 선택된 저장소 목록에 배포할 저장소가 포함되어 있는지 확인합니다. Cloudflare에서 저장소 이름이 표시되더라도 GitHub 앱의 접근 대상에서 빠져 있으면 푸시가 자동 빌드를 시작하지 못할 수 있습니다.

| 설정 | 값 |
|---|---|
| GitHub 저장소 | `portfolio` |
| Production branch | `main` |
| Root directory | 저장소 루트 `/` |
| Build command | `npm test` |
| Deploy command | `npm run deploy` |
| Preview builds | 비활성화 |

Workers Builds의 Git 연결과 명령은 대시보드 설정이며 `wrangler.jsonc`에 저장되지 않습니다. 배포 명령이 Wrangler의 `build.command`를 실행하므로 CI Build command에는 테스트를 지정해 정적 빌드를 중복하지 않습니다. `main` 푸시가 운영 빌드를 시작하며, 테스트 성공 후 Worker와 정적 자산을 배포합니다. [Cloudflare Workers Builds 설정](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)

Workers Builds의 기본 토큰에는 D1 직접 접근 권한이 포함되지 않습니다. 기존 D1이 바인딩된 Worker 배포는 유지하고, 스키마 변경은 승인된 로컬 CLI에서 별도로 처리합니다. Builds에는 `npm test`와 `npm run deploy`만 설정하며 이를 위해 토큰을 추가하거나 D1 권한을 확대하지 않습니다. [Cloudflare Builds API 토큰 범위](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#api-token)

운영 관리자 인증값은 Worker 런타임 Secret으로 유지하고 공개 소스나 빌드 로그에 출력하지 않습니다. Preview branch 실행은 끈 상태로 운영합니다. [Cloudflare 브랜치 제어](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)

### 로컬 확인

```sh
npm ci
npm run check
npm run dev
```

공개 화면과 `/admin/`에서 변경을 확인합니다. 로컬 저장소 `.local/content.json`은 운영 D1과 공유되지 않습니다. 화면·정적 파일 변경은 자동 재빌드되지만 서버 인증·API 코드를 수정했다면 개발 서버를 다시 시작합니다.

## 2. 새 계정·새 환경의 최초 설정 참고

아래 절차는 현재 운영 환경에서 이미 완료했습니다. 다른 계정이나 별도 환경을 처음 구성할 때만 사용합니다. 현재 서비스를 업데이트할 때는 1절의 배포 명령을 사용합니다.

### 2.1 계정과 데이터베이스 준비

```sh
npm exec -- wrangler login
npm exec -- wrangler d1 create portfolio-content
```

출력된 데이터베이스 ID를 `wrangler.jsonc`의 D1 설정에 반영합니다. 바인딩 이름은 코드가 사용하는 `DB`를 유지하고 `database_name`은 `portfolio-content`로 맞춥니다. 새 환경에서 생성한 실제 ID로 바꾼 다음 진행합니다. 현재 저장소에는 기존 운영 DB 연결이 있으므로 다른 환경을 만들 때 해당 연결을 그대로 사용하지 않습니다. `d1 create`는 원격 데이터베이스를 생성하며 바인딩에 필요한 ID를 제공합니다. [Cloudflare D1 명령](https://developers.cloudflare.com/workers/wrangler/commands/d1/)

| 설정 | 역할 |
|---|---|
| `main` | `worker/index.mjs` — API와 정적 화면 진입점 |
| `assets.directory` | `./dist` — 공개할 정적 파일만 포함 |
| `assets.binding` | `ASSETS` — Worker에서 정적 파일 응답 |
| `assets.run_worker_first` | `/api/*` 요청이 정적 파일보다 API로 먼저 처리되도록 설정 |
| D1 binding `DB` | 운영 콘텐츠·관리자 세션 저장소 |
| Secret `ADMIN_PASSWORD_HASH` | 관리자 비밀번호의 PBKDF2 인증 설정 |
| `PUBLIC_ORIGIN` | 별도 공개 화면을 사용할 때 허용할 Origin |

Worker와 정적 파일의 경로 처리는 Static Assets 바인딩과 `run_worker_first` 설정을 사용합니다. 소스·DB 파일·비밀번호 파일을 자산 디렉터리에 넣지 않습니다. [Cloudflare Static Assets 설정](https://developers.cloudflare.com/workers/static-assets/binding/)

### 2.2 운영 스키마 적용

```sh
npm run db:migrate
```

승인된 로컬 CLI 자격증명으로 실행합니다. 스크립트의 `--remote`가 운영 D1을 선택합니다. 로컬 DB에 대한 마이그레이션 성공은 운영 DB에 적용했다는 뜻이 아닙니다. 설정한 계정·데이터베이스가 맞는지 확인하고 명령 결과에서 적용 상태를 확인합니다. [D1 마이그레이션 명령](https://developers.cloudflare.com/d1/wrangler-commands/)

초기 공개 프로젝트 데이터는 빌드가 생성한 `worker/seed.json`에서 가져옵니다. 최초 초기화 표시를 기록해 한 번만 넣으며, 이후 재배포나 전체 항목 삭제 후에 초기 프로젝트를 다시 덮어쓰지 않습니다. 자격증·회사 이력은 빈 목록으로 시작합니다.

### 2.3 관리자 비밀번호 해시 등록

로컬 서버 첫 실행이 생성한 랜덤 비밀번호를 초기 운영 비밀번호로 사용할 경우 다음처럼 파일 입력으로 해시를 만듭니다. 다른 운영 비밀번호를 사용할 경우에는 12~1024자로 정하고 비공개 파일 또는 안전한 표준입력으로 전달합니다. 비밀번호를 명령의 인자에 직접 적지 않습니다.

```sh
node scripts/hash-password.mjs < .local/admin-password.txt > .local/cloudflare-password-hash.txt
```

스크립트 출력은 PBKDF2의 salt·반복 횟수·검증값을 포함한 JSON 문자열입니다. 그 전체를 Secret으로 등록합니다.

```sh
npm exec -- wrangler secret put ADMIN_PASSWORD_HASH < .local/cloudflare-password-hash.txt
```

`ADMIN_PASSWORD_HASH`를 `wrangler.jsonc`의 공개 `vars`에 넣지 않습니다. `.local/` 전체는 Git에서 제외하고 정적 자산에도 포함하지 않습니다. 이 프로젝트의 Node 로컬 서버는 `.local/` 인증 파일을 사용하므로 `.dev.vars`를 설정할 필요가 없습니다.

`wrangler secret put`은 서버 설정만 메모하는 명령이 아니라 새 Worker 버전을 생성하고 즉시 배포할 수 있는 운영 변경입니다. 기존 서비스의 비밀번호를 교체할 때도 이 동작을 고려합니다. [Cloudflare Secrets 안내](https://developers.cloudflare.com/workers/configuration/secrets/)

### 2.4 빌드와 배포

```sh
npm ci
npm test
npm run deploy
```

출력된 Worker 주소에서 공개 화면과 `/admin/`을 확인합니다. 공개 화면과 관리자가 같은 Worker 주소를 쓰는 경우 `content/profile.json`의 `apiBaseUrl`은 `null`로 유지합니다.

현재 `profile.siteUrl`에는 위 운영 HTTPS 주소가 설정되어 있습니다. 새 환경을 대표 주소로 사용할 때 해당 값을 바꾸고 다시 빌드·배포합니다. 이 값은 canonical·Open Graph URL·sitemap 생성에 사용됩니다. 비밀번호, 세션, DB 연결 값은 프로필 JSON에 넣지 않습니다.

### 2.5 운영 확인

- Worker의 HTTPS 주소에서 로그인과 로그아웃이 동작하는지 확인합니다.
- 임시 초안을 등록해 새로고침 후에도 남는지 확인하고 공개·비공개 전환 결과를 별도 브라우저에서 확인합니다.
- 로그인하지 않은 상태에서 관리자 데이터 조회·변경이 거절되는지 확인합니다.
- 공개 API에 초안·세션·인증 설정이 포함되지 않는지 확인합니다.
- 모바일 화면과 프로젝트 상세 직접 진입, 외부 링크를 확인합니다.
- 임시 검증 항목을 삭제하고 원래 공개 목록을 확인합니다.

비밀번호 해시를 교체하면 기존 로그인 세션은 더 이상 유효하지 않으며 다시 로그인해야 합니다.

운영 데이터는 D1에 남습니다. 관리자 수정은 Git 커밋을 만들지 않으며, Git 이전 버전으로 코드를 되돌려도 콘텐츠가 자동 복구되지는 않습니다. 운영 변경 전 데이터 보관이 필요하면 Cloudflare D1의 내보내기·복구 기능을 별도로 사용합니다.

## 3. 선택: GitHub Pages 공개 화면

GitHub Pages는 정적 호스팅이므로 Node API·로그인 세션·D1 쓰기를 실행하지 않습니다. 관리자 기능은 배포된 Worker의 `/admin/`에서 사용합니다.

### 3.1 Pages 활성화와 수동 배포

1. 저장소의 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 설정합니다.
2. `.github/workflows/pages.yml`의 빌드·검증 작업이 성공했는지 확인합니다.
3. 공개할 준비가 되면 Actions에서 워크플로우를 수동 실행합니다.
4. 배포 작업이 성공한 뒤 결과에 표시된 Pages 주소를 확인합니다.

이 저장소는 푸시 시 CI를 실행하고 Pages 배포는 수동으로 시작하도록 구성합니다. Pages를 활성화하지 않은 저장소에서 CI 성공만으로 사이트가 공개되지는 않습니다. Pages 배포 작업은 `pages: write`, `id-token: write` 권한과 `github-pages` 환경을 사용합니다. [GitHub Pages 커스텀 워크플로우](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

일반 프로젝트 주소는 `https://사용자명.github.io/저장소명/`이며 상세 화면은 `#project/프로젝트-id`를 사용합니다. 정적 배포 경로는 `dist/`입니다. 기존 Cloudflare Pages의 정적 배포만으로 이 프로젝트의 관리자 API가 생기지는 않습니다.

### 3.2 Worker의 공개 데이터 연결

관리자 변경을 Pages 공개 화면에도 반영하려면 아래 두 값을 함께 설정합니다.

| 위치 | 예시 | 의미 |
|---|---|---|
| `content/profile.json`의 `apiBaseUrl` | `https://포트폴리오-worker.계정.workers.dev` | 공개 API의 Worker 원점. `/api`를 붙이지 않음 |
| Worker 설정의 `PUBLIC_ORIGIN` | `https://사용자명.github.io` | Pages 화면의 Origin. 저장소 경로를 붙이지 않음 |

두 값은 예시이므로 실제 주소로 바꿉니다. Pages 사용자 도메인을 쓰면 `PUBLIC_ORIGIN`도 그 정확한 HTTPS Origin으로 변경합니다. `profile.siteUrl`은 Pages의 저장소 경로를 포함한 전체 대표 주소로 설정합니다.

프로필 변경은 Pages 재빌드·배포, `PUBLIC_ORIGIN` 변경은 Worker 재배포가 필요합니다. 교차 출처 접근은 공개 조회에만 허용하며 관리자 로그인·쓰기 API에는 CORS를 열지 않습니다. 로그인은 Worker URL에서 수행합니다.

기존 공개 프로젝트의 빌드 스냅샷은 `projects.json`에 남습니다. 관리자에서 숨긴 내용을 정적 파일에서도 제거해야 한다면 초기 콘텐츠 파일까지 수정한 뒤 다시 배포합니다.

원격 API를 지정한 상태에서 API가 실패하면 오류와 재시도를 표시합니다. 이전 정적 프로젝트를 대신 보여주지 않으므로 관리자가 비공개·삭제한 항목이 API 장애 때 다시 노출되지 않습니다. `apiBaseUrl`이 비어 있고 같은 주소의 API가 없는 정적 호스팅에서만 404·405 응답을 기준으로 빌드된 데이터를 사용합니다. 정적 모드의 콘텐츠 변경은 JSON 수정 후 재빌드·배포가 필요합니다.

## 4. 자주 확인할 문제

| 증상 | 확인할 항목 |
|---|---|
| 로컬 관리자 비밀번호를 모름 | 첫 실행이 생성한 `.local/admin-password.txt`를 자신의 편집기에서 확인 |
| 운영 로그인 실패 | Secret 이름, JSON 해시 전체 등록 여부, 로컬·운영 비밀번호 차이 |
| API가 준비되지 않았다는 응답 | `DB` 바인딩, 실제 D1 ID, 로컬 CLI에서 `npm run db:migrate` 적용 여부, 관리자 Secret |
| Pages에서 원격 목록 조회 실패 | `apiBaseUrl`에 `/api`가 없는지, `PUBLIC_ORIGIN`에 저장소 경로가 없는지 |
| 운영에서 로컬 수정이 안 보임 | `.local/content.json`과 운영 D1은 별도 저장소임 |
| 소스 JSON을 바꿨는데 기존 D1 값이 유지됨 | 최초 초기화 이후 관리자는 DB를 편집하며 seed 재배포가 덮어쓰지 않음 |
| Pages 배포 작업이 실행되지 않음 | Pages 활성화 여부와 수동 워크플로우 실행 여부 |
| sitemap이 없음 | `siteUrl` 입력 후 재빌드했는지 확인 |

공식 문서 및 운영 상태 확인일: 2026-12-06. 자동 배포 검증 근거는 [검증 기록](VALIDATION.md)에 기록했습니다. 이후 변경도 해당 커밋의 빌드·배포 로그와 운영 반영을 확인합니다.

# 구독형 전자책 이용 대상 확인

국립순천대학교 AI인재양성부트캠프사업단의 구독형 전자책을 이용할 수 있는지 교직원이 사번으로 확인하는 웹 서비스입니다.

**서비스 바로가기: https://kyobo-746ff.web.app**

[![PC 화면](docs/pc.webp)](https://kyobo-746ff.web.app)

## 주요 기능

- 사번(숫자 6~7자리)으로 이용 대상 여부 확인
- 대상자로 확인되면 전자책 로그인 정보 안내
- PC와 모바일 전자책 바로가기, 앱 설치용 QR코드
- PC 4단계, 모바일 8단계 이용방법 안내

| 모바일 첫 화면 | 명단에 없을 때 | 모바일 이용방법 |
| :---: | :---: | :---: |
| <img src="docs/mobile.webp" width="240" alt="모바일 첫 화면"> | <img src="docs/mobile-result.webp" width="240" alt="명단에 없는 번호를 조회한 화면"> | <img src="docs/guide.webp" width="380" alt="모바일 이용방법 8단계"> |

## 관련 링크

| 이름 | 주소 |
| --- | --- |
| 이용 대상 확인 서비스 | https://kyobo-746ff.web.app |
| AI인재양성부트캠프사업단 홈페이지 | https://www.scnu.ac.kr/scnuai/main.do |
| 전자책 사이트 (PC) | https://scnuai.dkyobobook.co.kr/main.ink |
| 교보문고 디지털도서관 앱 (모바일) | https://m.site.naver.com/0Qe8T |

앱 링크는 휴대폰에서 열어야 합니다. 안드로이드는 Play 스토어, 아이폰은 App Store로 연결되고 PC에서는 빈 화면이 나옵니다.

## 구조

브라우저 → Firebase Hosting(`/api/check`) → Cloud Functions → Firestore 순서로 조회합니다.

| 위치 | 내용 |
| --- | --- |
| `public/` | 웹 화면 (Firebase Hosting) |
| `functions/` | 사번 조회 함수 `checkEligibility` (서울 리전) |
| `firestore.rules` | 브라우저의 직접 접근을 모두 차단 |
| `firestore.indexes.json` | 조회 제한 기록의 자동 삭제(TTL) 설정 |
| `scripts/import-staff.mjs` | 엑셀 명단을 Firestore에 반영 |
| `test/` | 에뮬레이터 테스트 |
| `docs/` | README용 화면 이미지 |

## 사번 보호 방식

- Firestore에는 사번 원문이 없습니다. 비밀키를 섞은 HMAC-SHA256 값만 문서 ID로 저장합니다.
- 비밀키(`STAFF_PEPPER`)와 전자책 초기 비밀번호(`INITIAL_PASSWORD`)는 Secret Manager에만 둡니다.
- 조회 함수는 대상 여부만 답하고, 초기 비밀번호는 대상자에게만 보냅니다. 사번은 로그에 남기지 않습니다.
- 명단에 없는 번호를 한 곳에서 10분에 30번 조회하면 잠시 막습니다. 전체 한도 등 세부 값은 `functions/lib/check.js`의 `LIMITS`에 있습니다.

**이 저장소는 공개되어 있습니다.** 명단 파일, 비밀번호, 비밀키를 커밋하지 마세요.
`STAFF_PEPPER`를 바꾸거나 잃어버리면 명단을 다시 반영해야 합니다.

## 로컬 실행

Node.js 22 이상, Java 21 이상, Firebase CLI가 필요합니다.

```bash
npm --prefix functions install
npm --prefix scripts install
```

`functions/.secret.local` 파일을 만듭니다. 테스트가 이 값을 기준으로 확인합니다.

```
STAFF_PEPPER=local-test-pepper-0123456789abcdef0123456789
INITIAL_PASSWORD=local-test-password
```

```bash
npm test      # 에뮬레이터를 띄워 테스트
npm run dev   # http://127.0.0.1:5000
```

## 배포

Blaze 요금제인 Firebase 프로젝트가 필요합니다.

처음 배포할 때:

```bash
firebase functions:secrets:set STAFF_PEPPER --project <프로젝트ID>       # 32자 이상 무작위 값
firebase functions:secrets:set INITIAL_PASSWORD --project <프로젝트ID>
firebase deploy --project <프로젝트ID>
```

이후에는 바뀐 부분만 배포하면 됩니다. GitHub에 푸시해도 자동으로 배포되지는 않습니다.

```bash
firebase deploy --only hosting --project <프로젝트ID>     # 화면을 고쳤을 때
firebase deploy --only functions --project <프로젝트ID>   # 함수나 비밀 값을 바꿨을 때
```

## 명단 갱신

첫 행에 `사번`이 들어간 열이 있는 엑셀 파일을 씁니다. 엑셀에서 빠진 사번은 Firestore에서도 삭제됩니다.

```bash
gcloud auth application-default login
node scripts/import-staff.mjs "<명단.xlsx>" --project <프로젝트ID>           # 바뀔 건수 미리보기
node scripts/import-staff.mjs "<명단.xlsx>" --project <프로젝트ID> --apply   # 반영
```

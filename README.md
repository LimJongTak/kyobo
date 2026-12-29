# kyobo

국립순천대학교 AI인재양성부트캠프사업단 구독형 전자책 이용 대상 확인 서비스입니다.
교직원이 사번으로 이용 대상인지 확인하고, PC와 모바일 이용방법을 볼 수 있습니다.

서비스 주소: https://kyobo-746ff.web.app

## 구조

| 위치 | 내용 |
| --- | --- |
| `public/` | 웹 화면 (Firebase Hosting) |
| `functions/` | 사번 조회 함수 `checkEligibility` (서울 리전) |
| `firestore.rules` | 브라우저의 직접 접근을 모두 차단 |
| `scripts/import-staff.mjs` | 엑셀 명단을 Firestore에 반영 |

## 사번 보호 방식

- Firestore에는 사번 원문이 없습니다. 비밀키를 섞은 HMAC-SHA256 값만 문서 ID로 저장합니다.
- 비밀키(`STAFF_PEPPER`)와 전자책 초기 비밀번호(`INITIAL_PASSWORD`)는 Secret Manager에만 둡니다.
- 조회 함수는 대상 여부만 답하고, 초기 비밀번호는 대상자에게만 보냅니다. 사번은 로그에 남기지 않습니다.
- 명단에 없는 번호를 반복해서 조회하면 일정 시간 막습니다. 한도는 `functions/lib/check.js`의 `LIMITS`에 있습니다.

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

```bash
firebase functions:secrets:set STAFF_PEPPER --project <프로젝트ID>       # 32자 이상 무작위 값
firebase functions:secrets:set INITIAL_PASSWORD --project <프로젝트ID>
firebase deploy --project <프로젝트ID>
```

비밀 값을 바꾼 뒤에는 `firebase deploy --only functions --project <프로젝트ID>`로 함수를 다시 배포해야 적용됩니다.

## 명단 갱신

첫 행에 `사번`이 들어간 열이 있는 엑셀 파일을 씁니다. 엑셀에서 빠진 사번은 Firestore에서도 삭제됩니다.

```bash
gcloud auth application-default login
node scripts/import-staff.mjs "<명단.xlsx>" --project <프로젝트ID>           # 바뀔 건수 미리보기
node scripts/import-staff.mjs "<명단.xlsx>" --project <프로젝트ID> --apply   # 반영
```

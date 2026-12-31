# 스케줄 — 일정·준비물 체크 앱 (안드로이드)

달력에서 날짜를 눌러 오전/오후/야간 일정을 체크하고, 시간대마다 장비·옷·표가 있는지 표시해요.
일정은 휴대폰 안에만 저장돼요. 인터넷은 새 버전 확인·받기에만 써요 (`Updater.java`).

## 설치
휴대폰에서 이 저장소의 **Releases** → 맨 위 `schedule.apk` 를 받아 설치하세요.

## 구조
- `app/src/main/assets/www/` 화면 (`plan.js` 일정 계산, `app.js` 화면, `style.css` 모양)
- `app/src/main/java/kr/aialaia/schedule/` 저장, 알림, 백업 파일, 업데이트
- `tests/plan.test.js` 테스트 (`node tests/plan.test.js`)
- main 에 올리면 GitHub Actions 가 APK 를 만들어 Releases 에 올려요.

## 주의
- 서명 비밀번호는 저장소 Secrets 의 `KEYSTORE_PASSWORD` 에만 두고, 파일에 쓰지 마세요. 처음 넣은 뒤에는 바꾸지 마세요.
- `signing/schedule.jks` 는 첫 빌드 때 자동으로 생겨요. 바꾸거나 지우면 기존 앱을 업데이트할 수 없어요.

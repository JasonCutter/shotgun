# Shotgun Open-source Role Matrix

[2026-11-10 일반 Ask의 검토 결과 적용·철회](../../implementation/surfer-2026-10-27/execution/r2-08-reviewed-ask-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-reviewed-ask-verification.json) · [결정](../../implementation/surfer-2026-10-27/execution/r2-08-reviewed-ask-decisions.md)

DISTINCT의 반대 원문 인용을 명시하는 검토 프롬프트 v3를 추가했다. 보관 실패 응답과 필수 반대 인용을 갖춘 응답을 계약 검사로 대조했다. 일반 Ask v9는 동일 작성자와 규칙·용어·원문 후보의 검토 기록을 고정한다. 검토가 연결된 후보는 두 명시 선언이 일치하고 현재 검토가 지지할 때 적용한다. 새 검토나 원문 반례로 적용 조건이 달라지면 발행을 차단하거나 다음 질문을 미확정으로 처리한다. 앱 HTTP와 격리 DB에서 확인했다. 이번 기능 검사 350개 중 신규 2개 · 누적 1936개다. migration164는 격리 DB에서 적용과 롤백을 확인했다. 이번 검증은 전송 대역을 사용했으며 운영 적용과 실제 모델 재평가는 대기다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-10 U2 의미 검토 v2 실제 모델 평가](../../implementation/surfer-2026-10-27/execution/r2-08-live-v3-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-live-v3-verification.json)

의미 검토 v2로 고정 v3 작성 사례 12개를 실제 DeepSeek Flash에서 평가했다. 기준 일치도는 관계 11/12·자료형 10/12·단위 10/12·역할 10/12·원문 인용 11/12·범위 4/4·반례 3/4다. 관측값 일치와 공동 출현은 관계 미확정으로 처리했다. DISTINCT 한 건이 필수 counter 누락으로 거절되어 전체 분모에 포함됐다. 메타데이터 GET 1건과 생성 POST 12건의 HTTP 200을 직접 기록했고 응답 및 계정 정산 12건을 대조했다. 만료 계정 갱신을 보완해 관리자 명령으로 3시간 권한을 갱신했고 평가 등록을 종료 후 철회했다. 격리 갱신 검사 20개 중 신규 1개이며 누적 기능 이력은 1934개다. 운영 적용 범위는 계정 갱신과 시험 등록이다. 일반 Ask에서 검토 결과를 채택하거나 철회하는 경로와 법칙 학습은 인수 대기다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-05 U2 의미 검토 v2·관측/정의와 범위/반례 구분](../../implementation/surfer-2026-10-27/execution/r2-08-meaning-v2-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-meaning-v2-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-meaning-v2-decisions.md)

실제12사례에서 드러난 관측/정의·범위/반례 혼동을 명시 v2 검토 profile에서 보완했다. 관계 근거 유형·타입/단위 Source 인용·counter 종류와 동일 facet 위치를 검증하고,관측/예시/공동 출현/이름 추정의 긍정 판정을 차단하며 원 모델 관계·한정 사유·실제 모순은 보존한다. v1 생성/결과 JSON·digest를 보존 구현과 바이트 대조하고 새 profile/work 고정·checkpoint/정산·재시작 발송0을 검증했다. 실제 앱 HTTP Ask 완료→native Vault/account 조립→자동 v2 검토는 전송 대역/격리 DB이며 실제 모델 의미 개선율이 아니다. 초기 타입 narrowing 오류와 routing101/102의 throw/SOURCE_UNAVAILABLE 기대값 오류를 보존·수정했다. 최초 앱50/51은160 DB guard의 v1 전용 완료 누락으로163을 추가해 수정했다. 최종 기능387개(Contract206·routing PG104·앱 PG51·Source-v2 PG26),신규32·누적1933/미재실행1546이다. 기존792 runtime 중4개 보완/788개 보존+SQL1=793·dependency0·migration163 격리 적용/rollback만이다. 기존실제12사례/130요청·128 owner·129 HTTP-validated·UNKNOWN2/일일 null을 보존하며 이번 모델/metadata/운영 DB 접근0이다. 새12사례 평가 v3는 입력/oracle hash 고정·FROZEN_NOT_RUN/점수null이며 작성 개발 corpus와 독립 의미 인증을 구분한다. plan0.3/단일 Surfer·M1 PASS3/부분25/미평가1·잠정100~180시간 유지. 자동 의미 채택·일반 법칙 학습·전체 U2/M0~M3는 미완료다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-04 운영 root 갱신·실제 의미 검토12사례](../../implementation/surfer-2026-10-27/execution/r2-08-live-quality-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-live-quality-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-live-quality-decisions.md)

운영 authority의 백업/복원과 DDL rollback을 확인한 뒤 선행155·156 및162 migration을 적용하고,준비된 명령으로 root 수명을 갱신했다. 기존118 grant/12개 핵심 테이블의 승인 변경 외 원문 digest·UNKNOWN2/예약·일일 null을 보존했다. 기존 Vault/native DeepSeek 검토 profile을 별도 등록해 동결 작성12사례를 실제 각1회 호출·owner/계정12건 정산한 후 시험 등록을 철회했다. root는 갱신/활성 유지이며 전체 운영 앱 전환은 아니다. metadata GET1·모델 POST12,관계11/12·타입5/12·단위5/12·역할9/12·원문 인용12/12·범위4/4·고정 반례 누락0/3이다. 작성 oracle 일치도이며 독립 의미 정답률/법칙 학습 인증이 아니다. 관측값 일치를 용어 동등성으로 판단한 오류와 범위/반례 혼동·oracle의 미명시 타입/단위 가정을 확인했다. fetch 관측기 연결 순서 오류의 posts0 원로그를 보존하고 재호출 없이12개 응답ID/원장/usage로 실제12회를 대조했다. 누적130 요청/128 owner/129 native HTTP-validated/UNKNOWN2이며 이번 raw HTTP status 별도 관측0이다. runtime792·누적 기능1901 보존/이번 재실행0·신규 기능검사0,실제 품질12사례는 별도 평가다. M1 PASS3/부분25/미평가1·plan0.3/단일 Surfer·잠정100~180 AI 보조시간은 유지하며 자동 의미 채택·일반 법칙 학습·전체 U2/M0~M3는 미완료다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-04 내부 root 수명 갱신·미확정 호출 이월](../../implementation/surfer-2026-10-27/execution/r2-08-root-renewal-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-root-renewal-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-root-renewal-decisions.md)

샷건 내부 used-root 수명 갱신과 미확정 예약의 명시 이월 관리 경로를 구현했다. 실제 authority/과거 workload를 READ ONLY로 대조해 S07 응답 유실과 E08 보존 HTTP200/입력3876·출력187토큰을 확인했고,E08 generation/HTTP body digest가 실제 grant/transport와 일치했다. owner usage/checkpoint는 모두 null/OUTCOME_UNKNOWN이므로 정산·성공·0사용량으로 변경하지 않았다. ROOT_RENEWAL CLI는 현재 snapshot CAS·연결 drain·root/모든 등록 비활성·legacy 부재·overage 거절을 요구하고 일일 null/계정/기존 profile·grant/counter·같은 operation 재발송 차단을 보존한다. 정확 pending snapshot/근거 digest의 KEEP_UNKNOWN_RESERVED만 새 policy에 묶어 이월하며 새 등록은 별도 명령이다. 새 미확정/변조/overage·과거 명령의 재활성화를 차단하고 rollback/COMMIT ack 유실·실제 CLI를 격리 검증했다. 초기 분석의 서로 다른 두 inputDigest 동일 가정 오류를 보존/수정했다. 최종 기능212개(Contract58·신규 root PG19·등록 PG15·관리/브라우저 PG14·bootstrap PG14·계정 PG16·앱 PG50·Source-v2 PG26),신규31개·누적1901개/미재실행1689개·기존 Ask/provider45회 별도 회귀다. 기존789 runtime 중5개 보완/784개 보존+contract/adapter/migration3개=792·dependency0·migration162 격리만이다. 실제 운영 검토 요청까지 준비했으나 migrationReady=false/blocked이며 운영 root/등록/grant 쓰기·갱신·정산·새 모델 POST/GET0이다. DeepSeek 계정 만료/미납이 아닌 내부 실행권한 상태다. 118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·plan0.3/단일 Surfer 유지. 운영 migration/고정 갱신 적용·새 검토 profile 등록·실제 품질12사례/의미 채택·일반 법칙 학습·전체 U2/M0~M3는 미완료다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-04 U2 일반 질문 완료 자동 등록·native 의미 검토 연결](../../implementation/surfer-2026-10-27/execution/r2-08-meaning-auto-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-meaning-auto-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-meaning-auto-decisions.md)

U2 일반 질문 성공 완료 transaction에 자동 검토 intent를 기록하고,고정 discovery 원문 중 RULE proof Source를 제외한 전체를 재대조해 최초2개 후보를 기존 영속 queue에 등록했다. 자료 부족/8문서·2048 codepoints·8192자 초과/Source 변경은 사유를 남기며 반대 자료를 label로 필터링하거나 원문을 자르지 않는다. 과거 backfill·새 검색 권위·자동 의미 채택0이다. 별도 native 의미 검토 옵션이 기존 Vault/DeepSeek/계정 조립을 재사용하며,실제 앱 HTTP 완료→자동 등록→native gateway→대역 응답·재시작 추가 발송0을 격리 검증했다. 최초 중복 runtime schema 준비/인용0도 허용되는 잘못된 rollback fixture/불완전 Source pin 계약 fixture와 초기 타입 오류·품질 oracle 열거값 보완을 보존했다. 최종 기능465개(Contract279·routing PG101·앱 PG50·Source-v2 PG26·기존 RULE UI PG9),신규16개·누적1870개/미재실행1405개·기존 Ask/provider45회 별도 회귀다. 기존787 runtime 중앱2개 보완/785개 보존+adapter/migration2개=789·dependency0·migration161 격리만이다. 기존 정지 shotgun-db-1을 기동하고 운영 설정/계정은 READ ONLY로 확인했다. 실제 Vault metadata GET1회로 DeepSeek-V4.1-Flash/문맥1048576을 확인했으며 생성 POST0이다. root 만료·비활성/미정산 AUTHORIZED2건 때문에 유료 품질12사례는 NOT_RUN_ACCOUNT_BLOCKED·점수null이다. 이력/정책 초기화·shadow root·raw SQL 우회0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·plan0.3/단일 Surfer 유지. 사용 이력 root 수명 갱신 관리 경로·실제 모델 의미/범위 품질·채택/반례·일반 법칙 학습·전체 U2/M0~M3는 미완료다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-04 U2 의미 교차검토 영속 대기열·앱 실행과 복구](../../implementation/surfer-2026-10-27/execution/r2-08-meaning-queue-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-meaning-queue-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-meaning-queue-decisions.md)

U2 의미 교차검토 준비서의 영속 queue/DB clock lease·token CAS·고정 operation/checkpoint 복구와 앱 opt-in scheduler/종료 drain을 연결했다. project/principal/run/profile·원 후보/선택 순서 key의 중복 등록은 최초 준비서를 보존하며 완료/차단을 재활성화하지 않는다. 부모 Ask erasure는 준비서/결과를 cascade 삭제하고 원문 없는 전이 metadata만 남긴다. 실제 runtime 역할의 queue/Source와 서버 소유 예산 원장 연결을 구분했고 기존 예산 schema 접근 거절을 유지했다. 기본/recovery 비활성·실제 HTTP Ask 후보→서버 등록→앱 자동 검토·종료/재시작·UNKNOWN/재발송0을 검증했다. 최초 PG97/98의 원장 연결 역할 fixture·앱 fixture 타입/lint·Source-v2의 낡은 최신 migration 기대값(26개 미실행)을 보존/수정했다. 최종 기능449개(Contract267·routing PG98·앱 PG49·Source-v2 PG26·기존 RULE UI PG9),신규35개·누적1854개/미재실행1405개·기존 Ask/provider45회 별도 회귀다. 기존782 runtime 중앱2개 보완/780개 보존+contract/queue/worker/assembly/migration5개=787·dependency0·migration160 격리만이다. 실제 모델/운영 계정·DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·plan0.3/단일 Surfer 유지. 검토 gateway는 대역이며 일반 Ask 완료 후 자동 후보/자료 선택·등록/public UI·새 검토 native 계정 조립/실제 의미 품질/범위 채택·일반 법칙 학습·전체 U2/M0~M3는 미완료다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-04 U2 일반 본문의 별도 의미 교차검토 실행](../../implementation/surfer-2026-10-27/execution/r2-08-meaning-verifier-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-meaning-verifier-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-meaning-verifier-decisions.md)

U2 저장된 SUCCEEDED Ask 후보/작성자/프로젝트·현재 원문/별도 Source의 다른 내용 구절을 고정하는 서버 준비/별도 의미 교차검토 Port를 구현했다. 이전 답변·제안 관계/범위·내부 ID를 숨기고 모든 선택 구절을 보내며 관계/타입/단위/문서 역할·주체/시점/조건/예외·지지/반대 quote의 Unicode 위치를 검증한다. 별도 모델/두 Source의 동의도 MODEL_REVIEW_NOT_TRUTH_VALIDATED·선택 구절만·규칙 현재성 미평가/적용0이다. 기존 Source/실행/계정 ledger·private floor·usage checkpoint/정산/UNKNOWN/재발송0을 재사용했고 새 DB 연결/고정 준비서 재생·부모 erasure/Source/작성자 변경 차단·일반 Ask UNKNOWN 보존을 검증했다. 최초 Docker 미가동은 PG 미실행으로 보존하고 개발 엔진 기동 뒤 검증했다. 최종 기능392개(Contract224·routing PG87·앱 PG46·Source-v2 PG26·기존 RULE UI PG9),신규54개·누적1819개/미재실행1427개·기존 Ask/provider45회 별도 회귀다. 기존779 runtime 모두 보존+새 contract/codec/서버 Port3개=782·dependency/migration0이다. 실제 모델/운영 계정·DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·plan0.3/단일 Surfer 유지. 서버의 명시 별도 검토 실행이며 자동 준비서 보관/queue·앱 scheduler/Ask 자동 호출·독립 의미 품질/범위 채택·전역 지식/새 법칙 학습·전체 U2/M0~M3는 미완료다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-04 U2 저장 의미 후보의 범위 검토·적용 차단](../../implementation/surfer-2026-10-27/execution/r2-08-ask-scope-review-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-ask-scope-review-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-ask-scope-review-decisions.md)

U2 저장 의미 후보의 범위 frame을 다음 질문의 검토에 연결하고 v2 검토/v8 문맥에 고정했다. 기존 Source 전체 typed 정의문과 별도 Source의 다른 내용 선언을 모델 밖에서 대조해야만 한정 적용한다. EQUIVALENT/DEFINITION/null만으로 채택하지 않으며 관계 불일치/미확정 역할·주체/시점/조건/예외·파손/거절 범위는 UNSUPPORTED/UNKNOWN으로 보존한다. null/누락은 보편 범위가 아니고 독립 정의문 검사만 한정 긍정의 근거다. 원 후보/답변·v1~v7/SAME_CONTEXT·Source/권위/usage/UNKNOWN/재발송0·완료 transaction을 유지했다. 초기 UTF-8 편집/중복 인자 타입 오류·Contract163/164의 누락 이유 fixture·PG69/76의 필수 범위 필드 누락 fixture·앱 관측 객체의 타입 선언 오류를 보존/수정했다. 파손 범위가 독립 반대 선언을 가리지 않게 CONTRADICTED 우선순위를 보완했다. 최종 기능322개(Contract165·routing PG76·앱 PG46·Source-v2 PG26·기존 RULE UI PG9),신규30개·누적1765개/미재실행1443개·기존 Ask/provider45회 별도 회귀다. 기존779 runtime 중5개 보완/774개 보존·신규 runtime/dependency/migration0이다. 실제 모델/운영 계정·DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·plan0.3/단일 Surfer 유지. 범위 불확실성의 적용 차단/한정 선언 검토이며 일반 본문 독립 의미 검증·자동 법칙 학습·전체 U2/M0~M3는 미완료다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-04 U2 일반 문장의 의미 범위 후보·원문 anchor 기록](../../implementation/surfer-2026-10-27/execution/r2-08-ask-scope-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-ask-scope-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-ask-scope-decisions.md)

U2 기존 한 번의 Ask 호출에 일반 문장의 관계/문서 역할·주체/시점/조건/예외 제안을 추가하고,후보 Source 구절 안의 유일 quote/Unicode 위치를 v7 discovery/v2 receipt에 원자 기록했다. null은 범위 없음이 아닌 미명시·미검증이며 해석/범위 미검증을 고정한다. 잘못된/반복/다른 후보/외부 quote·변조를 거절하고 Source 변경은 완료를 막는다. NUL/불완전 surrogate 등 저장 불가 메타데이터는 response digest를 보존하고 거절해 정상 답변 저장을 유지한다. 기존 후보 shape·정의문 대조/적용·v1~v6/SAME_CONTEXT·Source/권위/identity/usage/UNKNOWN/재발송0·동일 답변 transaction을 보존했다. 최초 타입 인자 오류·PG66/70의 새 버전 기대값4건·NUL 검사 lint 오류를 보존/수정했다. 최종 기능292개(Contract143·routing PG70·앱 PG44·Source-v2 PG26·기존 RULE UI PG9),신규35개·누적1735개/미재실행1443개·기존 Ask/provider45회 별도 회귀다. 기존777 runtime 중5개 보완/772개 보존+contract/adapter2개=779·dependency/migration0이다. 실제 모델/운영 계정·DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·plan0.3/단일 Surfer를 유지한다. 일반 문장의 범위 후보/근거 기록이며 독립 의미 검증이나 일반 frame의 자동 규칙 적용·전역 지식/법칙 학습·전체 U2/M0~M3는 미완료다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-04 U2 저장 후보의 한정 정의문 대조·다음 질문 적용](../../implementation/surfer-2026-10-27/execution/r2-08-ask-adoption-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-ask-adoption-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-ask-adoption-decisions.md)

U2 저장된 SUCCEEDED Ask의 정확 RULE 후보를 현재 질문의 인가된 root Source 명시 정의문과 모델 밖에서 대조하고 v6 문맥으로 적용했다. 원 Source의 분야/필드/타입/단위 긍정 선언과 별도 Source/다른 내용의 일치 선언이 필요하며 단일/복사본·상충/부정/미지원 선언은 적용하지 않는다. 기존 literal/관측값·Source/규칙 현재성/권위·egress/인용·완료 guard를 재사용하고 후보 row 잠금/erasure·원문 변경 완료 차단·v1~v5/SAME_CONTEXT·legacy/ROWS를 보존했다. 첫 질문 UNKNOWN→저장 후보/대조 후 다음 질문 TRUE→반대 선언 UNKNOWN·실제 앱 HTTP/E 인용/재시작을 격리 검증했다. SOURCE_CORROBORATED_DECLARATION_ONLY는 명시 선언의 상호 대조이며 독립 저자/객관적 의미 정확도·일반 자유 문장 학습 인증이 아니다. 최초 Contract19/20 fixture·Docker 시작 시간 초과/두 PG 준비 단계 미실행·lint/복사본 줄바꿈 parser 오류와 동시 실행 timeout/중단을 보존하고 수정·진단 로그/직렬 검증을 보완했다. 최종 기능257개(Contract116·routing PG65·앱 PG41·Source-v2 PG26·기존 RULE UI PG9),신규32개·누적1700개/미재실행1443개·기존 Ask/provider45회 별도 회귀다. 기존775 runtime 중4개 보완/771개 보존+contract/adapter2개=777·dependency/migration0·실제 모델/운영 계정·DB 접근0이다. 118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·plan0.3/단일 Surfer를 유지한다. 전역 영구 사전/채택·철회 원장·독립 의미/일반 문서 법칙 학습·전체 U2/M0~M3는 미완료다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-04 U2 일반 본문의 의미 후보 제안·원자 기록](../../implementation/surfer-2026-10-27/execution/r2-08-ask-discovery-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-ask-discovery-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-ask-discovery-decisions.md)

U2 일반 Ask의 기존 단일 provider 호출에 일반 본문의 의미 후보 제안을 추가하고,현재 인가 Evidence identity/revision/quote digest를 Source MVCC의 v5 문맥에 고정했다. ACTIVE RULE의 누락 전제에만 R/E alias·허용 field를 제시하며 모델 제안의 원문/질문 유일 quote·Unicode 위치·field/producer/문맥을 재검사한다. 공동 출현은 의미 동등성 검증이 아니므로 후보는 ANCHORED_UNVERIFIED·의미/주체/시간 미검증이며 RULE UNKNOWN·지식/Fact/Action은 변경하지 않는다. 무효 후보는 거절 영수증과 정상 답변을 보존하고 파손 답변/Source 변경은 둘 다 저장하지 않는다. 답변/후보 동일 transaction·attempt/run/project/context 복합 FK·INSERT/후속 오류 rollback·COMMIT ack 유실/정확 재완료·runtime INSERT/SELECT/UPDATE·DELETE 거절·부모 erasure·158→159 DDL rollback·legacy/ROWS·실제 앱 HTTP/재시작을 격리 검증했다. 최종 기능225개(Contract96·routing PG56·앱 PG38·Source-v2 PG26·기존 RULE UI PG9),신규42개·누적1668개/미재실행1443개·기존 Ask/provider45회 별도 회귀다. 기존772 runtime 중5개 보완/767개 보존+contract/adapter/migration3개=775·dependency0·migration159 격리만이다. 실제 모델/운영 계정·DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·plan0.3/단일 Surfer 목표를 유지한다. 후보 제안/근거 기록 기반이며 독립 의미 검증·후보 채택/반례·일반 문서 법칙 학습·전체 U2/M0~M3는 미완료다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 U2 Source 용어 정의의 별칭 매핑·범위 보존](../../implementation/surfer-2026-10-27/execution/r2-08-ask-meaning-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-ask-meaning-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-ask-meaning-decisions.md)

U2 일반 Ask에서 현재 인가된 root Source의 명시 용어 정의를 RULE field 별칭에 연결하고,정의 Source/버전/선언 digest와 질문 label/위치/literal을 v4 문맥에 고정했다. domain/type/unit과 단일 의미를 대조하며 동명이의/중복/상충 선언·지원 밖 subject/time은 UNKNOWN이다. 기존 Source material/currentness·규칙 proof/review·egress/인용·완료 root lock/closure를 재사용하고 v1~v3/SAME_CONTEXT는 새 뜻을 소급 적용하지 않는다. legacy/ROWS·정의 Source 변경의 검증/완료 차단·실제 앱 한국어 별칭 HTTP 질문→서버 결과→대역 provider→관측/정의 E 인용/답변 조회·재시작/추가 발송0을 확인했다. 초기 routing37/45·앱30/34의 fixture session 참조/타입 오류를 보존·수정했다. 최종 기능157개(Contract69·routing PG45·앱 PG34·기존 RULE UI PG9),신규34개·누적1626개/미재실행1469개·기존 Ask/provider45회 별도 회귀다. 기존771 runtime 중3개 보완/768개 보존+adapter1개=772·dependency/migration0이다. strict Source 정의의 선언적 의미 연결이며 일반 본문에서 의미/별칭을 스스로 발견한 성과·독립 의미/법칙 학습·전체 U2/M0~M3는 미완료다. plan0.3·단일 Surfer/기존 기능+법칙 학습·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1을 유지한다. 실제 모델/운영 계정·DB 접근0이다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 U2 문장형 조건의 질문 근거·불확실성 고정](../../implementation/surfer-2026-10-27/execution/r2-08-ask-grounding-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-ask-grounding-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-ask-grounding-decisions.md)

U2 일반 Ask에서 정확한 RULE field 이름의 한정 문장형 조건과 기존 명시줄을 읽고,caller 질문의 clause/literal Unicode 위치·정확 quote·질문 digest를 v3 문맥에 고정했다. 공유 literal/관측값·타입/단위와 기존 Source/review/세대 검사를 재사용하며 provider 진입에서 질문 span과 typed value를 다시 대조한다. 부정/인용/code/과거/비교/선택·별칭/충돌/지원 밖 값은 한정 profile에서 UNKNOWN이다. v1/v2 바이트·이전 명시줄 reader/SAME_CONTEXT를 보존해 과거 v2 문장 UNKNOWN을 소급 TRUE로 바꾸지 않는다. legacy/ROWS·재조회/완료 guard·실제 앱 HTTP 문장/지원 밖 조건/원문 E 인용·재시작/추가 호출0을 검증했다. 초기 타입/모듈 경계 오류를 보존하고 reader를 조회 adapter로 옮겨 경계 규칙을 유지했다. 최종 기능123개(Contract47·routing PG37·앱 PG30·기존 RULE UI PG9),신규33개·누적1592개/미재실행1469개·기존 Ask/provider45회 별도 회귀다. 기존770 runtime 중3개 보완/767개 보존+adapter1개=771·dependency/migration0이다. 한정 선언 field 문장 구문/전제 출처 기반이며 일반 자유 문장 의미·독립 법칙 학습·전체 U2/M0~M3는 미완료다. plan0.3·단일 Surfer/기존 기능+법칙 학습·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1을 유지한다. 실제 모델/운영 계정·DB 접근0이다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 U2 일반 Ask의 scoped RULE 조건·상태·세대 소비](../../implementation/surfer-2026-10-27/execution/r2-08-ask-rule-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-ask-rule-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-ask-rule-decisions.md)

U2 일반 Ask에 기존 scoped RULE 소비기를 연결했다. 동일 Source MVCC에서 검증/반례 review·세대와 기존 Evidence 전체 근거를 대조하고,질문의 독립된 name=값 줄을 caller scenario로 계산해 TRUE/FALSE/UNKNOWN·상태·qualification digest를 v2 문맥에 고정한다. 조건 누락/단위/미관측 값·격리/철회는 UNKNOWN이며 후보식/잠금·미래 원문은 provider에 보내지 않는다. v1 재생/SAME_CONTEXT 소급 RULE 추가0·legacy/ROWS·재시작·규칙 변경 후 문맥 거절을 확인했다. 실제 앱 HTTP 일반 질문→서버 규칙 판정→대역 provider→답변 조회와 발송 중 review의 실패/인용0을 검증했다. 긴 인용의 기존 화면 계약 오류를 수정해1만자 초과 선택적 excerpt만 생략하고 DB 원문/인용/근거 연결은 보존한다. 초기 routing24/31·앱23/26과 후속 전송 설정/긴 인용 오류를 보존했다. 최종 기능90개(Contract24·routing PG31·앱 PG26·기존 RULE UI PG9),신규23개·누적1559개/미재실행1469개·기존 Ask/provider45회 별도 회귀다. 기존769 runtime 중4개 보완/765개 보존+premise reader1개=770·dependency/migration0이다. 명시 조건/관측값 범위의 규칙 소비이며 자유 문장 의미/독립 학습·전체 U2/M0~M3는 미완료다. plan0.3·단일 Surfer/기존 기능+법칙 학습·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1을 유지한다. 실제 모델/운영 계정·DB 접근0이다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 U2 동일 일반 Ask의 해석 기억 문맥·provider 연결](../../implementation/surfer-2026-10-27/execution/r2-08-ask-context-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-ask-context-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-ask-context-decisions.md)

기존 일반 Ask의 동일 AnswerRun에,이미 인가된 Evidence에 전부 연결되는 해석 기억을 immutable attempt 문맥으로 고정하고 실제 provider 입력/원문 인용/최종 답변 저장에 연결했다. Source·기억 동일 MVCC/현재 Ask 작성자 권위를 재사용하며 base digest·VP 완료 검사를 유지하고 결합 digest를 별도 기록한다. SAME_CONTEXT 재사용/과거 pin 없음의 소급 삽입0·COMMIT ack 복구·실패 rollback·runtime UPDATE/DELETE 거절·157→158 DDL rollback을 확인했다. 완료 transaction에서 기억 root를 잠근 뒤 공통 closure 현재성을 다시 검사한다. 실제 앱 HTTP 질문→대역 provider→기억/원문 인용 답변·재시작 보존,발송 중 Source 변경의 실패/인용0,잘못된 JSON의 실패/추가 발송0을 검증했다. 최초 routing17/22·앱20/21과 후속 SQL/fixture 오류 원본을 보존하고 최종 기능84개(Contract11·routing PG24·Source-v2 PG26·앱 PG23),신규16개·누적1536개/미재실행1452개·기존 Ask/provider45개 별도 회귀다. 기존766 runtime 중5개 보완/761개 보존+contract/adapter/migration3개=769·dependency0·migration158 격리만이다. 기억된 해석의 Evidence-subset 연계이며 학습 RULE 자동 적용/일반 의미/전체 U2·법칙 학습·구형 경로 퇴역·M0~M3는 미완료다. plan0.3·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1을 유지한다. 실제 모델/운영 계정·DB 접근0이다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 U2 실행 중 Ask의 Source·기억 읽기 권위](../../implementation/surfer-2026-10-27/execution/r2-08-ask-read-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-ask-read-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-ask-read-decisions.md)

U2의첫 권위 연결로 실제 실행 중 AnswerRun/attempt/lease에 한정된 서버 내부 Source·기억 읽기 actor를 구현했다. 실제 SUBMIT_QUESTION 원장의 작성자/프로젝트/성공·고정 scope/policy·현재 principal/membership/clearance/기한/프로젝트와 DB clock lease/취소를 대조하며 sessionToken을 대신 쓰거나 저장하지 않는다. 동일 Source/knowledge MVCC와 기존 현재성 검사를 재사용하고 callback 뒤 최신 권위 stamp를 재검사한다. READ ONLY/canSynchronize=false·쓰기/관찰/작업/발송 권한0·정상 heartbeat 허용·runtime role/facade 만료를 검증했다. legacy 초기화 INSERT와 관찰 watermark 쓰기가 차례로15/16을 유발한 원본을 보존하고 readonly loader/marker로 수정했다. 최종68개(Contract5·routing/Ask PG17·Source-v2 PG26·앱 PG20),신규14개·누적1520개/미재실행1452개다. 기존765 runtime 중6개 보완/759개 보존+권위 reader1개=766·dependency/migration0이다. 일반 자연어 질문/동일 AnswerRun provider 문맥 전달은 아직 미연결이며 다음은 Source/기억·규칙 세대의 영속 context pin과 답변 생성 연계다. 단일 Surfer/기존 기능+법칙 학습 공동 목표·plan0.3·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·M0~M3 미통과를 유지한다. 실제 모델/운영 계정·DB 접근0이다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 R2-08 단일 Surfer 전환 계획·공통 실행 호스트](../../implementation/surfer-2026-10-27/execution/r2-08-unified-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-unified-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-unified-decisions.md) · [단일 엔진 계획](../../implementation/surfer-2026-10-27/revision-0.3.md)

사용자 확정에 따라 기존 뱀파이어 기능과 새 법칙 학습·반례 수정·새 문제 적용을 단일 Surfer로 통합하는 설계/계획 revision0.3를 반영했다. 기존 기능/권위 접점 분류와 U0~U5 전환·학습 공동 인수/구형 독립 경로 퇴역을 명세했다. 첫 U1 공통 실행 호스트로 기존 Ask/기억 모듈 객체·Source 색인 이벤트·worker 시작/종료를 조립했다. 동시/반복 시작1회·늦은 시작/색인 drain·부분 시작/정리 실패·기본/recovery 보존을 검증했다. 실제 앱에서 기존 Ask worker와 기억 intake 활성·HTTP 자료→기억·재시작 동일 snapshot/추가 발송0을 확인했다. 최종 기능42개(호스트 Contract9·기존 scheduler13·앱 PG20),신규11개·누적1506개/미재실행1464개·별도 제품 배선/continuation15개 이번 회귀다. 기존764 runtime 중앱 조립1개 보완/763개 보존+호스트1개=765·dependency/migration0이다. 실제 모델/운영 계정·DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 일반 Ask의 원문/기억/규칙 통합·전체 법칙 학습·VP 전체 worker 소유권/reader-writer 퇴역은 미완료다. 다음 핵심은 SF-05/R2-08 U2 통합 일반 질문이며 관리 확장은 직접 blocker에 한정한다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 R2-08 로컬 관리자 웹 화면·고정 명령1회 적용](../../implementation/surfer-2026-10-27/execution/r2-08-console-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-console-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-console-decisions.md)

일반 앱과 분리된 로컬 관리자 웹 화면을 기존 operator CLI 검토/적용 경로에 연결했다. 127.0.0.1 임시 port·10분 fragment bearer·Host/Origin/JSON/token·CSP/no-store/프레임 차단과 bounded body를 적용하고 서버 고정 명령 한 건만 검토·명시 적용한다. 시작 시 검토 상태/처리 시점 결과를 구분하며 원문 profile/자격/DB URL을 보내지 않는다. 한 번 적용을 시도하면 중복/경합·전송 실패 뒤 재적용을 막고 결과 조회는 같은 작업 결과만 읽는다. 응답 유실 뒤 추가 쓰기0·UNKNOWN 안내·과거 current=false 영수증의 비활성 유지·만료/종료 drain을 확인했다. 실제 브라우저→console→기존 관리자 명령→격리 PostgreSQL의 초기화/응답 유실 복구와 과거 재생, 별도 HTTP 등록/철회·파일 변경/다른 연결 차단을 검증했다. 최종72개(HTTP/CLI Contract33·실제 페이지7·관리 PG14·실제 앱 PG18),신규22개·누적1495개/미재실행1423개다. 초기 타입 오류는 negative header fixture의 추론 문제이며 원본 보존/명시 타입 뒤 통과했다. 1280/390px 넘침/외부 요청/page error0·검토 자동 쓰기0을 확인했다. 기존762 runtime 전부 보존+console/page2개=764·dependency/migration0이다. 실제 모델/운영 계정·DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 별도 로컬 관리자 쓰기 UI의 격리 검증이며 일반 AI 설정의 관리자 승격/운영 활성화·자동 재연결/갱신·기존 RUNNING 복구·일반 문서/전체 장치 인수는 남는다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 R2-08 분리된 관리자 CLI·검토 후 명시 적용](../../implementation/surfer-2026-10-27/execution/r2-08-operator-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-operator-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-operator-decisions.md)

분리된 관리자 CLI를 기존 bootstrap/registration Port·drain helper에 연결했다. 기본 실행은 bounded JSON의 검토와 READ ONLY 상태 조회이며 canonical 요청/양 DB 대상·operator identity의 digest를 명시해야 쓰기를 수행한다. 초기화·최초 활성화·등록/교체/철회를 별도 command/CAS/영수증으로 처리하고 일일 null·기존 정책/이력·UNKNOWN을 보존한다. 실제 자식 CLI와 격리 PostgreSQL에서 검토 쓰기0·별도 활성화·정확 재생/오래된 재생 비활성·요청/대상 변경·다른 연결 drain·runtime 권한 거절·영수증 실패 원자 rollback을 확인했다. PGOPTIONS 상속을 고정해 검토 대상 밖 role 변경을 막고 오류는 commit 미확정 가능성을 포함해 비밀 없이 안내한다. 최종79개(Contract23·관리 CLI PG9·bootstrap PG14·등록 PG15·실제 앱 PG18),신규17개·누적1473개/미재실행1394개다. 초기3/9와 후속4/9는 실행기 기본10초 제한/후속 사례 간섭을 포함한 실패이며 원본 보존 후 기존 장기 DB 제한을 적용해 최종9/9를 확인했다. 기존761 runtime 전부 보존+CLI1개=762·dependency/migration0이다. 실제 모델/운영 계정·DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 관리자 명령 경로의 격리 검증이며 관리 쓰기 UI/운영 활성화·앱 자동 재연결/자동 갱신·일반 문서/독립 의미·전체 장치 인수는 남는다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 R2-08 AI 설정의 서퍼 실행 프로필 확인 UI](../../implementation/surfer-2026-10-27/execution/r2-08-readiness-ui-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-readiness-ui-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-readiness-ui-decisions.md)

AI 설정의 현재 owner에게 클릭형 서퍼 실행 설정 패널을 연결했다. 인증/CSRF metadata endpoint와 strict browser client가 빈 body만 사용하며 native 고정 config/Vault metadata/account current-binding 검사로 미설정·별도 실행·프로필 연결·설정 변경·자격 사용 불가·계정 등록 확인·실행 만료·조회 불가를 안내한다. Source metadata READ ONLY 전후 owner/digest·다른 프로젝트/직접 주입 실행 범위·위조 actor/profile/CSRF 거절과 원문/작업 예약/모델 호출0을 확인했다. 실행 guard는 같은 probe를 재사용하고 종료/기한을 재검사한다. shell/session/project/access/policy·설정 revision/갱신·자격/자동 처리 변경에 이전 상태를 비우고,닫기/실패/늦은 응답을 abort/generation으로 분리한다. admin 명령/URL/secret/내부 profile/영수증은 browser로 보내지 않는다. 실제 client→CSRF HTTP→native metadata와 React UI/1280·390px QA를 구분 검증했다. 이번142개(Contract/기존 unit72·앱 PG18·계정 PG16·intake PG27·UI9),신규22개·누적1456개/미재실행1314개·별도 기존 AI 설정/레이아웃16개 회귀이며 호환84/이전 제품15개는 이력이다. 초기 web 타입 오류는 불완전한 shell fixture이며 원본 보존·보완 후 전체 frontend src 타입/격리 build를 확인했다. 기본 frontend toolchain 제약과 chunk 경고는 유지한다. 기존757 runtime 중5개 보완/752개 보존+기존 AI 화면1개 신규 추적+신규 contract/client/panel3개=761·dependency/migration0이다. 실제 모델/운영 계정·DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 프로필 metadata 확인 UI이며 자료/전송 정책·모델 연결/의미 품질 인증이나 실행/관리 쓰기 UI가 아니다. 운영 활성화/관리 쓰기 연결·자동 갱신·기존 RUNNING 복구·일반 문서/부하/장치 인수는 남는다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 R2-08 최초 계정 준비·비활성 초기화·별도 활성화](../../implementation/surfer-2026-10-27/execution/r2-08-bootstrap-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-bootstrap-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-bootstrap-decisions.md)

최초 계정 설정의 관리자 전용 READ ONLY 준비 조회→inactive store/root 초기화→별도 command/CAS 최초 활성화→기존 등록 Port 경로를 구현했다. 기존 URL 분리 검사를 공통 helper로 보존하고 실제 연결 DB 이름을 lock 전에 대조한다. 정확 config/legacy authority 집합·기존 credential/root/store fence·다른 연결 종료·미정산 legacy 차단·기한/CAS·기존 등록/호출 이력이 있는 root의 재활성화 거절을 검증했다. 기존 legacy link/watermark trigger로 작성 이력57/13을 root에 합산하며 원래 정책/사용량을 보존했다. append-only migration157의 영수증·정확 재생/COMMIT ack 복구·초기화 rollback·156→157 DDL rollback·runtime DML 거절을 확인했다. 실제 앱에서 root 미등록 자료의 READY 보존→비활성 준비 발송0→별도 활성화/프로필 등록→같은 자료 기억/정산1회와 과거 initialize 재생 비활성화0을 검증했다. 최종169개(Contract/기존 unit66·bootstrap PG14·앱 PG14·등록 PG15·계정 PG13·Source-v2 PG26·의미 저널 PG21),신규22개·누적1434개/미재실행1265개·호환84/이전 제품15개는 이력이다. 최초 Docker 미가동은 DB 검사 미실행으로 보존했고 개발 엔진 기동 후 검증했다. 기존753 runtime 중2개 보완/751개 보존+새 contract/adapter/target helper/migration4개=757·dependency0·격리 migration만이다. 실제 모델/운영 계정·DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 관리자용 최초 준비/활성화 코드이며 운영 설정/관리 UI·자동 갱신/운영 활성화·profile 변경 후 기존 RUNNING 복구·일반 문서/독립 의미·부하/장치 인수는 남는다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 R2-08 명시 계정 등록·교체·철회와 앱 재연결](../../implementation/surfer-2026-10-27/execution/r2-08-registration-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-registration-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-registration-decisions.md)

기존 승인 계정 root 아래 단일 프로젝트/owner/shotgun_runtime 등록의 명시 publish·교체·철회 관리 Port와 drain 조립을 구현했다. 새 UUID/불변 profile·기한으로 등록을 추가하고 이전 행은 enabled만 끄며,root/store/정책·일일 null/과거 grant·counter는 보존한다. root lock·정확 registration CAS/µs·다른 계정 연결 종료·UNKNOWN/미정산/overage의 새 등록 차단·credential/root fence·runtime DML 거절을 검증했다. append-only migration156은 명령/영수증만 추가하며 root/권한을 발급하지 않는다. 같은 요청 재생/COMMIT ack 복구·오래된 재생 비활성 유지·교체/영수증 rollback·155→156 DDL rollback을 확인했다. 실제 앱에서 key/config 교체 후 old binding 중지→앱 drain→관리 publish→새 고정 run/profile 재시작→기존 READY 자료1회 처리와 만료 등록의 명시 갱신을 검증했다. 기존 RUNNING pin은 변경하지 않고 CONFIGURATION_MISMATCH/발송0을 보존했다. 최종147개(Contract/기존 unit59·관리 PG15·앱 PG13·계정 PG13·Source-v2 PG26·의미 저널 PG21),신규26개·누적1412개/미재실행1265개·호환84/이전 제품15개는 이력이다. 최초 PG11/12의 host-clock 만료 fixture와 수정 중 문법/타입/lint 실패 원본을 보존했고 DB clock 기준으로 고쳐 최종15/15를 확인했다. 기존750 runtime 중2개 보완/748개 보존+새 contract/adapter/migration3개=753·dependency0·격리 migration만이다. 실제 모델/운영 계정·DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 관리자 자격의 명시 수명 관리이며 최초 root provisioning/자동 주기 갱신·관리 UI/운영 활성화·profile 변경 뒤 기존 RUNNING 복구·일반 문서/독립 의미·부하/장치 인수는 남는다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 R2-08 실제 앱 HTTP→기억·질문·종료/재시작 통합](../../implementation/surfer-2026-10-27/execution/r2-08-app-runtime-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-app-runtime-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-app-runtime-decisions.md)

실제 startShotgunApplication/runtime-test를 loopback HTTP·격리 workload/계정 DB·asset root에서 기동해 자료 staging/submission→실제 Stage3/outbox→자동 대기/scheduler→실제 effective resolver/Vault/native gateway→기억·근거 포함 안내 질문을 연결 검증했다. transport만 대역이며 resolver Port 대역은 없다. 정상 경로는 변경 전에도 통과했으나 잘못된 JSON이 기존 ADAPTER 구문 검사에서 OUTCOME_UNKNOWN으로 남는 문제를 재현했다. 같은 권위 resolver 뒤에 Surfer 전용 CALLER router를 연결해 원문/usage checkpoint·FAILED_KNOWN/계정 정산을 보존하고 Stage4/Ask/Discovery 기본 adapter를 유지했다. 기본/recovery 비활성·정상 재시작 기억/답변 동일·진행 중 shutdown drain·최종 ack 실패 checkpoint 재개 추가 발송0·UNKNOWN 재시작 발송0·owner 철회/복원·키 교체/등록 DB 만료·실제 session/CSRF/metadata 차단을 확인했다. 이번 기능58개(새 앱 PG10/계정 PG13/Contract·gateway35),신규10개·누적1386개/미재실행1328개이며 기존 제품 continuation/배선15개는 별도 회귀·호환84개는 이력이다. 최초1/2의 실제 코드 문제와 수정 뒤1/2의 잘못된 fixture 기대값을 보존하고 최종10/10을 통과했다. 기존750 runtime 중앱1개 보완/749개 보존·신규 runtime/dependency/migration0이다. 실제 모델/운영 계정·DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 짧은 작성 규정/대역 응답의 앱 통합 인수이며 브라우저/UI·운영 provisioning/계정 수명 자동 관리·일반 문서/독립 의미 품질·Source 갱신/혼합 RULE·부하/전체 장치 인수는 남는다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 R2-08 기존 DeepSeek·Vault 서버 조립·계정 현재성](../../implementation/surfer-2026-10-27/execution/r2-08-account-runtime-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-account-runtime-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-account-runtime-decisions.md)

기존 DeepSeek resolver/router·Vault·provider gateway·계정 권위와 실행 원장을 서버 고정 옵션으로 조립했다. project/run/profile·null 일일 정책·유한 실행 예산과 별도 계정 DB를 고정하고,현재 owner/config revision/credential active/등록 role·기한을 claim/prepare/발송 진입 전에 확인한다. 변경 시 READY/발송0·준비 뒤 변경은 NotSent·발송 후 변경은 기존 영수증 정산·응답 유실은 UNKNOWN/재발송0을 격리 검증했다. 실제 Stage3→inbox→실제 Vault의 가짜 secret/native gateway/대역 HTTP→기억·정산 경로이며 resolver는 Port 대역이다. migration155는 READ ONLY readiness만 추가하며 등록/권위/usage를 발급하지 않는다.154→155 DDL rollback/업그레이드·runtime role·쓰기 거절·종료를 검증했다. 최종129개(Contract/기존 gateway35·신규 PG13·intake PG27·Source-v2 PG26·의미 저널 PG21·daily-null PG7),신규19개·누적1376개/미재실행1247개·호환84개 이력이다. 초기 PG0/12 두 차례·11/12와 upgrade fixture 준비 실패·readonly 테스트 타입 오류를 보존/수정했다. 기존748 runtime 중3개 보완/745개 보존+새 assembly/migration2개=750·dependency0이다. 실제 모델/운영 계정/운영 DB 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 기본/recovery 실행은 비활성이며 실제 앱 전체 부팅/운영 provisioning·계정 수명 자동 관리·독립 의미 품질/일반 문서·Source 갱신/혼합 RULE·부하/전체 장치 인수는 남는다.

아래 날짜별 단락은 각 당시의 이력이다.

[2026-11-03 R2-08 Source 실행 DB 시계·전이 시각 보존](../../implementation/surfer-2026-10-27/execution/r2-08-clock-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-clock-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-clock-decisions.md)

Source Stage3/Stage4의 기본 materialization·lease/due/만료 판정을 DB 시계로 통일하고,row lock 뒤 정확 microsecond 시각으로 lease를 발급한다. 명시 createdAt/now 입력은 보존한다. additive migration154는 기존 행을 고치지 않고 nullable db_transition_at을 추가하며,새 전이의 실제 DB 시각과 기존 origin-compatible 논리 updated/completed 시각을 분리한다. 기존 image/state guard·CHECK·fence·UNKNOWN·과거 원문/영수증은 유지했다.153 스키마의 미래 생성 시각에서23514를 재현하고 rollback/업그레이드 뒤 같은 행의 보존·정상 claim을 확인했다. 호스트 ±24h/lock 대기/1µs 경계·경합/rollback/COMMIT ack 유실·Stage4 UNKNOWN 비재발송·runtime role을 검증했다. intake의 임시 DB-clock fixture 주입을 제거한 기본 경로27개·Source-v2 26개·의미 저널21개·새 clock14개로 이번88개,신규14개·누적1357개/미재실행1269개이며 제품 continuation/배선15개는 별도 회귀·호환84개는 이력이다. 최초13/14·타입/lint 오류는 테스트 필드/미사용 변수 오류로 보존·교정했다. 기존747 runtime 중1개 보완/746개 보존+새 migration1개=748·dependency0·격리 migration만 적용·모델/계정/운영 접근0이다. 기존118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. Source 실행의 bounded host-skew 검사이며 DB 자체 시간 점프/다른 제품 표/운영 migration·실제 장치 전체 인수가 아니다. 다음은 운영 profile/credential resolver·계정 수명과 일반 문서/갱신/혼합 RULE·복구/부하/전체 장치 인수다.


[2026-11-03 R2-08 자료 화면 처리 상태·명시 재개 UI](../../implementation/surfer-2026-10-27/execution/r2-08-intake-ui-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-intake-ui-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-intake-ui-decisions.md)

자료 화면의 현재 owner에게 서퍼 처리 상태 패널을 연결했다. 클릭형 metadata 조회·page20/다음 page·자료 링크/표시명·대기/등록/검토/응답 확인 상태와 만료 작업의 명시 재개를 제공한다. session/principal/project/access/policy key와 abort/generation으로 이전 응답을 버리고,실패 시 목록/재개 버튼을 비운다. strict browser DTO와 기존 CSRF를 사용하며 재개 POST의 HTTP/CSRF/전송 오류는 자동 반복하지 않는다. 실제 client→CSRF HTTP→격리 DB→정확 재개/완료를 확인했고 UNKNOWN/완료/다른 설정/Source 변경/lease 대기에는 버튼을 제공하지 않는다. 최종73개(Contract34/PG27/UI12),신규23개·누적1343개/미재실행1270개·별도 기존 자료 화면 UI19개 회귀/호환84개 이력이다. frontend 전체 src 타입/격리 build·1280/390px 컴포넌트 QA를 통과했으나 기본 toolchain 제약은 남는다. 기존744 중2개 보완/742개 보존+기존 Sources 화면1개 신규 추적+새 client/panel2개=747이다. 초기 UI11/12 두 차례·타입/preview 실패·Docker 미가동/PG22/27 기록을 보존했다. PG 시간 제약 오류는 fixture의 기존 createdAt 포트에 DB 시계를 주입해27/27을 확인했으며 운영 host/DB clock skew는 미인수다. dependency/migration/실제 모델·계정·운영 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 운영 profile/credential resolver·계정 수명 자동 관리·시간 정합성·일반 문서/Source 갱신/혼합 RULE·전체 앱/부하/장치 인수는 남는다.


[2026-11-03 R2-08 대기 상태·서버 고정 profile·명시 재개](../../implementation/surfer-2026-10-27/execution/r2-08-operations-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-operations-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-operations-decisions.md)

서버 실행 profile/run/ledger/gateway를 runtime에 고정하고,현재 로그인 owner의 대기 상태 조회·만료 RUNNING 명시 재개 API를 연결했다. 상태는 접근 가능한 Source의 metadata20건/keyset cursor·설정/복구 가능 여부만 반환하며 Source 전후 재인증/digest 비교와 전용 READ ONLY snapshot·쓰기0을 확인했다. cursor는 PostgreSQL microsecond를 보존한다. 재개는 정확 job/revision·동일 principal/run/profile·만료 lease/선행 작업을 검사하고 내부 준비 ref/영수증은 반환하지 않는다. 동시 재개1건만 완료·위조 actor/profile/CSRF/다른 프로젝트·오래된 revision/pin·UNKNOWN/완료 reset을 거절했고,HTTP 완료 ack 복구는 추가 발송0이었다. 최종84개(Contract24/intake PG26/Source-v2 PG26/routing PG8),신규14개·누적1320개/미재실행1236개·호환84개 이력이다. 초기23/26·중간 routing6/8·intake 중단/cleanup0·후속25/26의 원본과 수정 과정을 보존했다. 기존744 runtime 중9개 보완/735개 보존·신규 runtime/dependency/migration0·실제 모델/계정/운영 접근0이다. 기본 실행 미설정/recovery 비활성·기존118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 운영 profile/credential resolver·계정 수명 자동 관리·상태/복구 UI·일반 문서/갱신/혼합 RULE·전체 앱 복구/부하/장치와 기본 frontend 제약은 남는다.


[2026-11-03 R2-08 명시 권위 기반 자동 cycle·앱 수명주기](../../implementation/surfer-2026-10-27/execution/r2-08-scheduler-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-scheduler-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-scheduler-decisions.md)

서버 profile/run/ledger/gateway와 현재 actor resolver를 명시 주입하는 Surfer 자동 cycle scheduler를 앱 시작·종료/cleanup에 연결했다. 기본 실행은 비활성이며 recovery에서는 worker/resolver를 만들지 않는다. 1~300초 간격·tick당1~8개(기본60초/1개),동시 burst1개·작업마다 현재 권위 재확인·IDLE/권위 없음/오류/BLOCKED burst 중단을 구현했다. stop은 새 실행을 막고 진행 중 provider/기억 저장을 기다리며,재시작은 기존 inbox lease/준비서/checkpoint를 사용한다. 실제 타이머 outbox→기억·중지 뒤 대기 보존/재시작·owner 철회/복원·진행 중 종료·최종 ack 복구의 추가 발송0·UNKNOWN 재전송0을 격리 검증했다. 최종36개(Contract18/PG18),신규18개·누적1306개/미재실행1270개·호환84개 이력이다. 기존743 runtime 중2개 조립 보완/741개 보존+새 scheduler1개=744,dependency/migration0·실제 모델/계정/운영 접근0이다. 기존118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과를 유지한다. 낡은 currentAuthorizedTask/currentImplementationVerification은 최신 증거로 정정하고 이전 원장을 보존했다. 운영 profile/계정 수명·공개 상태/trigger·장문/일반 문서·Source 갱신/혼합 RULE·전체 앱 복구/부하/장치 및 기본 frontend 제약은 남는다.


[2026-11-03 R2-08 색인 완료 자동 대기 등록·서버 cycle·영속 복구](../../implementation/surfer-2026-10-27/execution/r2-08-intake-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-intake-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-intake-decisions.md)

기존 Stage3 원자 색인/Stage4 continuation outbox의 앱 publisher에 Surfer metadata inbox를 연결했다. 색인 완료의 불변 SourceVersion/revision/indexing receipt를 대조해 자동 대기 등록하며,세션/원문/profile/모델 권한은 이벤트에 저장하지 않는다. 서버 profile/runId/ledger/gateway가 있는 명시 cycle은 현재 owner/프로젝트를 재인증하고 프로젝트별 하나씩 claim→exact Source 고정 준비→기억→완료 ack를 처리한다. lease/token CAS·principal/profile/run pin·append-only 전이 이력·중복/경합·준비 ref/완료 ack 실패 복구·대기 등록 COMMIT ack 유실의 영속 조회·UNKNOWN BLOCKED/재발송0을 확인했다. 자동 선택 active는 동일 Source transaction에서 고정하되 request identity에서는 제외해 재전달을 보존한다. 최종76개(Contract26/대기함 PG13/문서 PG11/Source-v2 PG26),신규18개·누적1288개/미재실행1212개·호환84개 이력이다. 최초11/12는 완료 Stage3 상태를 이미지로 바꾸려 한 fixture 오류였고,이후 전역 dispatcher의 프로젝트 격리를 강화한 최종13/13을 확인했다. 이미지 분기는 metadata 대역 검사이며 실제 이미지 인수가 아니다. 기존739 중734 보존/5 보완+새4=743·격리 migration153/dependency0·실제 모델/계정/운영 접근0. 기존118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 기본 앱의 연결은 자동 대기 등록까지이며 운영 실행 profile/권위·자동 cycle scheduler·public trigger·일반 문서/Source 갱신·복구/부하/장치와 기본 frontend 제약은 남는다.


[2026-11-03 R2-08 새 Source 고정 작업·원자 기억 등록·checkpoint 복구](../../implementation/surfer-2026-10-27/execution/r2-08-document-work-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-document-work-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-document-work-decisions.md)

새 Source를 immutable 준비서→고정 provider 작업→누적 해석 기억/완료 영수증으로 연결하는 서버 document worker factory를 구현했다. 준비서는 유일한 root Evidence 전체1~2048 Unicode 문자·Source/actor·profile digest/runId/operation/active collection을 고정하고 현재 기억은 바꾸지 않는다. 명시적 Source query/파생 범위와 기존 Source·ledger/account/egress/UNKNOWN 경계를 재사용한다. provider는 Source transaction 밖에서 실행하며 memory+receipt는 한 transaction이다. 최종 영수증 실패 rollback 후 영속 checkpoint 재개·완료 재생 provider0/과거 snapshot 비재활성화·Source/active/권한/profile 변경 중단·UNKNOWN 재전송0·중복경합/실제 runtime role·만료 metadata facade와 기존 HTTP 질문 소비를 확인했다. 이번75개(Contract27/작업 PG11/Core PG11/Source-row PG18/collection PG8),신규11개·누적1270개/미재실행1195개·호환84개 이력. 최초1/11은 새 준비서의 파생 query 범위 선언을 빠뜨린 구현 오류이며 기존 검사를 유지하고 EXPLICIT_SOURCE_SET을 선언해 수정했다. 원본을 보존했고 이후11/11을 확인했다. 기존736 중732 보존/4 보완+새3=739·dependency/migration/실제 모델·계정·운영 접근0. 대역 전송은 모델/의미 성능이 아니며 기존118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 제품 intake event hook/자동 queue·daemon/public trigger/운영 profile 연결은 아직 없으며 장문/표·자유 문장/일반 법칙·복구/부하·전체 장치 인수와 기본 frontend 제약도 남는다.


[2026-11-02 R2-08 scoped 학습 규칙 안내 UI·상태 보존](../../implementation/surfer-2026-10-27/execution/r2-08-rule-ui-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-rule-ui-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-rule-ui-decisions.md)

질문 화면에 “학습 규칙 확인” 안내 UI를 연결했다. 기존 ScopedRule Ask/Source·proof·review/세대 검증을 재사용해 현재 RULE의 설명/상태와 개발·누적 관측값만 표시하고,index를 서버에서 원형/단위로 복원해 회상·적용한다. active snapshot/ref를 같은 MVCC에서 다시 대조하며,누락 UNKNOWN·반례 QUARANTINED/철회 RETRACTED·위조 index/원시 features 거절·Source/권한/COPY 차단·중지/재시작·runtime-role READ ONLY/쓰기0을 확인했다. successor/다음 세대 chain의 제한된 통합 fixture도 소비했다. 브라우저로 후보식/proof/원시 사례/봉인 잠금·미래 자료를 내보내거나 새 평가 권위를 발급하지 않는다. 이번89개(Contract41/규칙 UI PG9/해석 PG10/Rule PG14/UI15),신규21개·누적1259개/미재실행1170개. UI15는 새7+기존8이며,별도 기존 질문 UI33개를 회귀했다(원본41에서 중복8 제외);호환84개는 이력이다. 최초 PG8/9는 존재하지 않는 future 포트를 감시한 fixture 오류였고 원본/타입 오류를 보존·수정했다. 전체 frontend src 타입/격리 구성 빌드·desktop1280/mobile390 컴포넌트 QA를 통과했으나 기본 frontend toolchain 제약은 남는다. 기존732 중726 보존/6 보완+새4=736. dependency/migration/실제 모델·계정·운영 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 관측된 marginal 값 조합의 scoped RULE 안내 소비이며 자유 문장 provider/일반 문서 학습·자동 intake/학습 daemon·운영 복구/부하·전체 제품/장치 인수는 남는다.


[2026-11-02 R2-08 기억 안내 질문 UI·active snapshot 확인](../../implementation/surfer-2026-10-27/execution/r2-08-guided-increment.md) · [검증](../../implementation/surfer-2026-10-27/execution/r2-08-guided-verification.json) · [사전 결정](../../implementation/surfer-2026-10-27/execution/r2-08-guided-decisions.md)

질문 화면에 “기억으로 확인” 안내 질문 UI를 연결했다. 현재 해석의 주체·동작 선택→조건/날짜 입력 또는 회상→판정·원문 근거 표시이며,사용자는 ID/JSON을 입력하지 않는다. 같은 Source MVCC에서 active snapshot ID/digest·선택 ref를 재검사하고 동일 주체/동작의 충돌도 함께 판정한다. 조건 ID의 의미가 다르면 적용은 거절하고 회상을 허용한다. ROWS 실제 READ ONLY·runtime role·쓰기0,숫자 문자열/Boolean false/미입력 UNKNOWN·날짜/권한/Source/active 변경·CSRF/서버 actor·늦은 응답/프로젝트 격리/텍스트 인용을 검증했다. 이번52개(Contract16/안내 PG10/라우팅 PG8/Directive PG10/UI8),신규22개·누적1238개/미재실행1186개. 별도 기존 질문 UI33개 이번 회귀·기존 호환84개 이력이다. 최초 PG4/8→후속8/8·확장9/10의 테스트 준비 오류와 타입/기본 frontend 환경 실패를 보존했다. 이 worktree source alias의 frontend src 타입/격리 구성 빌드와 desktop1280/mobile390 컴포넌트 QA를 통과했다. 726 중722 보존/4 보완+기존 frontend2개 신규 추적+새4개=732. 새 dependency/migration/모델/계정/운영 접근0·118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 안내 해석 UI이며 자유 문장 provider/일반 RULE UI·새 자료 자동 학습/daemon·운영 전환/복구/부하·전체 제품/장치 인수는 남는다.


[2026-11-02 R2-08 앱 저장 경로 선택·typed Ask·서버 proof 학습 조립]../../implementation/surfer-2026-10-27/execution/r2-08-routing-increment.md) · [검증]../../implementation/surfer-2026-10-27/execution/r2-08-routing-verification.json) · [사전 결정]../../implementation/surfer-2026-10-27/execution/r2-08-routing-decisions.md)

같은 Source MVCC에서 서버 route를 선택하는 dispatcher와 기존 Directive/Rule Ask·서버 proof 학습 worker factory를 앱 조립에 연결했다. 인증/CSRF가 적용된 별도 typed Ask HTTP·ROWS 실제 READ ONLY/쓰기0·전환 전후 답변/근거 보존·COPY 차단/SUSPENDED 읽기·Source 변경/권한/만료·runtime role 최소 권한을 격리 검증했다. 최초6/8·후속7/8은 앱 객체 사용/조회 시각·저장 프로필까지 동일하다고 비교한 fixture 오류이며 원본을 보존했다. 최종154개(Contract59/신규 routing PG8/Source PG18/Core PG11/Rule PG14/v2 PG26/readonly PG8/Directive PG10),신규8개·누적1216개/미재실행1062개·호환84개 이력. 기존719 중709 보존/10 보완+기존 assembly2개 신규 추적+새5개=726,migration152 격리만·dependency/모델/계정/운영 접근0. 기존118/116 owner/117 HTTP/UNKNOWN2·daily null·M1 PASS3/부분25/미평가1·전체 M0~M3 미통과 유지. 일반 UI/자연어 provider·자동 학습 daemon·운영 배포/복구·COPY/전역 gate 경합/부하/전체 RSS·일반 의미 인수는 남는다.


## 2026-11-02 Surfer first replacement/future requalification

[Decision](../../implementation/surfer-2026-10-27/execution/r2-08-replacement-decisions.md): AUGMENT finite comparison search/shared mechanics,Source/Knowledge/MVCC,current local execution/experiment journals and conservative application. Separate33–40 request preserves original32 v1 digests;canonical evaluation reuses an owner-side support admission sidecar,followed by atomic successor/supersession. Serialize proof/query reads on one Source client. Existing OSS pins/licenses/REFERENCE_ONLY and Z3/Souffle deferral remain,no new package/migration. One sealed authored scope-extension diagnostic40/40+future16/16 is not general semantics,LLM,multi-generation or product/device acceptance.


## 2026-11-02 Surfer empirical review

[Decision](../../implementation/surfer-2026-10-27/execution/r2-08-rule-review-decisions.md): AUGMENT Source/current Knowledge MVCC/captureRule/typed interpreter;RULE v2 state/history and EPISODE duplicate receipts. Existing OSS pins/licenses/reference decisions stay unchanged.No new package/migration/upstream adoption.86 checks/40 new;typed authored empirical review only,not universal/normative learning,independent future validation or device/product acceptance.


## 2026-11-02 Surfer R2-08 scoped rule persistence

[Decision](../../implementation/surfer-2026-10-27/execution/r2-08-rule-memory-decisions.md): AUGMENT existing Source/Knowledge/binding/MVCC,local experiment journal,execution checkpoint and typed interpreter. Completed-only read never opens holdout. Trusted learned-footprint capture preserves existing guards/ordinary capture. Existing upstream exact pins/licenses/reference decisions remain unchanged;no new dependency/migration/runtime adoption. 46 new/126 current checks;not population learning or product/laptop acceptance.


## 2026-10-29 R2-07 최초 실제 induction 후보 기각

사용자 **“다음 진행해”**에 따라 [최초 실제 제안·잠금 결과](../../implementation/surfer-2026-10-27/execution/r2-07-induction-live-increment.md)·[실행 전 결정](../../implementation/surfer-2026-10-27/execution/r2-07-induction-live-decisions.md)을 반영했다. fresh F1 개발32→실제 후보1→잠금13/16으로 사전14/16 미달 REFUTED이며 사후 개발 적합도24/32다. 모델1/metadata1·추가 retry/repair0·원래 정책 복구/root·registration 비활성/link0·과거113 grant/UNKNOWN2 보존·신규 settled1을 확인했다. 누적114요청/112 owner/113 HTTP/UNKNOWN2다. UTC 공유59는 기존 legacy58 동기화+Surfer1이며 종료 뒤 다른 legacy 활동은 별도다. 직렬화 실제 요청 body·보관 응답/후보 hash가 재구성과 일치한다. runtime666 변경/신규 엔진 검사0·기능862/호환84는 이력이고 이번 실제 실험과 구분한다. 신규 PASS0·검증된 학습 규칙0·전체 M0~M3 미통과다. 다음은 개발 적합도 Gate/feedback을 먼저 보완하고 새 봉인 세대로 검증하는 것이며, 현재 기각 후보를 R2-08에 쓰지 않는다. 아래는 각 당시 이력이다.

## 2026-10-29 R2-07 첫 학습 명세·실행 기반

사용자 **“순서대로 진행해”**에 따라 [R2-07 첫 학습 실행 기반](../../implementation/surfer-2026-10-27/execution/r2-07-induction-increment.md)·[구현 전 결정](../../implementation/surfer-2026-10-27/execution/r2-07-induction-decisions.md)·[고정 프로토콜](../../implementation/surfer-2026-10-27/execution/induction-f1-protocol-v1.json)을 적용했다. 별도 F1 v2 64사례(32/16/8/8), Source-bound 개발 packet/규칙 제안 codec·단일 run/proposal 예산·기존 독립 잠금 검사/재생을 연결했다. 기존192사례와 모든 실제 모델 점수는 보존했다. 신규33개/이번45/미재실행 이력817로 고유 기능862개,호환84개는 이력이다. 대역16/16·상수8/16 기각은 기능 검사이며 실제 모델 학습 성과가 아니다. 실제 모델/계정 DB 접근0,누적113/111 owner/112 HTTP/UNKNOWN2·일일 null 정책은 유지한다. KAG/OpenEvolve 고정 REFERENCE_ONLY와 기존 Source/provider/검사기/local journal AUGMENT이며 새 dependency/migration·운영 전환·push/PR/merge는 없다. SF-06은 기반 구현 중으로 전환했고 M1의 한 기준에 부분 증거를 연결했으나 신규 PASS0·전체 M0~M3 미통과다. 다음은 fresh 실제 모델 workload의 자료/profile/권위/예산 봉인과 최초 제안/잠금 실행이며 질문/반례/미래는 R2-08이다. 아래는 각 당시 이력이다.

## 2026-10-29 Surfer 호출형 기억 갱신 조정

사용자 **“계속하세요”**에 따라 [호출형 기억 갱신 조정](../../implementation/surfer-2026-10-27/execution/r2-06-reconcile-increment.md)·[구현 전 결정](../../implementation/surfer-2026-10-27/execution/r2-06-reconcile-decisions.md)을 반영했다. 기존 discovery/recipe/worker/Source/ledger를 AUGMENT해 scan→고정 준비→실행을 한 cycle로 연결하고 explicit prepared-ref resume을 제공한다. 서버 profile/actor·단계별 객체를 격리하고 metadata만 반환한다. EMPTY/UNCHANGED/BLOCKED는 발송하지 않으며 UNKNOWN·오래된 Source/권한·고정 run 충돌은 기존 owner 검사로 처리한다.

신규29개(Contract18/실제 PG11)·이번90/변경 없는 이력739로 고유 기능829개, 호환84개는 이력이다. 첫 Contract38/39·PG10/11의 fixture 오류를 보존/수정 후 전부 재검사했다. 실제 모델/계정 DB 접근0,누적113 sends/111 owner/112 HTTP·UNKNOWN2·일일 null 정책은 유지한다. 기존 gbrain/Lucas pin/license·REFERENCE_ONLY와 기존 runtime을 유지하고 새 dependency/migration·운영 전환·push/PR/merge는 없다. 제품 intake/event hook·daemon·초기 recipe 자동 등록·일반 재선택·새 법칙 학습·실제 모델/장치/전체 M0~M3 인수는 남는다. R2-06 IN_PROGRESS·scoped M1 PASS3은 유지한다. 아래는 당시 이력이다.

## 2026-10-28 Surfer 갱신 경로 계측·집계 재사용

후속 **“계속해”**에 따라 [갱신 경로 계측·집계 재사용](../../implementation/surfer-2026-10-27/execution/r2-06-refresh-performance-increment.md)·[측정 뒤 재사용/구현 결정](../../implementation/surfer-2026-10-27/execution/r2-06-refresh-performance-decisions.md)을 반영했다. Source v2의 같은 row lock/outer transaction 안에서만 private aggregate를 재사용하고 CAS UPDATE는 즉시 수행한다. 기존 logical active/scope·clone·digest/transition·Source/proof·권한 검사는 유지하고 v1/stateless binder는 유지한다. callback/microtask 참조 격리·오류 시 reload·SQL abort/rollback·새 transaction currentness·공통 replacement를 검증했다.

신규40개(Contract8/실제 PG32)·이번144/변경 없는 이력656로 고유 기능800개, 호환84개는 이력이다. 같은 작성 backend 대역 진단2+2회에서 worker 중앙값8.72→3.99초(54.3% 감소),집계 SELECT734→21이며 logical 검사734회·UPDATE19회·Source snapshot11회는 같다. 실제 모델/계정 DB 접근0,기존113호출/111 owner/HTTP112·UNKNOWN2·일일 null 정책/과거 점수는 유지한다. 일반 노트북/foreground/큰 이력/실제 모델 인수로 확대하지 않는다. 낡은 migration146 setup 기대값은147로 교정해26개를 실제 재검사했고 이전 runner900초 문서값 오류는 실제600초로 정정하되 원본은 보존했다. Source/Knowledge/binding/MVCC·기존 contract와 Node builtin profiler를 AUGMENT하며 새 dependency/migration·운영 전환·push/PR/merge는 없다. R2-06 IN_PROGRESS·M0~M3 미통과·scoped M1 PASS3과 일반 의미/새 법칙 학습·제품 인수 미완료는 유지한다. 아래는 당시 이력이다.

## 2026-10-28 Surfer 재선택 recipe·갱신 실행

후속 **“계속해”**에 따라 [재선택 recipe·고정 작업·갱신 실행](../../implementation/surfer-2026-10-27/execution/r2-06-refresh-work-increment.md)·[구현 전 재사용 결정](../../implementation/surfer-2026-10-27/execution/r2-06-refresh-work-decisions.md)을 반영했다. CURRENT 기억에서 Evidence 한 단위 전체/유일한 subject-action의 recipe를 등록하고 원문 변경 후 같은 pointer의 새 Evidence ID/길이로 task를 만든다. 부분 span·모호한 위치/identity·recipe 없는 stale 기억의 소급 등록은 거절한다. 준비서 하나는 run/profile에 고정하며 `semantic:<runId>:` closeout 접두사/UUID·batch 길이 호환을 유지한다. provider 호출 밖 Source 검사·응답 identity 검사 후 단일/batch memory+다음 recipe+완료 영수증을 같은 transaction에서 발행한다. rollback 뒤 checkpoint/UNKNOWN 재생과 과거 snapshot 비재활성화를 확인했다.

신규33개(Contract15/실제 PG18)·이번56/변경 없는 이력704로 고유 기능760개, 호환84개는 이력이다. provider는 결정적 대역이며 실제 모델/계정 DB 접근0, 기존113호출/111 owner/HTTP112·UNKNOWN2·일일 null 정책/과거 점수를 보존한다. 최초 fixture16/18와60초 상한 시점의 중간17/18 기록은 보존하고 기능/속도 인수를 구분한다. 실제 지연 프로파일링·노트북/foreground 인수는 아직 남는다. Source/Knowledge/binding·discovery·단일/batch·codec/provider/ledger를 AUGMENT하고 기존 gbrain/Lucas REFERENCE_ONLY pin/license를 유지하며 새 dependency/migration·운영 전환·push/PR/merge는 없다. 현재 register/prepare/run backend이며 자동 intake/daemon/event hook·실제 모델 실행·일반 의미/새 법칙 학습·전체 제품 인수는 후속이다. R2-06 IN_PROGRESS·M0~M3 미통과·scoped M1 PASS3은 유지한다. 아래는 각 당시 이력이다.

## 2026-10-28 Surfer 변경 영향 탐색·갱신 준비서

후속 **“계속해”**에 따라 [변경 영향 탐색·영속 갱신 준비서](../../implementation/surfer-2026-10-27/execution/r2-06-refresh-discovery-increment.md)·[재사용/범위 결정](../../implementation/surfer-2026-10-27/execution/r2-06-refresh-discovery-decisions.md)을 반영했다. caller가 target 목록을 주지 않아도 active snapshot 최대16건과 현재 Source heads/proof를 대조해 변경 기억1~8건을 찾고 digest 기반 EPISODE 준비서를 저장한다. 같은 조건은 같은 ID로 재생하며 active 기억 snapshot은 바꾸지 않는다. 현재 Source/retained refs 기반 검사·재시작·중복/경합·새 변경/권한/다른 프로젝트/오래된 목록 거절·rollback을 확인했다. 과거 text/packet/세션은 metadata 결과에 포함하지 않는다.

신규28개(Contract6/실제 PG22)·이번45/변경 없는 이력682로 고유 기능727개, 호환84개는 이력이다. 실제 모델/계정 DB 접근0이며 기존113호출/111 owner/HTTP112·UNKNOWN2·일일 null 정책/점수는 유지한다. Source/Knowledge/binding·EPISODE/CAS/replay를 AUGMENT하고 gbrain Job/Timeline·Lucas Watcher/Reconcile은 기존 REFERENCE_ONLY 패턴을 유지한다. 새 dependency/migration·운영 전환·push/PR/merge는 없다. 현재는 backend 호출 시 탐색/준비서 저장이며, 과거 span을 새 원문에 복사하거나 전체 원문으로 넓혀 자동 모델 호출하지 않는다. 안전한 새 범위 recipe/resolver·immutable task 생성·event hook/worker는 후속이다. R2-06 IN_PROGRESS·M0~M3 미통과·scoped M1 PASS3과 범용 이해/새 법칙 학습·제품/노트북 미인수를 유지한다. 아래는 당시 이력이다.

## 2026-10-28 Surfer 복수 기억의 원자적 일괄 갱신

후속 **“구현을 계속해”**에 따라 [복수 기억 일괄 갱신 결과](../../implementation/surfer-2026-10-27/execution/r2-06-batch-refresh-increment.md)·[구현 전 재사용 결정](../../implementation/surfer-2026-10-27/execution/r2-06-batch-refresh-decisions.md)을 반영했다. 단일 직접 Source 기억2~8건을 같은 MVCC transaction에서 교체하고 나머지 CURRENT ref를 보존한다. 두 Source 동시 변경·동일 Source의 여러 기억·stale 형제 누락 거절·중간/최종 rollback·CAS/replay/과거 snapshot 비재활성화·첫/두 번째 모델 대역 실패 중단을 검사했다. 원래 단일 갱신 runtime은 변경하지 않았다.

신규34개(Contract11/실제 PG23),이번40/변경 없는 이력659로 고유 기능699개이며 호환84개는 이력이다. 최초 PG16/18의 실패2건은 stale 목록에 새 기억을 추가하려던 fixture 준비 오류로 기록을 보존하고 수정했다. 최종23개는 별도 결과다. 이번 실제 모델/계정 DB 접근0·모델 조립 검사는 대역이므로 의미 성능으로 세지 않는다. 기존113호출/111 owner/HTTP112·UNKNOWN2·일일 null 정책/점수/STOP은 유지한다. 기존 Source/Knowledge/binding/MVCC·단일 memory owner·codec/provider/ledger를 AUGMENT하고 새 dependency/migration·운영 전환·push/PR/merge는 없다. R2-06 IN_PROGRESS·M0~M3 미통과·scoped M1 PASS3은 유지한다. 자동 watcher/작업 생성·multi-source/query/transitive·삭제/권한 복구·범용 이해/새 법칙 학습·제품/노트북 인수는 후속이다. 아래는 각 당시 이력이다.

## 2026-10-28 Surfer 단일 원문 기억 선별 갱신

2026-10-28 · 후속 **“진행해”**에 따라 [선별 갱신 결과](../../implementation/surfer-2026-10-27/execution/r2-06-memory-refresh-increment.md)·[사전 재사용 결정](../../implementation/surfer-2026-10-27/execution/r2-06-memory-refresh-decisions.md)을 반영했다. 단일 직접 Source 원문7→9 bar 개정 뒤 해당 기억만 실제 재해석해 revision2로 교체하고 나머지3개 ref/판정·전체4건을 보존했다. 8 bar 질문은 REQUIRED→stale 차단→NOT_TRIGGERED로 바뀌었으며 이전 문의 재생은 STALE_VERSION, 독립 CLI는 모델0회·새 원문 인용을 확인했다. backend 전용 과거 metadata 검사·동일 Source/권위·대상 head/active snapshot CAS·모든 retained CURRENT 검사·원자 commit/replay를 적용하며 일반 CURRENT 읽기 제한은 유지한다.

신규22개(Contract6/PG16)·이번61/변경 없는 이력604로 고유 기능665개, 호환84개는 이력이다. 실제 model2/metadata1·retry/repair0·예약USD0.65은 종료됐고 양 단계 자동 closeout·root/모든 등록 비활성·link0·grant113/과거 pending2·공유182=Surfer82+legacy100·원래 일일 null 정책을 확인했다. 누적113호출/111 owner/HTTP112·기존 UNKNOWN2와 모든 과거 점수를 보존한다. 기존 Source/Knowledge/v2 binding/MVCC·codec/provider/Vault/계정·typed comparator/CLI를 AUGMENT하며 새 dependency/migration·운영 전환·push/PR/merge는 없다. R2-06 IN_PROGRESS·scoped M1 PASS3·M0~M3 미통과다. multi-source/query·복수 stale batch·삭제/권한 변경/watcher·범용 문서 이해/새 규칙 학습·제품/노트북 인수는 남는다. 아래 수치는 각 당시 이력이다.

Surfer R2-06 fresh Source/cumulative memory/question (2026-10-28): [Decision](../../implementation/surfer-2026-10-27/execution/r2-06-fresh-document-decisions.md), [Result](../../implementation/surfer-2026-10-27/execution/r2-06-fresh-document-increment.md). AUGMENT existing Source/Knowledge MVCC, single-memory service, snapshot/CAS, directive/natural codecs, provider/Vault/account/CLI and independent ClauseSuite/StructureComparator. New collection/document adapters preserve multiple direct entries atomically and use immutable Source tasks for replay; new typed comparison distinguishes truth enums from Boolean observations. Common actual-PG/replay/CAS/rollback/Source-revocation and independent reference/forged-envelope contracts apply. No new upstream/runtime/dependency/migration; existing pins/licenses/reference boundaries retained.4 newly authored texts,raw extraction3/4 retained with typed corrected checkpoint replay4/4,questions4/4;not general semantics/novel-rule certification. Rollback via old single-memory/typed path; Source-stale selective refresh and product acceptance remain open.

Surfer R2-06 natural v2 targeted diagnostic/profile codec registry (2026-10-28): [Decision](../../implementation/surfer-2026-10-27/execution/r2-06-natural-v2-decisions.md), [Result](../../implementation/surfer-2026-10-27/execution/r2-06-natural-v2-increment.md). AUGMENT existing authenticated profile/codec factory, Source/Knowledge, provider/Vault/account and inquiry CLI; no new OSS/runtime/dependency/migration. Exact v1/v2 revisions select replaceable codecs; unregistered versions refuse without fallback. Common codec and real-PG default composition/replay tests apply. Fresh8 Boolean question wordings match8/8 on existing memory catalog, not general semantics or paired improvement. Pins/licenses and all prior scores/unknowns retained. Rollback to explicit v1/typed consumer; no operating profile promotion.

Surfer R2-06 natural memory/inquiry (2026-10-28): [Decision](../../implementation/surfer-2026-10-27/execution/r2-06-natural-decisions.md), [Result](../../implementation/surfer-2026-10-27/execution/r2-06-natural-increment.md). AUGMENT existing Source/knowledge MVCC, binding/EPISODE CAS, directive evaluator, provider executor/Vault/account and scoped CLI. Keep reviewed gbrain/Lucas/Graphiti/A-MEM/Voyager pins, licenses and reference boundaries; no new upstream/runtime/dependency or Canonical query authority. Model proposes candidate/quoted premises; owner parses exact literals, rechecks Source and uses private egress/storage. Role-constrained v2 is replaceable codec, verified with common generation/decode and actual-PG composition contracts; fresh model benefit remains unmeasured. New16-question diagnostic9 matched,7 invalid IDs; historical scores unchanged. No new learning acceptance or product activation. Rollback to typed question consumer; keep inquiry/history records.

Surfer R2-05 structure sidecar (2026-10-28): [Decision](../../implementation/surfer-2026-10-27/execution/r2-05-structure-decisions.md), [Evidence](../../implementation/surfer-2026-10-27/execution/r2-05-structure-verification.json). AUGMENT existing Source/frame/Unicode/literal/exact unit contracts and reuse public bounded 3-valued rule kernel behind StructureComparison Port. No full KAG/runtime or new package. Preserve existing gbrain/Lucas/KAG pins/licenses. Additive sidecar and server evaluation capability do not own Canonical truth/DB or expose a learner oracle endpoint. Common authored Contract, actual Source/currentness/revocation and forged replacement receipt negatives verified. No actual alternate adapter adoption, model extraction, new migration/dependency, live activation or semantic-quality certification.

Surfer R2-05 runtime controls: [Decision](../../implementation/surfer-2026-10-27/execution/r2-05-controls-decisions.md), [Evidence](../../implementation/surfer-2026-10-27/execution/r2-05-controls-verification.json). AUGMENT existing DeepSeek transport/cause, account codec, PG safe transaction/locks and execution Port; retain gbrain/Lucas/KAG pins/licenses, no new dependency/runtime. New operator-only Closeout Port/adapter preserves grants/UNKNOWN/counters/VP history; runtime management writes remain denied. Verify drain ordering/failure, safe cause whitelist, same-name foreign peer denial, common Port contract, exact scope, pending VP and COMMIT loss. No new schema; no fresh model dispatch/production activation. Future semantic comparison remains separately versioned; existing oracle/scores unchanged.

Surfer R2-05 first live execution: [Result](../../implementation/surfer-2026-10-27/execution/r2-05-live-increment.md), [Evidence](../../implementation/surfer-2026-10-27/execution/r2-05-live-verification.json). Existing reviewed Source/Lucas/Vault/resolver/provider/account/journal adapters reused without changing the 871-file reviewed engine closure or lockfile. New explicit bounded runtime composition registered 24 Surfer calls alongside unchanged VP100 in the persistent authority; 7 attempts/6 responses/1 UNKNOWN, STOP and no retry. Exact root/registration disabled and temporary legacy link removed under quiescence; counters/grants preserved. No new OSS adoption. Offline confirmed-prefix comparison does not certify full semantic quality, learning, laptop performance, or whole M0/M1.

Surfer R2-05 semantic runner: [Decision](../../implementation/surfer-2026-10-27/execution/r2-05-runner-decisions.md), [Evidence](../../implementation/surfer-2026-10-27/execution/r2-05-runner-verification.json). AUGMENT existing Source/vault/provider/budget/account-authority and safe transaction/replay patterns; retain reviewed gbrain/lucas/KAG pins/licenses. Separate replaceable semantic journal Port and memory/PG adapters own workload table semantic_runs (migration145), never Boolean rule Experiment Store or account authority. No new upstream dependency/runtime. Verify 24-case fencing, independent-connection replay, UNKNOWN/no resend, checksum/approval negative, actual Source access revocation and exact rollback. Whole live baseline and all-account egress/billing certification remain pending; metadata/cost review is not authority issuance.

## 1. 목적

이 문서는 Shotgun Module Architecture에서 각 오픈소스와 표준이 관여할 영역과 역할을 정의한다.

이 배정은 **초기 아키텍처 기준선**이지 영구 채택 목록이 아니다. 개발 과정에서 license, security, maintenance, benchmark, API 안정성, Fork 비용과 Shotgun 계약 정합성에 따라 교체·축소·제외할 수 있다.

### VP 활성 경로의 재사용 경계

[ADR-172](../adr/ADR-172-vp-autonomous-knowledge-authority.md)의 VP Knowledge Ledger·Decision·Ask는 Shotgun의 SourceVersion/Evidence/접근 의미를 소유한다. 아래 Canonical·Approval 기준은 기존 승인형 경로에 한정한다. VP에서는 PostgreSQL 저장·Job·검색 Adapter와 기존 형식 변환기를 재사용하고, gbrain의 전체 Runtime/DB를 원장으로 도입하지 않는다. `garrytan/gbrain` Job·Graph, `ddsyasas/llm-wiki` 두 동작 UX, OpenKnowledge 활동·시각화는 `REFERENCE_ONLY`로 유지한다. `lucasastorian/llmwiki`에서 검증된 locator 추출 경계는 유지한다. 각 실제 코드 채택·추출은 Source Registry의 고정 commit·license·security·Contract 결과를 요구한다. DeepSeek는 현재 VP Decision Port의 일반 AI 구현이며, Jev는 API·품질·비용 검증이 가능해질 때까지 `DEFER`다.

## 2. 상태 분류

| 상태                   | 의미                                            |
| ---------------------- | ----------------------------------------------- |
| `REFERENCE`            | 설계·UX·테스트 패턴만 참고하며 런타임 의존 없음 |
| `EXTRACT`              | 일부 코드를 독립 package로 추출·개작 검토       |
| `ADAPTER_CANDIDATE`    | 공통 Port 뒤에 연결할 교체 가능한 구현          |
| `FOUNDATION_CANDIDATE` | 검증 후 기본 구현으로 채택 가능                 |
| `ADOPTED`              | license·security·benchmark Gate 통과            |
| `DEFERRED`             | 필요성이 확인될 때까지 도입 연기                |
| `REJECTED`             | 현재 구조와 중복·충돌이 커서 사용하지 않음      |

Stage 0~2 재검증 결과 PostgreSQL, Ajv, content-addressed storage pattern은 해당 범위에서
`ADOPTED`다. 다른 후보는 Stage별 Source Registry 결정과 Contract 검증을 통과하기 전까지
후보 또는 참고 상태를 유지한다.

## 3. 기존 4개 레퍼런스의 재배치

### 3.1 garrytan/gbrain

**기존 역할:** Shotgun 전체의 핵심 엔진  
**새 역할:** 여러 모듈의 최우선 Reference·Extract Candidate

| 관련 모듈            | 역할                                           | 상태        |
| -------------------- | ---------------------------------------------- | ----------- |
| Orchestration        | Minion Job, retry, timeout, lock recovery 패턴 | `REFERENCE` |
| Canonical Knowledge  | Page·Fact·Relation·Timeline 저장 계약 참고     | `EXTRACT`   |
| Projection           | Search·Graph·Timeline·Gap 읽기 패턴            | `EXTRACT`   |
| Knowledge Discovery  | Dream Cycle과 주기적 탐색 패턴                 | `REFERENCE` |
| Action / Integration | MCP operation contract 참고                    | `REFERENCE` |
| Migration / Recovery | PGLite·PostgreSQL migration과 recovery 패턴    | `REFERENCE` |

**경계**

- gbrain의 전체 Runtime과 데이터 모델을 Shotgun Kernel로 사용하지 않는다.
- gbrain 코드가 사용되더라도 해당 모듈 Adapter 또는 Fork Boundary 안에 둔다.
- Shotgun Claim·Fact 분리, Evidence, 승인, Conflict, History 계약이 우선한다.
- upstream patch를 최소화하고 재사용 가능 package 단위 추출을 우선한다.

### 3.2 lucasastorian/llmwiki

**역할:** 수집·변환·Evidence·검증 부품 공급원

| 관련 모듈        | 역할                                       | 상태        |
| ---------------- | ------------------------------------------ | ----------- |
| Transformation   | HTML cleaner, XLSX extractor               | `EXTRACT`   |
| Evidence         | Highlight·Annotation과 원문 위치 복귀 패턴 | `EXTRACT`   |
| Validation       | deterministic lint 패턴                    | `EXTRACT`   |
| Intake / Runtime | watcher event와 reconcile 패턴             | `REFERENCE` |
| UI               | 원문·사용자 메모·AI 결과 구분              | `REFERENCE` |

**경계**

- SQLite·FTS를 Shotgun Canonical 저장소로 사용하지 않는다.
- VaultFS 전체, MCP CRUD, Routine 등 중복 Runtime은 도입하지 않는다.
- filename 기반 Citation 대신 Stable Source ID와 EvidenceSpan을 사용한다.

### 3.3 ddsyasas/llm-wiki

**역할:** Product Workflow와 운영 UX 참고

| 관련 모듈       | 역할                  | 상태        |
| --------------- | --------------------- | ----------- |
| Intake UI       | Source 등록 흐름      | `REFERENCE` |
| Output UI       | Ask·Chat 흐름         | `REFERENCE` |
| AI Provider UI  | 모델·비용·설정 표시   | `REFERENCE` |
| Home / Activity | Action 중심 정보 계층 | `REFERENCE` |

**경계**

- 기존 backend, ingest/query/lint core, SQLite 저장소, LLM client와 CLI는 사용하지 않는다.
- UI를 가져오더라도 Shotgun typed API와 Module Capability를 기준으로 재구성한다.

### 3.4 Inkeep OpenKnowledge

**역할:** Human Cockpit, Graph, Diff, Editor UX 참고

| 관련 모듈     | 역할                                              | 상태        |
| ------------- | ------------------------------------------------- | ----------- |
| Review UI     | Agent Activity, changed-item grouping, Burst Diff | `REFERENCE` |
| Graph UI      | 2D Graph와 목록 fallback                          | `REFERENCE` |
| Editor        | Visual·Source 전환과 serialization 보존           | `REFERENCE` |
| Canonical UI  | Entity Vault template 개념                        | `REFERENCE` |
| Collaboration | Yjs CRDT 적용 가능성                              | `DEFERRED`  |

**경계**

- 공개 코드와 라이선스가 확인된 범위만 재사용한다.
- 전체 Runtime, Canonical Markdown/Yjs 저장, Git sharing과 중복 MCP는 도입하지 않는다.
- 접근성 있는 목록·표 fallback을 항상 유지한다.

## 4. 모듈별 OSS·표준 후보

### 4.1 Contracts·Connector Runtime

| 후보                                | 역할                                | 상태                   | 교체 경계                |
| ----------------------------------- | ----------------------------------- | ---------------------- | ------------------------ |
| JSON Schema / Ajv 8.20.0            | Payload와 Module Manifest 검증      | `ADOPTED`              | `SchemaRegistry` Adapter |
| OpenAPI                             | 동기 Query·Command HTTP 계약        | `FOUNDATION_CANDIDATE` | Transport Adapter        |
| AsyncAPI                            | Event·Queue 계약 문서화             | `ADAPTER_CANDIDATE`    | Event Transport          |
| CloudEvents                         | Event Envelope 의미와 상호운용 참고 | `REFERENCE`            | Message Envelope mapping |
| Protocol Buffers                    | gRPC·binary contract 후보           | `DEFERRED`             | Serializer Adapter       |
| pluggy 또는 언어별 plugin framework | In-process module registration      | `ADAPTER_CANDIDATE`    | Module Registry          |

### 4.2 Orchestration·Message Bus

| 후보                 | 역할                                 | 상태                   | 비고                                  |
| -------------------- | ------------------------------------ | ---------------------- | ------------------------------------- |
| gbrain Minion        | Job·retry·timeout·lock recovery 패턴 | `REFERENCE`            | Stage 6 전 Extract·Adapter PoC 재평가 |
| Temporal             | durable workflow·retry·timer·saga    | `ADAPTER_CANDIDATE`    | 장기 실행이 실제로 필요할 때          |
| NATS JetStream       | Event Bus·stream·consumer            | `ADAPTER_CANDIDATE`    | 독립 Worker 단계                      |
| Redis Streams        | 경량 Queue·stream                    | `ADAPTER_CANDIDATE`    | MVP 운영 단순성 비교                  |
| PostgreSQL job table | 초기 durable queue                   | `FOUNDATION_CANDIDATE` | 단일 DB MVP 후보                      |

초기 구현은 In-process Bus와 PostgreSQL Job Table을 우선 검토하고, 처리량·복구 요구가 확인되면 Temporal 또는 NATS 계열로 전환한다.

### 4.3 Intake·Original Asset

| 후보                              | 역할                                | 상태                |
| --------------------------------- | ----------------------------------- | ------------------- |
| fsspec                            | 파일·Object Store 추상화            | `REJECTED`          |
| MinIO 또는 S3-compatible API      | 원본 Asset 저장                     | `ADAPTER_CANDIDATE` |
| content-addressed storage pattern | Hash 기반 중복·무결성               | `ADOPTED`           |
| Apache Tika                       | MIME·metadata·범용 텍스트 추출      | `DEFERRED`          |
| Microsoft MarkItDown              | Office·웹 자료의 Markdown 변환 보조 | `ADAPTER_CANDIDATE` |

원본 보존은 변환 도구의 내부 저장 방식에 맡기지 않고 Shotgun Asset 계약이 소유한다.

### 4.4 Transformation

| 후보                  | 담당 형식·역할                                  | 상태                |
| --------------------- | ----------------------------------------------- | ------------------- |
| lucasastorian/llmwiki | HTML cleaner·XLSX extractor                     | `EXTRACT`           |
| Docling               | PDF·Office 구조와 layout 변환                   | `DEFERRED`          |
| Apache Tika           | 범용 형식 감지·metadata·텍스트 fallback         | `ADAPTER_CANDIDATE` |
| MarkItDown            | 경량 Markdown 변환                              | `ADAPTER_CANDIDATE` |
| PyMuPDF               | PDF text·page·bbox 처리                         | `ADAPTER_CANDIDATE` |
| pypdfium2             | NUL 수식 기호·분수·검증된 번호 목록 접두어 복구 | `AUGMENT`           |
| python-docx           | DOCX 구조 추출                                  | `ADAPTER_CANDIDATE` |
| python-pptx           | PPTX shape·text 추출                            | `ADAPTER_CANDIDATE` |
| openpyxl              | XLSX cell·formula·sheet 추출                    | `ADAPTER_CANDIDATE` |
| ffmpeg                | 오디오·영상 정규화                              | `DEFERRED`          |

하나의 범용 변환기를 강제하지 않는다. Format Adapter가 공통 `DocumentIR`과 `SourceMap`을 출력한다.

VP-04에서 고정된 pypdfium2 `5.11.0`은 pdfplumber가 NUL로 반환한 `<`·`>`, `=`,
괄호·콜론·숫자 중 중심 거리 2.5pt 이하, 상자 겹침 65% 이상인 일대일 기호와
텍스트·좌표가 일치하는 짧은 한 줄 수식, 분자·분모 glyph 행이 방정식 기준선과
정렬되는 분수 수식을 보완한다. 분수 접두어는 짧은 대문자 영문 또는 한글 수식 레이블만
허용한다. 문자는 복원 대상에서 제외한다. 분수는 PDFium에 실제 존재하는 글자와
pdfplumber 조각이 모두 일치할 때만 복원한다. pdfplumber만 문단 순서와
Page/BBox Selector를 만들며, 불확실한 수식은 기존 추출 결과 그대로 둔다. 상세 경계와 Golden
관찰은 [VP-04 수식 검증](../../implementation/vp-finance-pdf-flat-formula-verification-2026-10-01.md)에 기록했다.

Phase 1 Canonical 정책에 따라 Shotgun Assembly는 오디오·영상 파일 직접 분석, 자동 음성 전사와 영상 프레임·음성·장면 분석을 장기 범위에서도 제외한다. `ffmpeg`는 Shotgun 기본 구현 후보가 아니라 다른 Assembly 또는 향후 별도 정책 결정에 대비한 `DEFERRED` 후보로만 유지한다. 영상 URL은 접근 가능한 제목·설명·자막·스크립트를 텍스트로 확보하는 범위에서만 처리한다.

### 4.5 Evidence·Citation

| 후보                              | 역할                                 | 상태      |
| --------------------------------- | ------------------------------------ | --------- |
| W3C Web Annotation Data Model     | Annotation·Target·Selector 의미 모델 | `AUGMENT` |
| Text Position·Text Quote Selector | 텍스트 Evidence 위치 표현            | `ADOPTED` |
| lucas Highlight·Annotation        | 원문 복귀와 provenance 분리 패턴     | `AUGMENT` |
| JSON Pointer                      | 구조화 DocumentIR field 위치         | `ADOPTED` |

Shotgun은 텍스트 offset뿐 아니라 page, bbox, table cell, slide shape를 포함하는 자체 Evidence Selector 확장을 가진다. `audio time range`는 공통 Contract의 향후 확장 후보일 뿐 Shotgun Assembly에서는 활성화하지 않는다.

Stage 3에서는 W3C Selector의 start-inclusive/end-exclusive와 quote·prefix·suffix 의미를
적용하고, immutable SourceVersion·content hash·exact hash·origin·Unicode code-point unit을
Shotgun 계약으로 추가했다. lucas 전체 Runtime은 포함하지 않고 위치 탐색과 모호한 인용
비추측 동작만 Port 뒤에서 재구현했다.

### 4.6 AI Provider·Evaluation

| 후보              | 역할                                | 상태                   |
| ----------------- | ----------------------------------- | ---------------------- |
| LiteLLM           | GPT·Gemini·Claude 공통 Gateway 후보 | `ADAPTER_CANDIDATE`    |
| 공급자 공식 SDK   | Provider Adapter의 직접 구현        | `ADAPTER_CANDIDATE`    |
| Instructor        | structured output 보조              | `ADAPTER_CANDIDATE`    |
| Pydantic 또는 Zod | AI 결과 Schema 검증                 | `FOUNDATION_CANDIDATE` |
| Langfuse          | prompt·trace·cost·evaluation 관찰   | `ADAPTER_CANDIDATE`    |
| OpenTelemetry     | 공급자 중립 Trace·Metric            | `FOUNDATION_CANDIDATE` |

LiteLLM 사용 여부와 관계없이 Shotgun `AIProviderPort`가 상위 계약이며, 공급자 고유 응답은 Domain에 노출하지 않는다.

### 4.7 Candidate Generation

| 후보                                                                | 역할                                                                  | 상태                   |
| ------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------- |
| spaCy                                                               | 문장 분할·tokenization·기본 NER                                       | `ADAPTER_CANDIDATE`    |
| GLiNER                                                              | zero-shot entity extraction 보조                                      | `ADAPTER_CANDIDATE`    |
| dateparser 또는 Duckling                                            | 시간 표현 파싱                                                        | `ADAPTER_CANDIDATE`    |
| DeepKE                                                              | 관계·속성 추출 연구·benchmark                                         | `REFERENCE`            |
| GPT·Gemini·Claude                                                   | structured candidate extraction                                       | `FOUNDATION_CANDIDATE` |
| Korean complete-claim predicate and whitespace-only Evidence rebind | No matching standalone package; Shotgun Candidate Generation contract | `NO_RELEVANT_OSS`      |

보조 NLP 결과는 후보를 자동 확정하지 않고 LLM 결과와 별도 Provenance를 가진다.

VP-04의 v7/v8 단독 용어·수식·불완전한 한국어 절 제거와 정확한 원문 span 복구 결정은 [Stage 4 OSS Integration Review](../../implementation/stage-validations/stage-4-oss-integration-review.md#vp-04-direct-claim-shape-and-source-span-alignment-2026-10-01)와 [v8 전체 검증](../../implementation/stage-validations/stage-4-oss-integration-review.md#2026-10-02-direct-claim-v8-incomplete-korean-clause-guard)에 기록한다.

### 4.8 Validation

| 후보                            | 역할                        | 상태                   |
| ------------------------------- | --------------------------- | ---------------------- |
| JSON Schema validator           | payload·contract validation | `FOUNDATION_CANDIDATE` |
| Pydantic 또는 Zod               | runtime type validation     | `FOUNDATION_CANDIDATE` |
| lucas deterministic lint        | 구조·원문 정합성 검사 패턴  | `EXTRACT`              |
| Great Expectations 또는 Pandera | 표 데이터 검증 후보         | `ADAPTER_CANDIDATE`    |
| GPT·Gemini·Claude challenger    | 의미 정합성 교차 검토       | `ADAPTER_CANDIDATE`    |

결정적 검사와 AI 의미 검사를 분리하고, 단일 종합 신뢰도 점수로 승인하지 않는다.

### 4.9 Comparison·Conflict

| 후보                   | 역할                     | 상태                   |
| ---------------------- | ------------------------ | ---------------------- |
| RapidFuzz              | 문자열·alias 후보 비교   | `FOUNDATION_CANDIDATE` |
| sentence-transformers  | 의미 후보 검색·cluster   | `ADAPTER_CANDIDATE`    |
| cross-encoder reranker | 정밀 비교 후보           | `ADAPTER_CANDIDATE`    |
| GPT·Gemini·Claude      | 범위·양태·시간·충돌 설명 | `FOUNDATION_CANDIDATE` |

임베딩 유사도나 모델 다수결은 identity·Fact 판단을 자동 확정하지 않는다.

### 4.10 Impact Analysis·Semantic Graph

| 후보                          | 역할                            | 상태                |
| ----------------------------- | ------------------------------- | ------------------- |
| gbrain Graph·Timeline         | Domain pattern과 Query 참고     | `REFERENCE`         |
| NetworkX                      | 결정적 graph test oracle        | `ADOPTED`           |
| PostgreSQL typed review group | MVP typed graph 승인 원장       | `ADOPTED`           |
| Apache AGE                    | PostgreSQL graph extension 후보 | `ADAPTER_CANDIDATE` |
| Neo4j Community 또는 Memgraph | 전용 Graph DB benchmark         | `DEFERRED`          |

실제 영향 edge는 Canonical·Projection이 소유하며 AI가 자유 생성한 edge를 섞지 않는다.

Stage 9의 exact pin, validation-only NetworkX 경계와 gbrain·Cytoscape.js 결정은
[Stage 9 OSS Integration Review](../../implementation/stage-validations/stage-9-oss-integration-review.md)에
고정한다.

### 4.11 ChangeSet·Review·Editor

| 후보                  | 역할                                  | 상태                |
| --------------------- | ------------------------------------- | ------------------- |
| OpenKnowledge UX      | Activity·Burst Diff·Graph·editor 참고 | `REFERENCE`         |
| Tiptap / ProseMirror  | 구조화 editor                         | `ADAPTER_CANDIDATE` |
| Yjs                   | Draft ChangeSet 동시 편집             | `DEFERRED`          |
| diff-match-patch 계열 | text diff 보조                        | `ADAPTER_CANDIDATE` |
| Cytoscape.js          | 2D graph review UI                    | `DEFERRED`          |

Review 결과와 Canonical commit은 editor 내부 document state에 종속되지 않는다.

### 4.12 Canonical Knowledge

| 후보                             | 역할                                    | 상태                   |
| -------------------------------- | --------------------------------------- | ---------------------- |
| PostgreSQL                       | Fact·Claim·Entity·Relation·History 원장 | `ADOPTED`              |
| gbrain Fact·Relation·Timeline    | Schema·operation 참고와 코드 추출 후보  | `EXTRACT`              |
| SQLAlchemy 또는 언어별 ORM       | persistence Adapter                     | `ADAPTER_CANDIDATE`    |
| Alembic 또는 동등 migration tool | schema migration                        | `ADAPTER_CANDIDATE`    |
| Transactional Outbox pattern     | commit·event 원자성                     | `FOUNDATION_CANDIDATE` |

Canonical write는 이 모듈만 수행하며 다른 OSS의 내부 DB를 공식 원장으로 사용하지 않는다.

### 4.13 Projection·Search

| 후보                         | 역할                        | 상태        |
| ---------------------------- | --------------------------- | ----------- |
| PostgreSQL FTS·pg_trgm       | 정확·부분 문자열 검색 MVP   | `ADOPTED`   |
| pgvector                     | 단일 DB semantic search MVP | `DEFERRED`  |
| OpenSearch                   | 대규모 hybrid search        | `DEFERRED`  |
| Qdrant                       | 독립 vector store benchmark | `DEFERRED`  |
| Apache AGE                   | graph projection 후보       | `DEFERRED`  |
| gbrain Search·Graph·Timeline | Query·projection 참고       | `REFERENCE` |

처음에는 PostgreSQL 중심 Projection을 우선하고 규모와 품질 요구가 확인될 때 별도 제품을 도입한다.

### 4.14 Knowledge Discovery

| 후보                   | 역할                      | 상태                   |
| ---------------------- | ------------------------- | ---------------------- |
| gbrain Dream Cycle     | 주기적 Gap·연결 탐색 패턴 | `REFERENCE`            |
| NetworkX               | pattern·neighborhood 탐색 | `FOUNDATION_CANDIDATE` |
| GPT·Gemini·Claude      | Gap·새 관계·추세 후보     | `FOUNDATION_CANDIDATE` |
| Langfuse·OpenTelemetry | 비용·품질·재귀 추적       | `ADAPTER_CANDIDATE`    |

Discovery 결과는 항상 `DERIVED_INFERENCE` 후보로 Phase 3에 재진입한다.

### 4.15 Output Generation

| 후보                             | 역할                     | 상태                |
| -------------------------------- | ------------------------ | ------------------- |
| Jinja2 또는 동등 template engine | 구조화 문서 template     | `ADAPTER_CANDIDATE` |
| Pandoc                           | Markdown·HTML·DOCX 변환  | `ADAPTER_CANDIDATE` |
| WeasyPrint                       | HTML 기반 PDF 생성       | `ADAPTER_CANDIDATE` |
| python-pptx                      | 프레젠테이션 출력        | `ADAPTER_CANDIDATE` |
| openpyxl                         | 스프레드시트 출력        | `ADAPTER_CANDIDATE` |
| Mermaid                          | 아키텍처·흐름 다이어그램 | `ADAPTER_CANDIDATE` |

생성 도구는 표현 계층을 담당하며 Canonical Fact를 수정하지 않는다.

### 4.16 Risk·Policy

| 후보              | 역할                        | 상태                   |
| ----------------- | --------------------------- | ---------------------- |
| Open Policy Agent | 정책 규칙 평가              | `DEFERRED`             |
| Casbin            | RBAC·ABAC 정책 후보         | `DEFERRED`             |
| OpenFGA           | 관계 기반 접근 제어 후보    | `DEFERRED`             |
| JSON Schema       | Action parameter validation | `FOUNDATION_CANDIDATE` |

MVP는 코드 기반 결정적 Policy Engine으로 시작할 수 있으며, 정책 규모가 커질 때 OPA·Casbin·OpenFGA를 비교한다.

### 4.17 Action Execution·Connector

| 후보                 | 역할                                    | 상태                   |
| -------------------- | --------------------------------------- | ---------------------- |
| MCP SDK              | Tool·Resource 상호운용                  | `DEFERRED`             |
| Temporal             | 장기 Action·retry·compensation          | `DEFERRED`             |
| 공급자 공식 SDK      | Gmail·Calendar·Notion·GitHub 등 Adapter | `DEFERRED`             |
| Transactional Outbox | 실행 요청·Audit event 일관성            | `FOUNDATION_CANDIDATE` |

각 Connector는 `validate → preview → preflight → execute → verify → compensate` 계약을 구현한다.

### 4.18 Feedback·Reentry

| 후보                   | 역할                     | 상태                   |
| ---------------------- | ------------------------ | ---------------------- |
| Event Sourcing pattern | 수정·피드백 이력         | `REFERENCE`            |
| Transactional Outbox   | 재진입 Event 전달        | `FOUNDATION_CANDIDATE` |
| JSON Schema            | Feedback type validation | `FOUNDATION_CANDIDATE` |

표현 수정, 사실 수정, Directive 의도, 새 자료, Action 결과를 서로 다른 Event로 분리한다.

### 4.19 Observability·Audit

| 후보          | 역할                             | 상태                   |
| ------------- | -------------------------------- | ---------------------- |
| OpenTelemetry | Trace·Metric·Log 공통 Context    | `FOUNDATION_CANDIDATE` |
| Prometheus    | Metric 수집                      | `ADAPTER_CANDIDATE`    |
| Grafana       | Dashboard                        | `ADAPTER_CANDIDATE`    |
| Loki          | Log backend                      | `DEFERRED`             |
| Langfuse      | LLM trace·prompt·cost·evaluation | `ADAPTER_CANDIDATE`    |

Audit 원장은 일반 로그와 분리하고 사용자 승인·Canonical commit·Action 실행을 불변 기록한다.

### 4.20 Web UI

| 후보             | 역할                                | 상태                |
| ---------------- | ----------------------------------- | ------------------- |
| ddsyasas UX      | Intake·Ask·비용·설정·Home hierarchy | `REFERENCE`         |
| OpenKnowledge UX | Cockpit·Graph·Activity·Diff         | `REFERENCE`         |
| React / Next.js  | Web application 후보                | `ADAPTER_CANDIDATE` |
| TanStack Query   | API state·cache                     | `ADAPTER_CANDIDATE` |
| Cytoscape.js     | Graph UI                            | `ADOPTED`           |
| Tiptap           | Review editor                       | `ADAPTER_CANDIDATE` |

UI framework는 Domain Module 계약에 영향을 주지 않는다.

## 5. OSS Source Registry와 추적성

### Stage 5 확정 결정

- `diff@9.0.0`을 `TextDiffPort` 뒤의 `ADOPTED` Adapter로 사용한다.
- OpenKnowledge는 GPL-3.0-or-later이므로 Activity·changed-item grouping·Burst Diff의 UX
  패턴만 `REFERENCE`로 독립 구현한다.
- ddsyasas는 Action 중심 Review 진입 계층만 `REFERENCE`로 사용한다.
- `diff-match-patch@1.0.5`는 jsdiff와 중복되고 release가 오래되어 `REJECTED`다.
- `Tiptap@3.28.0`과 `Yjs@13.6.31`은 rich·collaborative editing 요구가 없는 MVP에서
  `DEFERRED`다.
- Review UI 상태는 Approval을 대체하지 않으며 Canonical commit은 Stage 6만 수행한다.

### Stage 6 확정 결정

- Compose에 digest로 고정한 PostgreSQL 16.15 runtime을 Canonical transaction, project row
  lock, append-only History와 Transactional Outbox 저장소로 `ADOPTED`한다.
- gbrain의 Page·Fact·Timeline·migration·recovery는 `REFERENCE`로 사용하되 gbrain runtime과
  DB를 Shotgun Canonical 원장으로 사용하지 않는다.
- `Claim`은 `Fact`로 자동 승격하지 않으며 승인 Manifest와 Snapshot precondition을 Shotgun이
  소유한다.
- pg-boss 12.26.0과 Graphile Worker 0.17.3은 범용 worker가 필요한 시점까지 `DEFERRED`한다.
- node-pg-migrate 8.0.4, Drizzle ORM 0.45.2, Kysely 0.29.3은 현재의 작은 명시적 SQL보다
  운영 복잡도가 커서 `DEFERRED`한다.
- 세부 Mapping·Gap과 교체 경계는
  [Stage 6 OSS Integration Review](../../implementation/stage-validations/stage-6-oss-integration-review.md)에
  고정한다.

후보의 실제 채택은 저장소 URL, pin 기준, 라이선스·보안 검토 상태를 기록한 뒤 진행한다. 아래 값은 문서 작성 시점의 탐색 기준이며, `version/commit`은 채택 PR에서 재검증하고 lockfile·SBOM에 고정한다.

Stage 0~3의 재검증된 exact pin과 결정은
[`oss-source-registry.json`](../../implementation/oss-source-registry.json)을 기준으로 한다.

| 후보                  | 공식 저장소·규격                                              | Version / Commit baseline                                    | 라이선스 검토                      | 현재 상태              |
| --------------------- | ------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------- | ---------------------- |
| garrytan/gbrain       | https://github.com/garrytan/gbrain                            | `a25209bbb2bacf1b88e06fd5282b27f1bf4a3e7a`                   | MIT 확인                           | `REFERENCE`            |
| lucasastorian/llmwiki | https://github.com/lucasastorian/llmwiki                      | `ad626a3d81be1480e35ef4e94234de8dbb27a61e`                   | Apache-2.0 확인                    | `EXTRACT`              |
| ddsyasas/llm-wiki     | https://github.com/ddsyasas/llm-wiki                          | `e8dd69ebba0dc7c395c1b8217bb1c30c14e8c84c`                   | MIT 확인                           | `REFERENCE`            |
| Inkeep OpenKnowledge  | https://github.com/inkeep/open-knowledge                      | `f2834c237639e2cff603817ed88182b33f83cf91`                   | GPL-3.0-or-later 확인, 패턴 참고만 | `REFERENCE`            |
| NetworkX              | https://github.com/networkx/networkx                          | `3.6.1` / `7530809bfa1ea7ed6fdf918a4d1431488953cb1f`         | BSD-3-Clause 확인                  | `ADOPTED`              |
| W3C Web Annotation    | https://www.w3.org/TR/2017/REC-annotation-model-20170223/     | Recommendation `2017-02-23`                                  | W3C-20150513 확인                  | `AUGMENT`              |
| JSON Pointer          | https://www.rfc-editor.org/rfc/rfc6901                        | RFC 6901                                                     | IETF Trust 확인                    | `ADOPTED`              |
| JSON Schema           | https://github.com/json-schema-org/json-schema-spec           | 구현 선택 시 draft와 validator pin                           | 대기                               | `FOUNDATION_CANDIDATE` |
| OpenAPI               | https://github.com/OAI/OpenAPI-Specification                  | 구현 선택 시 spec version pin                                | 대기                               | `FOUNDATION_CANDIDATE` |
| AsyncAPI              | https://github.com/asyncapi/spec                              | 구현 선택 시 spec version pin                                | 대기                               | `ADAPTER_CANDIDATE`    |
| CloudEvents           | https://github.com/cloudevents/spec                           | mapping 검증 시 spec version pin                             | 대기                               | `REFERENCE`            |
| Temporal              | https://github.com/temporalio/temporal                        | benchmark 시 release pin                                     | 대기                               | `ADAPTER_CANDIDATE`    |
| NATS JetStream        | https://github.com/nats-io/nats-server                        | benchmark 시 release pin                                     | 대기                               | `ADAPTER_CANDIDATE`    |
| Redis Streams         | https://github.com/redis/redis                                | benchmark 시 release pin                                     | 대기                               | `ADAPTER_CANDIDATE`    |
| Docling               | https://github.com/docling-project/docling                    | `v2.130.0` / `92fc74c36bbd20db9838d7665d38900e5c958319`; MIT | MIT 확인                           | `DEFERRED`             |
| Apache Tika           | https://github.com/apache/tika                                | golden corpus 평가 시 release pin                            | 대기                               | `ADAPTER_CANDIDATE`    |
| MarkItDown            | https://github.com/microsoft/markitdown                       | golden corpus 평가 시 commit pin                             | 대기                               | `ADAPTER_CANDIDATE`    |
| ffmpeg                | https://github.com/FFmpeg/FFmpeg                              | Shotgun Assembly에서는 pin하지 않음                          | 범위 재결정 전 대기                | `DEFERRED`             |
| LiteLLM               | https://github.com/BerriAI/litellm                            | provider benchmark 시 release pin                            | 대기                               | `ADAPTER_CANDIDATE`    |
| Langfuse              | https://github.com/langfuse/langfuse                          | observability 평가 시 release pin                            | 대기                               | `ADAPTER_CANDIDATE`    |
| OpenTelemetry         | https://github.com/open-telemetry/opentelemetry-specification | SDK 언어 결정 후 pin                                         | 대기                               | `FOUNDATION_CANDIDATE` |
| pgvector              | https://github.com/pgvector/pgvector                          | PostgreSQL version과 함께 pin                                | 대기                               | `ADAPTER_CANDIDATE`    |
| Apache AGE            | https://github.com/apache/age                                 | graph benchmark 시 release pin                               | 대기                               | `ADAPTER_CANDIDATE`    |
| Open Policy Agent     | https://github.com/open-policy-agent/opa                      | `v1.18.2` / `e695c9ef8edb0f8b9f13d014d7bc8a7fbcc57297`       | Apache-2.0 확인                    | `DEFERRED`             |
| Casbin                | https://github.com/apache/casbin-node-casbin                  | `v5.51.1` / `2d90c7d8c3b522415605cf3d25481e763e73381e`       | Apache-2.0 확인                    | `DEFERRED`             |
| OpenFGA               | https://github.com/openfga/openfga                            | `v1.18.1` / `69efbd95b3d44afb2e2567d485dcc792c7d79e3f`       | Apache-2.0 확인                    | `DEFERRED`             |
| MCP SDK·Specification | https://github.com/modelcontextprotocol/typescript-sdk        | `v1.29.0` / `e12cbd7078db388152f6e839abdbe09ba01f3f32`       | Apache-2.0·MIT 확인                | `DEFERRED`             |
| Temporal TypeScript   | https://github.com/temporalio/sdk-typescript                  | `v1.20.3` / `ae823d7f9dd513f3b90aeba8c66854c59c39a359`       | MIT 확인                           | `DEFERRED`             |
| Octokit.js            | https://github.com/octokit/octokit.js                         | `v5.0.5` / `45c56ffaa6d1799dd4ebaf83f06a8fc64fc39c49`        | MIT 확인                           | `DEFERRED`             |
| Tiptap                | https://github.com/ueberdosis/tiptap                          | Review UI prototype 시 release pin                           | 대기                               | `ADAPTER_CANDIDATE`    |
| Yjs                   | https://github.com/yjs/yjs                                    | 협업 기능 승인 후 pin                                        | 대기                               | `DEFERRED`             |
| Cytoscape.js          | https://github.com/cytoscape/cytoscape.js                     | `3.34.0` / `22716bfb75834b56fa6679648b0abb06f4ae691c`        | MIT 확인                           | `ADOPTED`              |
| Apache AGE            | https://github.com/apache/age                                 | `6876abcab0a3281eb65a7e2a91238e0b5abfdea7`                   | Apache-2.0 확인                    | `DEFERRED`             |
| OpenSearch            | https://github.com/opensearch-project/OpenSearch              | `1d71f7b405359d277e9d365bb0d206acce8e559b`                   | Apache-2.0 확인                    | `DEFERRED`             |
| Qdrant                | https://github.com/qdrant/qdrant                              | `44ad62f8cd69642be5afa6441612525e24a0d063`                   | Apache-2.0 확인                    | `DEFERRED`             |

### Stage 10 확정 결정

- `cytoscape@3.34.0`을 Compiled Truth 2D 화면 Adapter로 `ADOPTED`한다. 브라우저에는
  승인된 Projection의 ID·label·시간 상태·Typed Edge만 전달하고 원문이나 비밀값은 전달하지 않는다.
- gbrain Dream Cycle의 순서가 있는 phase, dry-run, bounded drain과 Graph direction filter는
  `REFERENCE`로 사용한다. gbrain runtime·DB·생성 결과를 Shotgun Canonical에 직접 연결하지 않는다.
- PostgreSQL 16의 Shotgun 소유 Projection 표를 MVP 저장소로 유지한다.
- pgvector·Apache AGE·OpenSearch·Qdrant는 대표 데이터의 검색 품질·지연·규모 한계가 측정되기
  전까지 `DEFERRED`다.
- OpenKnowledge의 2D Graph UX는 `REFERENCE`지만 GPL 코드는 포함하지 않는다.

### Stage 11 확정 결정

- gbrain의 contract-first operation 정의, mutating/write scope, remote default-deny와
  side-effect adversarial test를 `REFERENCE_ONLY`로 재사용한다. gbrain MCP runtime·DB·operation을
  Shotgun 실행 권한으로 사용하지 않는다.
- Compose에 digest로 고정한 PostgreSQL 16.15 runtime을 Action 상태, 원자적 실행 claim,
  불변 Approval과 append-only Audit 저장소로 `ADOPTED`한다.
- R0~R4는 다섯 operation mapping과 restricted·compensation 하한만 필요한 MVP이므로
  `stage11.action-risk.v1` 결정적 코드 정책을 사용한다. OPA v1.18.2와 Casbin v5.51.1은
  정책 규모 또는 다중 서비스 요구가 확인될 때까지 `DEFERRED`다.
- OpenFGA v1.18.1은 단일 소유자 MVP에 관계 기반 권한 요구가 없어 `DEFERRED`다.
- MCP TypeScript SDK v1.29.0과 Octokit.js v5.0.5는 실제 Provider·권한 Scope가 승인될 때
  `ActionConnectorPort` Adapter로 재평가한다. 현재는 token·network·외부 write를 활성화하지 않는다.
- Temporal TypeScript SDK v1.20.3은 timer·multi-day wait·saga 요구가 없어 `DEFERRED`다.
- Stage 11 실행 Adapter는 비밀값을 내부 private field로 격리한 Fake Draft Connector다.
  실제 Provider Adapter는 같은 Preflight·idempotency·Verify·`OUTCOME_UNKNOWN` Contract Test를
  통과하기 전 활성화할 수 없다.

### Stage 12 확정 결정

- lucas `ad626a3d`의 Highlight locator 경계를 Apache-2.0 고지와 함께
  `@shotgun/lucas-text-locator@1.0.0`으로 `EXTRACT`한다. SQLite·VaultFS·MCP·Watcher는 제외한다.
- `diff@9.0.0`은 기본 `ADOPTED` Adapter로 유지하되 `SimpleTextDiffAdapter` 교체 시험을
  통과했다. Comparison·Review Domain Module 변경은 없다.
- gbrain은 Document Review의 필수 Capability가 아니므로 Runtime·DB를 설치하지 않는다.
  Research Assistant의 read-only Brain 상호운용 요구가 확인되면 Query/Projection Port 뒤에서
  재평가한다.
- ddsyasas의 action 중심 진입·busy 상태와 OpenKnowledge의 activity·diff·evidence grouping은
  `documentReviewUxMockContract@1.0.0`으로만 사용한다. Backend와 GPL 코드는 포함하지 않는다.
- Package version, 호환 범위, migration, 기능 축소와 rollback은
  [Stage 12 Compatibility Guide](../../implementation/stage-12-module-compatibility-and-migration.md)에
  고정한다.

### Stage 12.1 Durability Recovery 확정 결정

- Compose에 digest로 고정한 PostgreSQL 16.15 image의 `pg_dump`·`pg_restore`를 Backup Database Adapter로 `ADOPT`한다. Shotgun이 Asset·Contract·Integrity Manifest와 clean-restore 정책을 계속 소유한다.
- gbrain의 migration·recovery·idempotency 패턴은 `REFERENCE_ONLY`로 유지하고 gbrain Runtime·DB를 Outbox나 Projection 권위 저장소로 도입하지 않는다.
- pgBackRest 2.58.0, WAL-G 3.0.8, Barman 3.19.1은 PITR·WAL archive·외부 저장소·다중 Server DR 요구가 승인될 때까지 `DEFER`한다.
- Canonical Outbox 복구는 Stage 6 Repository Port를, Search와 Compiled Truth 재생성은 Stage 7·10 Module Contract를 재사용한다. 외부 도구의 ID·Schema·Metadata를 Canonical Contract로 노출하지 않는다.
- Backup Restore는 기존 Database를 덮어쓰지 않고 새 빈 Database와 빈 Asset Root에서만 수행한다. Projection은 권위 Backup이 아니라 Canonical에서 재생성 가능한 파생 상태다.
- 상세 결정과 검증은 [ADR-097](../adr/ADR-097-stage-12-1-outbox-projection-clean-restore.md)과 [Stage 12.1 Durability Recovery OSS Review](../../implementation/stage-validations/stage-12-1-durability-recovery-oss-review.md)에 고정한다.

### 5.1 채택 시 필수 기록

각 후보를 `ADOPTED` 또는 `FOUNDATION` 구현으로 승격하는 PR에는 다음을 포함한다.

- 공식 repository URL과 upstream owner
- 정확한 package version·tag·commit SHA
- license identifier, LICENSE file과 배포 방식 검토 결과
- 알려진 보안 이슈와 dependency scan 결과
- 마지막 release·commit·maintainer activity
- Shotgun Port와 Adapter 경계
- golden corpus·성능·비용 benchmark
- fork·patch 목록과 upstream 동기화 전략
- 교체·rollback·data migration 계획

## 6. 채택 우선순위

### Tier 1 — 먼저 구현하거나 검증

- JSON Schema
- In-memory Connector Runtime
- PostgreSQL
- Transactional Outbox
- OpenTelemetry
- GPT·Gemini·Claude Provider Adapter
- format별 독립 Transformation Adapter
- EvidenceSpan과 W3C Selector 참고 모델
- NetworkX 기반 Graph test oracle

### Tier 2 — Vertical Slice 이후 benchmark

- LiteLLM
- Docling·Tika·MarkItDown 비교
- pgvector
- Langfuse
- Tiptap·Cytoscape.js
- OPA·Casbin
- Redis Streams·NATS JetStream

### Tier 3 — 실제 확장 필요 시

- Temporal
- OpenSearch
- Qdrant
- Apache AGE 또는 전용 Graph DB
- Yjs
- 독립 서비스 배포

## 7. 교체 규칙

오픈소스 교체는 다음을 유지해야 한다.

- 동일 Port와 Capability
- Message·Payload schema 호환
- Provenance와 Audit
- Idempotency
- Security Context
- Canonical·Evidence 의미
- Golden corpus 품질 기준
- Migration·Rollback 계획

교체 결과가 기존 결과 의미를 바꾸면 단순 dependency update가 아니라 ADR과 Analysis Revision을 만든다.

## 8. 개발 중 변경 절차

1. 새 후보 또는 교체 필요성 기록
2. License·Security·Maintenance Gate
3. 작은 Adapter prototype
4. Golden corpus와 Failure test
5. 비용·지연·품질 benchmark
6. 기존 후보와 비교
7. ADR 상태 변경
8. Migration·Fallback 계획
9. Assembly에서 점진 활성화
10. 운영 결과를 구현 검증 문서에 기록

## 9. 확정하지 않은 사항

- 주 언어·Framework
- Monorepo 도구
- Queue·Workflow 제품
- 검색·Graph 전용 제품 도입 시점
- LiteLLM 사용 여부
- Editor framework
- Policy engine
- Object storage
- 독립 서비스 경계

이 항목들은 Module Port와 Contract를 먼저 구현한 뒤 benchmark로 결정한다.

## 10. VP 자동 지식 원장 추가 결정 (2026-09-25)

`vp.knowledge-ledger`의 검증된 직접 주장 기록은 Shotgun의 SourceVersion·EvidenceSpan·Project 접근 범위·T3 초기화 경계에 묶인다. [VP 구현계획](../../implementation/vp-vampire-implementation-plan.md)의 기존 검토를 출발점으로 `garrytan/gbrain` (`a25209bbb2bacf1b88e06fd5282b27f1bf4a3e7a`, MIT)을 `REFERENCE_ONLY`로 둔다. gbrain의 Fact/Graph 저장 의미와 DB를 이 경계의 권위로 채택하면 기존 Evidence·권한·초기화 계약을 그대로 지킬 수 없어 VP 원장은 PostgreSQL Adapter로 직접 구현한다. 현재 재사용하는 PostgreSQL은 기존 채택 인프라이며 새 OSS Runtime은 추가하지 않았다.

첫 Adapter는 `VPKnowledgeLedgerPort` 뒤에서 Stage 4의 `READY` 직접 후보와 정확한 변환 revision을 검증한다. 문자열이 완전히 같은 경우에는 결정적 관계를 만들고 각 Source의 근거를 보존한다. 의미 비교·충돌은 기존 DeepSeek AI Provider Adapter를 `DecisionProviderPort` 뒤에서 임시 재사용하며, Jev는 `DEFER`다. Migration 113–114는 새 원장과 프로젝트 초기화 owner를 추가한다. 롤백은 VP 관계 작업자 중지와 Shadow Ledger 보존으로 시작하며, 프로젝트의 활성 Ask 권위 전환 전까지 기존 Canonical 데이터는 변경하지 않는다.

`DecisionProviderPort`의 Jev PoC는 [TypeSafe 공식 API](https://docs.typesafe.ai/introduction/quickstart) 요청 형식을 `REFERENCE_ONLY`로 사용한다. 후보 SDK [`typesafe-sdk-js@v0.6.0`](https://github.com/typesafe-ai/typesafe-sdk-js/releases/tag/v0.6.0), commit `66880cc`, MIT는 이번 PoC에서 `DEFER`한다. SDK의 provider/runtime 타입을 Shotgun 계약으로 끌어오지 않고 작은 HTTP Adapter로 모델 pin·응답 검증·egress 차단을 먼저 검증한다. SDK 통합 여부는 live API·Golden Corpus·보안/maintenance 평가 후 결정한다. 지금은 자격 증명이 없어 실제 Jev 결과나 비용·지연을 측정하지 않았으며 생산 경로에 연결하지 않는다. 실패/불확실성은 `UNRESOLVED` 또는 일반 AI Port로 넘기는 계약 테스트만 통과했다. PoC 롤백은 Adapter 미구성과 기존 Shadow Ledger 유지다.

2026-09-26 임시 대체 결정은 신규 OSS 채택이 아닌 **기존 DeepSeek 연결 재사용(`AUGMENT`)**이다. 기존 Project AI resolver, Vault, DeepSeek HTTP Adapter와 현재 Project에 고정된 모델을 사용한다. VP Port와 Shadow Ledger 작업자는 제공자 유형·자격 증명을 직접 소유하지 않는다. Jev Adapter는 구성하지 않는다. 합성 문장 5쌍의 실 API 분류와 격리 PostgreSQL의 작업자→결정 영수증·관계 기록은 통과했다. 품질 Golden Corpus·대규모 비용 benchmark·Adapter 교체 검증은 미완료이며 활성 Ask 권위 전환의 Gate로 남긴다. 전환 전 롤백은 VP 관계 작업자 중지, 작업·영수증·관계 이력 보존, 기존 Ask 경로 유지다.

2026-09-29 VP Ask 전환은 기존 PostgreSQL FTS·`pg_trgm` 검색을 `AUGMENT`하고, gbrain Search/Graph는 검증 패턴만 `REFERENCE_ONLY`로 유지한다. `AskKnowledgeEvidenceSearchPort`는 교체 가능한 경계다. `AUTO_PROJECT_KNOWLEDGE`는 VP 현재 주장과 현재 관계에서 얻은 Evidence만 사용하고 raw Evidence 전체 검색으로 대체하지 않는다. Ask는 SourceVersion·Evidence 접근/민감도·활성 버전을 재검증하며, 최신 활성 버전의 Stage 3 인덱싱과 Candidate 검증·원장 기록이 끝나지 않았으면 질문을 대기시킨다. AnswerRun 시도에는 VP epoch, 접근 가능한 최신 SourceVersion 집합의 watermark, 인용 Evidence를 고정한다. 컨텍스트 확인과 답변 게시 직전 스냅샷을 재검증하고, epoch가 바뀌면 답변을 게시하지 않는다. 검증은 PostgreSQL 격리 DB의 VP 검색·원장 테스트와 Ask 소스 버전 대기·고정·오래된 스냅샷 게시 거부 테스트로 수행했다. Migration 121은 기존 AnswerRun 이력을 보존하는 nullable 감사 열만 추가한다. 새 OSS 의존성은 없다. 롤백은 VP Ask 실행 코드 이전으로 복구하는 방식이며, Migration 121 열은 보존한다. 대규모 검색 품질·비용 benchmark와 실제 설치 제품 E2E는 VP 완료 Gate에 남는다.

2026-10-01 stale AnswerRun 복구는 `garrytan/gbrain` Job/Attempt 패턴을 `REFERENCE_ONLY`로 재검토했지만, gbrain Runtime·DB는 Shotgun의 AnswerRun·VP snapshot 계약과 맞지 않아 도입하지 않는다. `ddsyasas/llm-wiki`는 기존과 같이 Ask UX만 `REFERENCE_ONLY`다. Shotgun은 기존 `AskAnswerExecutionRepositoryPort`의 영속 `CURRENT_POLICY` retry를 써서, provider 결과는 알았지만 게시 직전 VP snapshot이 바뀐 최초 시도에 한해 현재 snapshot으로 한 번만 재실행한다. `OUTCOME_UNKNOWN`은 재시도하지 않는다. 이 상호작용에 해당하는 외부 Runtime/Package는 없어 `NO_RELEVANT_OSS`로 결정했다. 추가 egress·DB migration은 없고, unit·PostgreSQL adapter·실제 PDF DeepSeek E2E를 검증한다. 되돌릴 때는 제한된 자동 재시도 분기만 제거하고 awaited completion, typed stale failure, stale 답변 게시 거부는 유지한다.

VP 수정 자료 투입은 이미 채택한 Shotgun `Source`·`SourceVersion`·Stage 3 Adapter를 `AUGMENT`한다. 외부 Runtime을 추가하지 않는다. gbrain의 Fact/Timeline과 lucas의 Evidence 패턴은 위 결정대로 참고·추출 경계에 두며, 프로젝트/보안 범위가 고정된 기존 Source의 버전 번호와 원본 계보는 Shotgun이 계속 소유한다. 새 버전 투입은 현재 Source의 보안 메타데이터 일치를 검사하고, 다른 프로젝트 Source ID는 거부한다. 되돌리기는 새 투입 UI를 비활성화하고 과거 SourceVersion을 보존하는 방식이며, 이미 생성된 버전을 삭제하지 않는다. 격리 PostgreSQL 브라우저 여정에서 파일 투입→인용 답변→수정 파일 투입→새 버전 인용 및 프로젝트 간 갱신 거부를 검증했다. DeepSeek 판단을 포함한 전체 제품 인수와 증분/전체 재생성 동등성은 아직 Gate에 남는다.

2026-09-26 단일 지식 공간 결정은 새 VP에서 Project를 사용자 제품 범위로 노출하지 않는 변경이다. 사용자는 과거 자료·원본·대화·지식·프로젝트 설정의 이관을 요구하지 않으며 빈 공간에서 시작한다. gbrain Search/Graph와 ddsyasas의 단순 Intake/Ask UX는 각각 `REFERENCE_ONLY`이며, PostgreSQL Source/Evidence/Ask Port는 `AUGMENT`한다. OSS 내부 namespace/DB는 공통 지식 권위로 채택하지 않는다. Shotgun이 내부 저장·인가 키 하나를 자동 생성하고, 빈 저장소에서 투입·질문·인용·관계가 작동하는 Golden Corpus·보안 음성 테스트를 통과해야 한다. DeepSeek 자격 증명은 새 공간에 별도로 구성한다. 롤백은 새 실행 대상을 중지하고 이전 실행 설정으로 복귀하는 방식이며, 과거 자료를 새 지식 공간에 혼합하지 않는다.

2026-09-30 방향성 관계 분류는 ADR-172의 Shotgun 소유 `SUPPORTS` 의미를 구현한다. `garrytan/gbrain`의 기존 고정 기준 `a25209bbb2bacf1b88e06fd5282b27f1bf4a3e7a` (MIT)는 Fact/Relation 저장 구조와 Graph 동작 참고에 한정해 `REFERENCE_ONLY`다. gbrain runtime/schema를 반입하면 SourceVersion·Evidence 및 relation orientation의 Shotgun 계약과 결합되므로 채택하지 않는다. PostgreSQL은 기존 `ADOPT` 인프라를 VP relation adapter 뒤에서 사용하고, `pg_trgm`은 후보 순위에만 `AUGMENT`로 남긴다. 이 관계 분류·방향 계약 자체에는 재사용할 외부 OSS 구현이 없어 `NO_RELEVANT_OSS`로 기록한다. 기존 DeepSeek DecisionProvider Adapter를 재사용해 새 의존성·provider egress 범위를 늘리지 않았다. `DecisionProviderPort`와 PostgreSQL Adapter를 교체 경계로 유지하며 migration 125는 방향 불변 조건을 적용한다. 격리 PostgreSQL recovery test는 방향이 있는 SUPPORTS 판단을 재시작 뒤 한 번만 저장하고 Ask가 연결된 사례 Evidence를 찾는 것을 확인한다. 전체 Golden Corpus·adapter replacement·최종 VP-10 Gate는 아직 열려 있다.

## 11. VP-07 로컬 Runtime 재기동

Shotgun 로컬 Runtime은 기존 canonical launcher identity 소유권을 유지하기 위해 Node.js `child_process.fork` IPC를 사용한다. Node core는 추가 OSS package가 아닌 기존 Node runtime 표준 API이며, 프로세스 실행·재기동은 `launch-local.ts`가 독점한다. Node runtime은 로컬 검증 시 `v24.15.0`이었다.

| 후보                                                                | 범위                                                                   | 결정                                                                                                                     |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Node.js `child_process.fork`                                        | Shotgun launcher와 replaceable app child 사이의 IPC/readiness/shutdown | 기존 runtime 표준 API, dependency 없음                                                                                   |
| PM2 `v7.0.4` (`cd6b1b4c592117212d7349d6932288613f336c15`, AGPL-3.0) | 외부 daemon 기반 process supervision                                   | `REJECTED`: 별도 process identity authority와 배포 copyleft 검토를 추가하며 Windows startup hook에 외부 package가 필요함 |
| gbrain Minion (`a25209bbb2bacf1b88e06fd5282b27f1bf4a3e7a`, MIT)     | Job retry/lease 패턴                                                   | `REFERENCE_ONLY`: 앱 프로세스의 로컬 수명 감독은 제공하지 않음                                                           |

선택 근거·보안 범위·회복 계약·교체 및 롤백은 [ADR-167 VP-07 amendment](../adr/ADR-167-canonical-desktop-launcher-repository-and-runtime-identity.md#2026-09-30--vp-07-supervised-application-restart)와 [VP 재기동 시험 보고](../../implementation/vp-runtime-restart-supervision-2026-09-30.md)에 기록한다. 앱 자식 재기동의 unit·실제 Node IPC 시험과 PostgreSQL server container 재기동 후 persisted project API read 시험이 통과했다. Synthetic HTTP 200 직후 isolated test Worker process를 종료하고 새 `startShotgunApplication` 구성으로 재기동한 시험은 `/health` 200, provider-call/Job `OUTCOME_UNKNOWN`, 재호출 0건을 확인했다. 이는 test process와 local HTTP 경계이며 PostgreSQL 장애와 Provider 호출이 겹치는 복구, 배포 cutover/rollback, 설치 Runtime 강제 종료와 Windows 재부팅 검증은 아직 VP-07 완료 Gate로 남는다.

2026-10-01 VP-07 source/job backup recovery extends the existing PostgreSQL backup decision; it does not add another runtime. PostgreSQL `pg_dump`/`pg_restore` remain `ADOPT` behind the Shotgun-owned `shotgun-backup-v1` boundary per [ADR-097](../adr/ADR-097-stage-12-1-outbox-projection-clean-restore.md) and its [Stage 12.1 OSS review](../../implementation/stage-validations/stage-12-1-durability-recovery-oss-review.md). The Windows isolated acceptance ran against the repository-pinned `pg16` Compose image digest `sha256:ccc6e83d6e35e931dc7c5def2022729d5a6c370318d099181995567ff1fb4d6b`; `SHOW server_version` returned `16.15` (the earlier Stage 12.1 review recorded 16.14, so both the image digest and observed version are retained as evidence). The acceptance exercised owner `runOwnerCreate` (automatic full verification) and `runOwnerRestoreSafe`, including the existing startup recovery application against the restored database and asset root (all five readiness/readability flags true). It restored Sources, SourceVersions, Evidence, VP assertions, original bytes, and a pending relation Job into a clean disposable target, verified the source remained unchanged with no cutover, and dispatched the restored Job once through Shotgun's existing VP worker/provider-execution ledger. `garrytan/gbrain` remains `REFERENCE_ONLY`; pgBackRest, WAL-G, and Barman remain `DEFER` under ADR-097. No new dependency, migration, OSS-owned schema, or Port was introduced. The deterministic test resolver is not live-provider or installed-owner recovery acceptance; VP-07 remains open. See the [VP-07 backup/restore acceptance report](../../implementation/vp-backup-restore-recovery-2026-10-01.md).

## 2026-10-02 VP-05 PostgreSQL runtime pin reconciliation

Read-only inspection confirmed `compose.yaml` uses the same immutable `pgvector/pgvector:pg16@sha256:ccc6e83d6e35e931dc7c5def2022729d5a6c370318d099181995567ff1fb4d6b` image for `db` and `db-test`. The running runtime reports PostgreSQL `16.15`, `pg_trgm` `1.6`, and pgvector `0.8.6`. The PostgreSQL and `pg_trgm` entries in `oss-source-registry.json` now match that image and the official PostgreSQL `REL_16_15` commit `7d3e000c5961a544302072058a1184e9a588837b`; previous Stage 12.1 evidence for `16.14` remains historical. Existing PostgreSQL `ADOPT`, `pg_trgm` `AUGMENT`, and pgvector `ADOPT` decisions and Shotgun adapter ownership are unchanged. No dependency, migration, or production behavior changed; rollback is a documentation/registry revert. The 2026-10-02 data-bearing Provider/PostgreSQL outage test also passed; details are in the [VP Runtime restart report](../../implementation/vp-runtime-restart-supervision-2026-09-30.md).

## VP-04 Decision Evidence context — 2026-10-01

Target: `VPDecisionProviderPort@1.2.0` and `VPRelationJobStorePort`, behind the existing Shotgun relation-job and AI provider adapters.

| Candidate                                                             | Decision          | Boundary                                                                                                                                                                                          |
| --------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL `evidence.spans` and existing VP relation store            | `AUGMENT`         | Read a bounded exact quote only when project, source, SourceVersion, Evidence ID, access scope, and sensitivity match the current assertion. PostgreSQL remains behind the Shotgun-owned adapter. |
| DeepSeek through existing `DecisionProviderPort` adapter              | `AUGMENT`         | Pass the same authorized claim pair plus optional bounded Evidence context; preserve provider resolver, Vault, egress checks, daily attempt cap, and durable request digest.                      |
| `garrytan/gbrain` at `a25209bbb2bacf1b88e06fd5282b27f1bf4a3e7a` / MIT | `REFERENCE_ONLY`  | Relation and evidence patterns only; no runtime, database schema, or identifier is imported.                                                                                                      |
| External relation-context package/runtime                             | `NO_RELEVANT_OSS` | The change is exact-source retrieval and prompt-boundary handling; no standalone package fits the Shotgun provenance and security contract.                                                       |

No dependency, migration, or OSS-owned contract was added. General AI and Jev adapters share the versioned input shape. Contract tests cover hostile source text, over-limit rejection before provider resolution, and distinct durable request digests when Evidence context differs. PostgreSQL integration verifies exact Evidence lineage/security matching and the 2,000-character truncation signal. Rollback reverts the additive request field and the v6 relation policy revision; append-only decisions remain auditable and require no data migration. Finance corpus v1.2 remains `CANDIDATE`; this change does not close VP-04/05.

## VP-04 / Stage 8 Docling finance formula re-evaluation — 2026-10-01

The documented formula-loss trigger was reproduced on the supplied 10-page
finance PDF. Docling `v2.130.0` (`92fc74c36bbd20db9838d7665d38900e5c958319`, MIT)
was evaluated only in a temporary Python 3.12 environment. The default
two-page conversion retained layout but emitted empty formula text and
`formula-not-decoded` placeholders; optional CodeFormulaV2 did not finish
within six CPU minutes at about 1.9 GB memory. The temporary environment
resolved 50 distributions and occupied 854,390,083 bytes. Decision remains
`DEFER`: do not add it to the product until formula text passes an adjudicated
page-image Golden corpus within bounded runtime. Upstream security policy says
only latest versions are supported; no product dependency or production
security scan was introduced. Full methodology, limitations, and rollback are
in the [focused re-evaluation report](../../implementation/vp-docling-finance-formula-reevaluation-2026-10-01.md).

## VP-04 / Stage 8 PDFium equation geometry augmentation — 2026-10-01

The exact locked pypdfium2 `5.11.0` (`0168561b33a3fc32eceb6ae46cc252f6b0e90c19`,
PDFium pin `7913`, Apache-2.0 OR BSD-3-Clause) was augmented behind the existing
Python format adapter. Version `1.4.0` restores short single-row equations and
fractions whose numerator/denominator rows overlap around an uppercase formula
prefix; it replaces extracted words only if their characters are contained in
the geometry-backed expression. Version `1.5.0` additionally recovers only
reciprocal one-to-one matches for `=`, parentheses, colon, digits, `<` and `>`
when centers are within 2.5pt and boxes overlap by at least 65%; other glyphs
are left untouched. PDFium does not own paragraph order or selectors. The
Version `1.6.0` also accepts stacked fractions with a short uppercase Latin or
Korean formula label; it retains the same glyph alignment and text containment
checks. Version `1.8.0` adds one narrow numbered-list repair: PDFium must expose
the contiguous digit-period-space-Hangul sequence, the digit and baseline-aligned
period must match the first two pdfplumber NUL boxes, the PDFium space must align
with the original character boundary, and the following Hangul source character
must match. It preserves pdfplumber's original boxes and reading order. The
enclosing document-format module is now `1.8.0`; the prior `1.7.0` release
preserves physical-line offsets. No dependency or lockfile changed. The official upstream Security page showed no `SECURITY.md`
policy and no published advisory on 2026-10-01. The
[focused verification report](../../implementation/vp-finance-pdf-flat-formula-verification-2026-10-01.md)
records the supplied-PDF formulas, glyph coverage and live DeepSeek browser
runs. Full-PDF quality and independent Golden adjudication remain open.

## VP-04 / Stage 8 PDFium numbered-list glyph repair — 2026-10-01

The same exact pypdfium2 `5.11.0` pin and existing isolated Python adapter
remain the `AUGMENT` boundary; no new package, runtime, or lockfile was added.
Adapter `1.8.0` repairs a list prefix only when PDFium exposes the consecutive
digit-period-space-Hangul text sequence, the first two pdfplumber NUL boxes
match the digit and baseline-aligned period, the PDFium whitespace origin aligns
with the original character boundary, and the following Korean source glyph
matches. pdfplumber still owns reading order, SourceMap offsets, and the original
Page/BBox selectors. Eighteen Python geometry tests cover the positive and
negative match; the supplied PDF recovered all three decision lines, and the
live DeepSeek run matched 23/23 page-grounded markers with 164 assertions,
replay match, six cited Ask checks, and zero pending relation jobs. This is a
single-source result; broad PDF quality and independent Golden adjudication
remain open. Revert only this repair and adapter identity to `1.7.0` to retain
the previous PDFium and physical-line behavior.

## VP-04 / Stage 8 PDF physical-line preservation — 2026-10-01

The pinned `pdfplumber==0.11.10` (`ADOPT`, MIT; package version fixed in the worker lockfile) continues to own PDF reading order, word geometry, page, and bounding-box selectors. Shotgun's `PythonDocumentFormatAdapter` now preserves physical line separators inside the existing one-block/one-paragraph boundary and maintains each line's exact segment offsets. This is an adapter-local `AUGMENT`; no upstream code, parser, or runtime was added. The `direct-claim-v6` Candidate Generation splitter consumes those line breaks so converter-merged list items can become separately evidenced candidates. The replacement boundary remains `PlainTextTransformerPort` plus the Stage 8 Page/BBox and SourceMap contract tests. spaCy Sentencizer `v3.8.16` was reviewed as `REFERENCE_ONLY`: its punctuation-based sentence boundaries do not preserve PDF geometry or resolve wrapped formula/claim boundaries. The updated supplied-PDF live result is recorded in the VP finance PDF report. Rollback removes the PDF-only line preservation and restores the prior adapter identity; existing immutable transformation revisions remain readable.

## VP-03 / Stage 7 PostgreSQL search-statistics refresh — 2026-10-01

After a real finance-PDF ingestion, a DeepSeek Ask search took about 239 seconds while the same SQL completed in about 244 ms once current planner statistics were collected. PostgreSQL's own `ANALYZE` was selected as an existing-runtime `AUGMENT`; no external search package, service, or dependency was added (`NO_RELEVANT_OSS` for a new package). Because the pinned PostgreSQL 16 runtime permits `ANALYZE` only to table owners or a superuser, Migration 126 assigns only the fixed search-statistics tables to the existing non-login `shotgun_schema_owner` and exposes a zero-argument, fixed-table `vp.refresh_search_statistics()` security-definer routine to `shotgun_runtime`. The routine has a pinned safe `search_path`, no caller-provided identifiers, and no `PUBLIC` execute grant. `VPKnowledgeLedgerPort` exposes an optional refresh operation; its PostgreSQL adapter calls the routine only after a bounded worker drain. PostgreSQL autovacuum remains fallback if refresh fails. Rollback restores the pre-migration database backup and prior code because the migration changes table ownership as well as adding the function; an in-place down migration is not provided. The backup/restore rollback path was rehearsed on an isolated PostgreSQL 16 source and restore database; all 11 pre-migration owners were recovered and the Migration 126 function/version were absent after restore. See the [Migration 126 rollback rehearsal](../../implementation/vp-finance-pdf-flat-formula-verification-2026-10-01.md#migration-126-rollback-rehearsal).

The database test checks the refreshed `vp.assertions` statistics after a real worker drain. At the `1.8.0` checkpoint, the latest page-grounded run matched 23/23 curated markers, produced 164 assertions and 164 candidates, replayed successfully, recorded three relations and zero pending relation jobs, and passed six cited Ask checks. The marker labels remained `CANDIDATE`; no independent blind review or billing reconciliation was performed, and the broader VP quality and product gates remained open. The later `1.10.0` evidence is recorded below.

## VP-04 / Stage 8 PDFium numeric stacked-fraction repair — 2026-10-02

The existing `pypdfium2==5.11.0` pin (upstream tag commit
`0168561b33a3fc32eceb6ae46cc252f6b0e90c19`, PDFium 7913,
`Apache-2.0 OR BSD-3-Clause`) remains an adapter-local `AUGMENT` behind
`PythonDocumentFormatAdapter` and the Transformation Port. pdfplumber remains
the `ADOPT` owner of document reading order and Page/BBox selectors. No package,
runtime, lockfile, or upstream source was added. The adapter now groups
top-level arithmetic when it serializes a geometry-backed stacked fraction;
this repairs `100 = 110/1 + r` to `100 = 110/(1 + r)` on the exact finance PDF.
The existing numeric-prefix, glyph alignment, character-containment, and
mismatch fail-closed checks remain. It only reconstructs source geometry; it
does not infer a new Claim or assert the source is factually correct.

The exact PDF was tested through the actual Chromium intake and DeepSeek
extraction flow: 147/147 direct Evidence assertions, 23/23 positive markers,
6/6 non-claim canaries excluded, replay matched, one current relation, and zero
pending relation jobs. The 21 Python and 30 focused Stage 8/SourceMap tests
passed. The extraction-only run reported 16,594 provider tokens. A separate full-Ask
run with the same adapter passed six questions and their citations; actual
invoice reconciliation was not performed. The corpus is still
`CANDIDATE`, and wider precision/recall, independent labels, duplicates and
multi-source relation quality remain open. Rollback reverts this reconstruction
and adapter identity to `1.9.0`; old immutable transformation revisions remain
readable. See the [focused VP-04 report](../../implementation/vp-finance-pdf-flat-formula-verification-2026-10-01.md#2026-10-02-direct-claim-v7-numeric-fraction-repair).

## VP-04 / Stage 8 PDFium CAPM subscript recovery — 2026-10-02

The pinned `pypdfium2==5.11.0` (`0168561b33a3fc32eceb6ae46cc252f6b0e90c19`,
`Apache-2.0 OR BSD-3-Clause`) remains `AUGMENT` behind the existing Python
document-format adapter. The fixed `pdfplumber==0.11.10` `ADOPT` remains the
owner of source reading order and Page/BBox selectors. PDFium's exact geometry
reconstructs the page 9 CAPM expression with its subscripts and brackets;
Shotgun keeps the SourceMap and only allows aligned formula glyphs. No new
dependency, runtime, schema, or upstream code was introduced. Existing
security and maintenance review remains in `oss-source-registry.json`; rollback
returns adapter `1.11.0` to `1.10.0`. See the
[Stage 8 review](../../implementation/stage-validations/stage-8-oss-integration-review.md#vp-04--stage-8-pdfium-capm-subscript-recovery--2026-10-02)
and [full PDF test record](../../implementation/vp-finance-pdf-flat-formula-verification-2026-10-01.md#2026-10-02-capm-subscript-and-direct-claim-v8-recheck).

## VP-08 / Stage 8 external URL freshness propagation — 2026-10-02

The existing Shotgun `SecureUrlAcquisitionCoordinator` and PostgreSQL URL
provenance receipts have Integration Decision `AUGMENT`: the latest successful
`retrieved_at` now flows through Source detail, Ask context digest, attempt Evidence, provider
prompt, and saved citation. A 24-hour Shotgun TTL marks expired external text
historical. No dependency or upstream code was added.
`lucasastorian/llmwiki` at `ad626a3d81be1480e35ef4e94234de8dbb27a61e`
(`Apache-2.0`) remains `REFERENCE_ONLY`; its Watcher/runtime is excluded by the
existing Role Matrix. `garrytan/gbrain` at
`a25209bbb2bacf1b88e06fd5282b27f1bf4a3e7a` (`MIT`) remains
`REFERENCE_ONLY` for Job patterns. There is no relevant standalone OSS package
for Shotgun's TTL-to-citation meaning (`NO_RELEVANT_OSS`). The PostgreSQL
repositories and `ExternalSourceFreshnessView` are the replacement boundary.
Contract, UI, unit, and focused PostgreSQL tests passed. Migration 128 is
additive and nullable; restoring the pre-migration database is the rollback
path if the columns must be removed. No scheduled refresh worker or refresh
failure receipt exists yet, so this partial slice does not pass the VP-08 OSS
or Product gate. See the [implementation and verification record](../../implementation/vp-url-freshness-ask-projection-2026-10-02.md).

## VP-04 / Stage 8 Korean PDF word-gap recovery — 2026-10-02

The locked `pdfplumber==0.11.10` package remains `ADOPT` behind
`PythonDocumentFormatAdapter`; it owns PDF reading order, word geometry, and
Page/BBox selectors. A visual comparison of the supplied finance PDF showed
that its default horizontal tolerance merged Korean words in a complete
page-9 directional statement. Adapter-local `x_tolerance=2.0` restores those
visually separated words. A bounded post-join correction removes only the
false gap inside numeric thousands groups, preserving values such as `1,000`.
The existing `pypdfium2==5.11.0` geometry adapter remains `AUGMENT`; no new
package, upstream source, runtime, or lockfile is added. License, security,
maintenance, and exact upstream pins remain in the Source Registry. The
replacement boundary is unchanged: `PythonDocumentFormatAdapter` behind the
Transformation Port with Page/BBox and SourceMap contracts. Adapter `1.12.0`
is rollback-compatible with `1.11.0`; existing transformation revisions are
immutable and can be regenerated.

Python PDF tests passed 23/23 and focused Stage 8 Golden/Contract tests passed
30/30. The real 10-page PDF flow with DeepSeek matched 80/80 candidate markers,
excluded 11/11 non-claim canaries, and passed six cited Ask cases plus replay
with no pending relation jobs. The corpus remains `CANDIDATE`; semantic and
relation correctness adjudication, repeated quality runs, and billing
reconciliation remain open. Details are in the
[Stage 8 OSS review](../../implementation/stage-validations/stage-8-oss-integration-review.md#2026-10-02-vp-04-korean-pdf-word-gap-recovery)
and [full PDF test record](../../implementation/vp-finance-pdf-flat-formula-verification-2026-10-01.md#2026-10-02-korean-pdf-word-gap-recovery).

## VP-09 / Ask Evidence page-location propagation — 2026-10-02

**Target:** `AskAnswerProviderPort`, `AskExecutionEvidence`, the existing
PostgreSQL Ask repository, and the Ask citation view. Source locations already
belong to Shotgun's `EvidenceSpan.selectors`; this change carries verified
`PageSelector` and `BoundingBoxSelector.page` values to the provider context and
the citation link label. It does not create a second page-number authority or
infer a page from quote text.

The four previously pinned references were checked against this narrow scope:

| Candidate                                                           | Reviewed pin and license                                     | Decision for selector-to-citation page mapping                                                                                                                              |
| ------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`garrytan/gbrain`](https://github.com/garrytan/gbrain)             | `a25209bbb2bacf1b88e06fd5282b27f1bf4a3e7a`, MIT              | `REFERENCE_ONLY`; its citation/search patterns do not supply Shotgun Evidence selectors or SourceVersion binding.                                                           |
| [`lucasastorian/llmwiki`](https://github.com/lucasastorian/llmwiki) | `ad626a3d81be1480e35ef4e94234de8dbb27a61e`, Apache-2.0       | Existing locator/highlight work remains relevant to source viewing, but no upstream code is needed to read Shotgun's persisted selectors. `REFERENCE_ONLY` for this change. |
| [`ddsyasas/llm-wiki`](https://github.com/ddsyasas/llm-wiki)         | `e8dd69ebba0dc7c395c1b8217bb1c30c14e8c84c`, MIT              | `REFERENCE_ONLY`; Ask presentation only, no citation-location contract or backend reuse.                                                                                    |
| [Inkeep OpenKnowledge](https://github.com/inkeep/open-knowledge)    | `f2834c237639e2cff603817ed88182b33f83cf91`, GPL-3.0-or-later | `REFERENCE_ONLY`; visual/source UX only, no GPL code or runtime is introduced.                                                                                              |

**Integration decision:** `NO_RELEVANT_OSS` for the exact SourceMap-selector to
Ask-citation mapping. PostgreSQL and the Evidence/SourceMap contracts are
existing Shotgun-owned dependencies. No new package, dependency, runtime,
schema, or migration is needed. The replaceable boundary remains
`AskAnswerExecutionRepositoryPort` plus the typed Ask contracts; provider
adapters receive only page metadata attached to the already-authorized exact
Evidence. Source text remains untrusted, access and sensitivity checks are
unchanged, and missing page metadata remains absent rather than guessed.
Page-aware retrieval uses new query-plan revisions (`ask-query-plan-vp5`,
`ask-query-plan-v6`, and `ask-query-plan-v7`); historical revisions retain
their prior context digest and retry behavior.

**Prototype result:** the deterministic helper accepts only positive integral
`PageSelector` and `BoundingBoxSelector.page` values. On the MAIN-based branch,
root typecheck passed; Ask execution/provider unit and Ask contract tests passed
37/37; Ask workspace UI passed 30/30; and isolated PostgreSQL tests passed 6/6
for Source selector retrieval, persisted citation readback, and existing query-
plan replay compatibility. Changed-file ESLint, Prettier, full documentation
validation, frontend production build, and `git diff --check` passed.

**Golden status:** an installed-MAIN readback now renders the saved real-
DeepSeek answer and links its Evidence to PDF page 2; details are in the
[installed verification](../../implementation/vp-ask-page-citation-installed-verification-2026-10-02.md).
This single saved answer remains a candidate Golden and does not close VP-09.
**Benchmark:** no extra provider call was added; the prompt-token delta from
page metadata has not been measured. Rollback removes the optional page-number
field and rendering; it requires no data migration and leaves the underlying
Evidence selectors and citations intact.

## VP-05 P0 execution authority alignment — 2026-10-11

Target: existing `VPDecisionExecutionRepositoryPort`, `AIProviderExecutionResolverPort`, relation jobs and the accepted dedicated global PostgreSQL budget adapter. [P0 review and verification](../../implementation/vp05-p0-execution-authority-2026-10-11/report.md) retain Canonical-main v6 / 0.9 semantics; local v11 activation and experimental Frontier/B/SSC work are outside this integration.

- Existing node-postgres `pg 8.22.0` / MIT and repository-pinned `pgvector/pgvector:pg16@sha256:ccc6e83d6e35e931dc7c5def2022729d5a6c370318d099181995567ff1fb4d6b` / observed PostgreSQL 16.15: retain `ADOPT`, `AUGMENT` the Shotgun adapter; lockfile and dependencies unchanged.
- `garrytan/gbrain` at the existing reviewed `a25209bbb2bacf1b88e06fd5282b27f1bf4a3e7a` / MIT: `REFERENCE_ONLY` for job/lease/idempotency. Its runtime/schema/IDs do not replace Shotgun authority. Existing lucas/ddsyasas/OpenKnowledge assignments remain unchanged.
- Reuse accepted local lineage through `86296e2f755fa7e77d398cd6a167ba5def573e99` selectively; no whole commit cherry-pick. Shotgun owns the credential pin and cross-store receipt semantics; no new OSS runtime or production authority is adopted.
- Contracts: fake Port and PostgreSQL authority, credential mismatch, exhaustion, two workload databases, OS processes, real app bootstrap, lost acknowledgements, stored-output replay and runtime database privileges. No live provider call.
- Migration/rollback: additive nullable local bindings and an approved-only one-use fence upgrade for the existing authority. Preserve historical rows/counters; block authority reset and unverified automatic refund. Pause egress before code rollback and retain the audit receipts. Replacement must pass the same negative/recovery/global contracts.

This is local implementation review evidence. Canonical publication, authority/config/schema operation and live acceptance require separate authorization; VP-05 remains incomplete.

## VP media preparation and image-origin safety — 2026-10-13

The [media preparation](../../implementation/vp-full-completion-2026-10-12/media-analysis-preparation.md) reuses existing immutable SourceVersion/OriginalAsset contracts and native DeepSeek HTTP transport behind injected decoder/executor Ports. This is an inactive prototype, not a production media registration. The existing model/catalog, v6/0.9, Evidence/Ledger and persistent execution authorities remain unchanged.

- Existing Pillow `12.3.0` / MIT-CMU remains `ADOPT`; `AUGMENT` the Python format adapter to keep generated image descriptions as `annotation` on all nodes. Existing source-only Evidence filtering and no-evidence Candidate rejection are reused. Adapter identity `1.13.0` separates new transformation cache entries; historical revisions are not rewritten. Rollback retains the image intake hold and immutable historical data. No new dependency or migration.
- Existing DeepSeek adapter/protocol is `AUGMENT` for prepared, hash-pinned inline PNG/JPEG transport only. No new SDK, active model, credential/egress policy or runtime is adopted. The exact transport revision is `deepseek-inline-vision-v1`; its fake HTTP replacement contract preserves existing text payloads. Provider-native capability does not establish authorization or semantic accuracy.
- FFmpeg upstream `n9.0.2` / commit `946fcce07b6dcd0331c8cc609192aeff5e1924f8` is `AUGMENT` **only for the isolated offline decoder prototype**. The exact GPLv3 supplier/archive/executable pins, resource bounds, actual PTS/frame proof, license/security caveats and rollback are in the [offline proof](../../implementation/vp-full-completion-2026-10-12/media-frame-offline-proof.md) and adapter runtime lock. No binary is shipped. Production FFmpeg remains `DEFER` under ADR-088; raw audio/video activation and transcription are not authorized by this prototype.

### 2026-10-14 — approved isolated image product connection

The [image product contract](../../implementation/vp-full-completion-2026-10-12/image-product-contract.md)
extends the same reuse decisions. Pinned Pillow `12.3.0` / MIT-CMU remains
`ADOPT`; adapter `1.15.0` is `AUGMENT` for UTF-8, complete bounded decoding and
single-frame validation. DeepSeek inline transport remains `AUGMENT` behind the
existing credential/execution Ports; only injected Fake HTTP is used here.
PostgreSQL `16.15` and `pg_trgm` `1.6` remain the pinned existing persistence and
query components. No new third-party dependency or runtime is adopted.

Shotgun's existing Source pipeline, VP Ledger, AI execution owner, Ask and reset
receipt/fence contracts are reused. `garrytan/gbrain` Job/replay patterns remain
`REFERENCE_ONLY`; its runtime/DB cannot own Shotgun SourceVersion, ACL or
credential-bound executions. The new typed owner methods and additive tables
therefore implement Shotgun-specific authority using its existing adapters,
not an OSS runtime. Replacement uses the same completed-derivation/read Ports
and focused contract tests. Rollback keeps normal image activation OFF and
restores the pre-migration isolated snapshot; historical rows are not rewritten.
Raw audio/video and production FFmpeg remain `DEFER`, as previously recorded.

Generated descriptions remain unverified derivatives and cannot become original quotations or Fact. Process-local one-use preparation is not durable cross-process execution authority. Production integration requires the existing authorization/ledger boundaries and separate contract review; these tests do not close final VP acceptance.

### 2026-10-27 Surfer R2-02 execution foundation

[Reuse decision](../../implementation/surfer-2026-10-27/execution/r2-02-decisions.md): gbrain pinned Job/replay remains REFERENCE_ONLY. Existing safe PostgreSQL transaction/row-lock, VP one-use/unknown and Discovery checkpoint/cancellation patterns are AUGMENTed behind SurferExecutionStorePort/SurferLocalWorkerPort; Ajv/digest/pg and Node worker_threads reuse the existing lockfile/runtime. No new OSS package/runtime or internal gbrain ID/schema enters the common contract. Memory/PostgreSQL share the same replacement contract; isolated migration142/rollback is tested. Provider authorization, actual learning, automatic lease recovery and full product/device gates remain open.

### 2026-10-27 Surfer R2-03 Source binding v2

[Decision](../../implementation/surfer-2026-10-27/execution/r2-03-decisions.md): existing gbrain/Graphiti pins remain REFERENCE_ONLY; SourceSession authorization/MVCC, core revisions/CAS, Evidence/lucas validation, Ajv/digest and safe PostgreSQL transactions are AUGMENTed. A versioned binding sidecar and separate active pointer preserve v1 semantics. Direct and explicit/open query scopes use current content proofs; unclassified relevance keeps conservative range checks. Memory/PostgreSQL replacement and real Source shadow/rebuild/rollback are tested. No new dependency/runtime is adopted. Semantic footprint learning, actual model/provider authorization and product/retention/device gates remain open.

### 2026-10-27 Surfer R2-04 observation and guarded routing

[Decision](../../implementation/surfer-2026-10-27/execution/r2-04-decisions.md): existing Source/Evidence/Unicode/typed selectors and lucas EXTRACT pin remain AUGMENTed; Ajv/digest, R2-03 current Source sessions and R2-02 budget ledger are reused. Existing KAG/gbrain assignments remain REFERENCE_ONLY, with no new runtime/dependency. Shotgun-specific observation/meaning envelopes and a bounded exact mass/length/time normalization kernel sit behind replaceable Ports. Contract/unit and disposable Source PostgreSQL verify Source authority/currentness, replacement failures and advisory routes. Model semantics, rule learning, independent audit execution and production/device acceptance remain open; fixture validation never grants PRODUCT authority. No schema migration or lockfile change.

### 2026-10-27 Surfer R2-05 provider and semantic-evaluation preparation

[Decision](../../implementation/surfer-2026-10-27/execution/r2-05-decisions.md): AUGMENT existing DeepSeek resolver/vault capture, structured transport/output cap, AbortSignal, Surfer Source v2 and budget/checkpoint/unknown owner. Both captured credential methods share one-use and cleanup. VP_RELATION's authority is workload-specific; do not impersonate it for Surfer. A separate SURFER_COGNITION account-authority Port is mandatory, with no default/live adapter registered here. Existing gbrain/lucas/KAG pins/licenses and role boundaries remain; no new dependency/runtime. Memory/PostgreSQL share provider replay/unknown contracts; actual Source integration and existing provider regressions pass. Authored fixture comparison tests 24 cases/65 scoped fields; it is not model-as-judge, semantic certification or a durable held-out sandbox. Live authority, input bound/price/profile and actual baseline remain open. No DB migration/production activation.

### 2026-10-27 Surfer R2-05 concrete shared account authority

[Decision](../../implementation/surfer-2026-10-27/execution/r2-05-account-decisions.md): AUGMENT existing pg/UTC authority/store identity, safe transaction/one-use/unknown, profile and gateway contracts. New provider.account-authority owner/Transaction Adapter owns provider_account; explicit legacy links/triggers bind existing VP admission/fences without transferring VP schema or IDs. Existing gbrain/lucas/KAG pins and licenses remain unchanged, no new dependency/runtime. Migration144 provisions no root/allowance. Real isolated DBs verify two workloads, registered VP/Surfer concurrency, existing counts, scoped Surfer resources, role/expiry/unknown/overage, full Source/vault/Fake HTTP and rollback restoration. Old VP authority regression remains separate. Shared call scope covers registered classes; all account egress/billing, live issuance/profile and product/device gates remain open. Egress must stop before rollback removes shared enforcement.


### 2026-10-28 Surfer Source 구조 추출·진단/계정 재연결

[결정](../../implementation/surfer-2026-10-27/execution/r2-05-extraction-decisions.md)과 [검증](../../implementation/surfer-2026-10-27/execution/r2-05-extraction-verification.json): AUGMENT existing Source/currentness, DeepSeek/Vault/resolver and durable provider budget/checkpoint/one-use through a generic codec Port; extraction adapter and private authored reference stay outside domain execution. Existing exact gbrain/Lucas/KAG pins/licenses remain unchanged; no upstream code/runtime/dependency/lockfile is added. Migration146 owns only provider_account watermarks/adoption and preserves VP ownership/counters and disabled historical grants. CALLER text validation preserves observed usage before owner JSON decoding, while the existing ADAPTER default/image path remains. Fresh12 actual calls yielded10 typed structures and6 fixed-protocol matches, not semantic certification or learning/product acceptance. Rollback disables new codec/registration; retain146 watermark/history, old UNKNOWN/STOP and Source/Canonical boundaries. No operational product activation.


### 2026-10-28 Surfer Source-clause codec and evidence diagnostics

[Decision](../../implementation/surfer-2026-10-27/execution/r2-05-clause-decisions.md): AUGMENT existing Source/Unicode/literal/grounder, generic codec/executor, DeepSeek CALLER/Vault/authority and pure comparison Ports. New bounded wire omits internal IDs/attributes and numeric conversion; owner derives them. Clauses bind to unique nonoverlapping Source positions; subject applicability is separate from quantified participants. A separate Source-span diagnostic Port reports containment/overlap with `semanticEquivalence=null`; never repair/rescore/learn Fact. Existing exact gbrain/Lucas/KAG pins/licenses remain; no new dependency/runtime/lockfile or migration. Fresh H12 diagnostic: JSON12, typed11, graph7 and strict quote5/12, not semantic certification or a cross-corpus improvement estimate. Existing Source/authority/replay security contracts and disposable PostgreSQL pass; root policy restored disabled and old UNKNOWN/STOP preserved. Replace/rollback by disabling the opt-in codec/diagnostic; no database or historical evidence deletion.


### 2026-10-28 Surfer directive modality and atom/context separation

[Decision](../../implementation/surfer-2026-10-27/execution/r2-05-directive-decisions.md): AUGMENT existing Source-clause/numeric owner, codec/gateway/executor/account and independent reference/comparison Ports. Existing gbrain/Lucas/KAG exact pins/licenses remain; no new dependency/runtime/lockfile/migration. Named modality and exception antecedent use an additive directive sidecar. Same-source A/B found baseline8/v1-new3 of8; do not promote the regression. v2 retains broad Source context and grounds a separate action atom, keeping logical nonoverlap, parent/mode/Source controls and actual raw checkpoint/prompt identity. Source-backed saved-response development8/8 is not live model improvement or Fact/concept certification. Contract/Source PG/replay negative checks pass; rollback disables the opt-in codecs, never deleting data/unknowns/history. Legacy policy100 is preserved while independently running VP changes its own usage; own16 grants and shared watermarks reconcile. Root restored disabled; whole product/learning/device gates remain open.

### 2026-10-28 Surfer fresh directive v2 validation and role catalog generation

[Decision](../../implementation/surfer-2026-10-27/execution/r2-05-directive-v2-decisions.md): AUGMENT existing Source-bound v2 codec, independent authored reference/comparator, executor/gateway and authority/closeout. Fresh K8 common trial scored baseline8/v2-new7; the numeric-subject response remains rejected and neutral operation wording remains incomplete. Validate the complete v2 envelope before common clause scoring. New opt-in v3 exposes lexical ENTITY_ID/NUMBER/DATE partitions and role-specific enums, reusing v2 decoding without alias repair. Its actual model effect is unmeasured. Contract/negative/type/architecture checks and the actual Source-backed paired path are verified; no new upstream code/dependency/runtime/lockfile/migration or pin/license changes. Shotgun-specific envelope/authority/evaluation meaning stays behind replaceable codec/evaluator Ports. Rollback selects the previous codec without data deletion. Whole learning/product/device gates remain open.

### 2026-10-28 Explicit user-authorized daily quota removal and fresh v3 execution

[Decision](../../implementation/surfer-2026-10-27/execution/r2-05-unlimited-decisions.md): AUGMENT existing PostgreSQL/JSON validator, account authority/closeout, finite request/run ledger and Source/v3/reference Ports. Nullable root policy1.1.0 and migration147 remove daily Surfer quotas, retaining exact v1 finite semantics, all role/identity/one-use/overage/usage/UNKNOWN history and counters. This is Shotgun-owned authority meaning, with no new upstream code/dependency/runtime/lockfile or pin/license changes. Real disposable101 Surfer+100 legacy admissions, negative/replacement/bounded regressions and explicit policy/function rollback pass. Fresh L8 actual baseline7/v3 8 and operation/mode/exception8/8 are limited authored observations, not general superiority or learned knowledge. Persist the unlimited daily policy after run closeout; restore finite policies explicitly before migration rollback, never deleting history. Whole memory/learning/device/product gates remain open.

### 2026-10-28 First interpretation memory/query consumer

[Decision](../../implementation/surfer-2026-10-27/execution/r2-06-memory-decisions.md): AUGMENT existing SourceSession v2, KnowledgeService/PG store, bindings/snapshots/CAS, exact normalization and three-valued kernel. Existing gbrain/A-MEM/Graphiti/Voyager memory references retain exact pins/licenses and REFERENCE_ONLY boundaries; no runtime/dependency/upstream code/migration is introduced. New session/scenario Ports and adapters preserve one MVCC view, atomic append/publication, current authority, escaped capability rejection and the existing binding-before-knowledge lock order. Stored interpretations remain NOT_EVALUATED/advisory, with Source citations and caller-scenario origin. Contract/actual PG/restart/rollback/pin/concurrency/negative/replacement failures pass; archived real L8 frames consumed by27 typed questions/CLI add no new model/learning quality score. Disable the new consumer/CLI to roll back; retain data/history. Broader semantics are explicitly deferred while scoped R2-06 proceeds; NLP question retrieval, novel rule learning and whole product/device gates remain open.


### 2026-11-01 R2-07 development feedback

[구현 전 결정](../../implementation/surfer-2026-10-27/execution/r2-07-feedback-decisions.md): Source/provider checkpoint·typed IR/interpreter·ExperimentService/local journal AUGMENT. 기존 KAG/OpenEvolve exact pin·Apache-2.0·REFERENCE_ONLY/runtime DEFER 유지, 새 dependency/migration0. 세 assessment/codec/trial 조립만 직접 구현; 기존 권위·UNKNOWN/잠금1회 계약이 범용 loop에 없어 외부 runtime 대체하지 않음. 신규32검사·실제 INVALID_OUTPUT 중단·잠금0이며 모델 학습 성공이 아님. 복귀는 feedback 조립 해제, v1·계약·실험 이력 유지.


### 2026-11-01 R2-07 canonical generation schema

[결정](../../implementation/surfer-2026-10-27/execution/r2-07-schema-decisions.md): 기존 SchemaRegistry/Ajv8.20.0(MIT·root lock)와 canonical expression schema·Source/provider/feedback trial AUGMENT, opt-in codec 교체 Port. KAG/OpenEvolve exact pin·Apache-2.0·REFERENCE_ONLY/runtime DEFER 유지. DeepSeek strict tool beta는 별도 endpoint/응답/권위·replacement 검증 전 DEFER. 새 dependency/migration0. 신규37검사·실제 문법3/3이나 개발0/32 UNKNOWN32씩·잠금0이며 모델 학습 성공이 아님. 기본 v1 registration으로 복귀 가능, 기존 저장/평가 계약 유지. sub/mul/div는 기존 지원 연산이며 이전 보고는 별도 정정했다.


### 2026-11-02 R2-07 bounded local proposer

[사전 결정](../../implementation/surfer-2026-10-27/execution/r2-07-bounded-decisions.md)·[고정 조사](../../implementation/surfer-2026-10-27/execution/r2-07-bounded-evidence/oss-source-review.json): Z3 dd4179a5500dfe5dea9ab923177f5a4339c4ffd1/MIT, Soufflé 2adf8c07210fe54f235e6e2d343c49b9d131463d/UPL-1.0 runtime DEFER(typed unit/UNKNOWN 대응·배포/worker/replacement 검증,큰 grammar/한도 초과 시 재평가). 기존 KAG/OpenEvolve REFERENCE_ONLY pin/license 유지. 기존 canonical interpreter/LOCAL scheduler·worker/Source·실험 journal AUGMENT. 직접 구현은 유한 comparison/Boolean grammar 후보 adapter이며 새 solver runtime 재구현/코드 추출 아님. 새 dependency/migration0·신규42검사·새 로컬 authored 후보 잠금16/16(scoped,LLM/일반 의미 인수 아님). 복귀는 local proposer 연결 해제,이전 LLM 경로/계약·이력 보존.


## 2026-11-02 Surfer 3세대 한정 구현

Bounded successor review and requalification through three local authored generations:immutable baseline/observation/qualification EPISODE capsules plus compact current RULE manifest;current expression/support reviewed without returning to original32. Fresh sealed generation2 regression41/41,future16/16;generation3 regression42/42,future16/16,UNKNOWN0. Preserve all old cases/candidates/receipts and non-reused48 future tuples;reopened C/D FALSE,E UNKNOWN;replay worker0/future0.195 current checks,27 new coverage identities,1112 unique,917 historical not rerun;compatibility84 historical.704 runtime files:6 augmented+9 new;no dependency/migration. New model/account access0;118 requests/116 owner/117 HTTP/UNKNOWN2/daily null preserved. Three generations/at most16 extra observations with unchanged JSON guard;capacity refuses without eviction. Whole test237230ms,worker689/888ms,knowledge aggregate32655 entries/1036250bytes;not laptop acceptance. Supported-scope miss requalification/general meaning/observation validity/Source repair/beyond-three generations/live-model/product and whole M0-M3 remain open.

기존 Source/Knowledge/MVCC·local scheduler/static worker/finite search·canonical experiment owner를 AUGMENT한다. 기존 OSS pin/license/REFERENCE_ONLY와 solver DEFER는 유지한다. 새 dependency/migration·운영 전환은 없다. [최신 보고서](../../implementation/surfer-2026-10-27/execution/r2-08-chain-increment.md).


## 2026-11-02 Surfer 지원 범위 안 반례·식 수정 검증

One fresh authored supported-scope empirical miss corrected using unchanged production services:correlated32+review8 observations initially select humidity-only;new low-temperature/high-humidity combination uses known values,TRUE prediction contradicts Source FALSE and becomes QUARANTINED. Same grammar learns two-condition expression from all41 unchanged-label cases;new future old8/16 versus corrected16/16,UNKNOWN0;reopened answer TRUE→UNKNOWN→FALSE,replay worker0/future0. Deliberate commissioning sampling gap,not world truth/causality/general performance or LLM training.10 new tests,105 current,1122 unique,1017 historical not rerun;compatibility84 historical.704 existing runtime files unchanged,new reference corpus1=705;three fixture assemblers augment optional factory/default behavior preserved.0 dependency/migration/model/account/prod transition;118 requests/116 owner/117 HTTP/UNKNOWN2/daily null preserved. M1 PASS3/PARTIAL25/NOT_EVALUATED1,whole M0-M3 incomplete. Next measured Source/currentness/lineage latency and broader semantics/observation validity/Source repair/live-model/product/laptop.

기존 Source/Knowledge/MVCC·local worker/finite search·review/chain/future/journal을 재사용(AUGMENT)한 새 작성 평가 adapter다. 기존 OSS pin/license/REFERENCE_ONLY·solver DEFER 유지,새 dependency/migration·운영 전환0. [보고서](../../implementation/surfer-2026-10-27/execution/r2-08-miss-increment.md).


## 2026-11-02 Surfer transaction 전용 불변 읽기 성능

Baseline CPU/SQL profile identified repeated aggregate clone/hash despite1 SQL load each. Added optional immutable plain-JSON read Ports scoped to one exclusive Source MVCC transaction with deep-frozen private view/detached results,serialized reads+writes,load integrity,active/scope/inflight checks,write-through CAS/rollback and legacy transaction fallback. Pure core/bridge reads rerouted;all logical validators remain. Same fresh authored timing workload3 unprofiled reads per arm plus separate profiler:median3979.1032→859.473ms(78.4003% lower),Knowledge71/binding31 and paired SQL counts equal,expression/outcome unchanged. Not general laptop/load/RSS/product acceptance or a new independent learning score.199 current checks,18 new,1140 unique,941 historical not rerun;compatibility84 historical.705 runtime:9 augmented,696 unchanged,no new runtime/dependency/migration. Initial unwired fallback profile and fixture/archive pickup errors preserved. Model/account/prod access0;118 requests/116 owner/117 HTTP/UNKNOWN2/daily null preserved. M1 PASS3/PARTIAL25/NOT_EVALUATED1;whole M0-M3 incomplete. Next large lineage/load/RSS/laptop and product integration,broader meaning/observation validity/Source repair/beyond-three generations/live-model.

기존 row-locked aggregate/Source/Core를 AUGMENT한다. 기존 OSS pin/license/REFERENCE_ONLY·solver DEFER는 유지하며 새 dependency/migration0. [보고서](../../implementation/surfer-2026-10-27/execution/r2-08-read-performance-increment.md).


## 2026-11-02 Surfer 실제 노트북 부하/용량 검증

Limited load/capacity/RSS verification on the actual Acer i7-7700HQ4-core/16GB-class Windows x64/NVMe laptop,unchanged705 runtime. Fresh41-case current rule plus real Source-bound inactive history revisions512 chars each. Completed300 probe;bounded600 probe committed403 and rejected404 by existing50000-entry aggregate guard. Both owners rollback-identical,all prior history/active answer retained;422 artifacts/49963 knowledge entries.37 correct reads per probe;near-capacity serial20 p95=2688.5451ms,4-client12-read burst p95=9255.9605ms;small-sample backend diagnostics,not UI/product SLO.Observed worker RSS462483456bytes includes test framework,excludes UI/parent/WSL;DB snapshots max134.1MiB not whole VM. Not product/laptop-general/1k-5k-10k/soak acceptance.1 current diagnostic(new identity1),1141 unique,1140 historical not rerun;compatibility84 historical.No engine/dependency/migration/model/account/prod change;118 requests/116 owner/117 HTTP/UNKNOWN2/daily null preserved. M1 PASS3/PARTIAL25/NOT_EVALUATED1,all M0-M3 incomplete. Next versioned relational history/current-closure read design,lossless migration/rollback and read contention;candidate design recorded,not implemented.

기존 Source/Core/PostgreSQL·row-locked aggregate·부하 harness를 재사용한다. runtime705/OSS pin/license/REFERENCE_ONLY·solver DEFER 불변,새 dependency/migration0. 후속 relational history/current closure는 제안이며 미구현이다. [보고서](../../implementation/surfer-2026-10-27/execution/r2-08-load-increment.md).


## 2026-11-02 Surfer 격리 행 이력 보관

Isolated SHADOW_ONLY row-history archive v1 and additive migration148 implemented. Exact lossless backfill of both legacy aggregates with pinned revision/digest, binding→Knowledge lock order, 1..16-record cursor/CAS batches, resume, full source-to-row seal, required transaction-scoped server archive-admin capability and bounded HISTORICAL_ONLY pages. Mid-batch rollback, concurrent-copy fence, changed-source stop, permission revocation and non-destructive suspension retain every row.1000 Core-issued command receipts/1002 rows preserved;actual Source artifact revisions2 and all8 record kinds/13 rows roundtrip exactly. This is not1000 logical claims or a fix for the403-history aggregate cap:active writer/current closure/indexed heads/product routing and read contention remain.60 current checks/16 new/1157 unique/1097 historical not rerun;compatibility84 historical.705 existing runtime unchanged+3 new(including migration)=708.0 dependency/model/account/production access.118 requests/116 owner/117 HTTP/UNKNOWN2/daily null preserved;M1 PASS3/PARTIAL25/NOT_EVALUATED1 and whole M0-M3 incomplete.

기존 Core/digest·safe PostgreSQL transaction/Source owners를 AUGMENT한다. gbrain Migration/Timeline·Lucas Reconcile의 기존 고정 REFERENCE_ONLY pin/license와 solver DEFER를 유지하며 새 외부 코드/dependency는 없다. 별도 archive Port이며 기존 전체 State Port의 부분 대체가 아니다. 현재 제품 권위/활성 writer는 연결하지 않았다. [결정](../../implementation/surfer-2026-10-27/execution/r2-08-history-decisions.md)·[보고서](../../implementation/surfer-2026-10-27/execution/r2-08-history-increment.md).


## 2026-11-02 Surfer bounded Core 조회·증분 row owner

Isolated surfer.knowledge-rows.v1 Core owner implemented with explicit lookup View/shared pure transition,immutable input/artifact/epoch/snapshot/command rows and small metadata CAS. Existing full-state owner reuses the same validators without a partial State shim. REPEATABLE READ READ ONLY closure loads true numeric heads/current inputs/footprints/transitive dependencies;stale current payload is withheld.1000 inactive512-character revisions of one EPISODE identity and every command receipt preserved across restart;active snapshot unchanged,selected surfer_rows rows4→4/selects4→4/read mutations0. This is kernel currentness only,Source currentness NOT_ASSESSED;no Source bridge/product writer activation,legacy403 aggregate cap/read contention remains.89 current checks(44 Contract/11 row PG/26 Source-v2 PG/8 readonly PG),16 new/1173 unique/1084 historical not rerun,compatibility84 historical. Initial8/10 exposed numeric ordering defect plus invalid fixture enum;second10/11 retained with1000-history pass and invalid empty policy footprint;final11/11/typecheck/lint/format/architecture pass.708 prior runtime:707 unchanged,1 shared Core refactor+3 new=711;dependency/model/account/production access0.118/116 owner/117 HTTP/UNKNOWN2/daily null preserved.M1 PASS3/PARTIAL25/NOT_EVALUATED1,whole M0-M3 incomplete.

기존 Core scope/currentness/footprint/witness·MVCC/safe transaction을 AUGMENT한다. 전체 State callback을 부분 자료로 구현하지 않는다. 기존 OSS 고정 pin/license/REFERENCE_ONLY·solver DEFER 불변,새 dependency0. Source/product owner 권위와 조립은 미완료다. [결정](../../implementation/surfer-2026-10-27/execution/r2-08-rows-decisions.md)·[보고서](../../implementation/surfer-2026-10-27/execution/r2-08-rows-increment.md).


## 2026-11-02 Surfer Source-row 동일 transaction 조립

Opt-in surfer.source-rows.v1 bridge now shares authenticated Source authority/heads/current SQL material-Evidence proof and common v2 validation with row Core/capture/binding in one Source-owned transaction. No partial State shim,nested connection/transaction or operating routing change. READ is REPEATABLE READ READ ONLY with no capture/watermark write;WRITE owner-only,expired/inflight facades guarded before/after SQL,caught write errors poison the outer transaction. Actual intake→capture→immutable Core/binding→snapshot→restart CURRENT verified;source/access/policy/epoch/Evidence/query/transitive-head changes block payload,coherent Source+Core MVCC across concurrent commits and Core+binding rollback tested.1000 real Source-bound512-character revisions of one history identity preserve all artifacts/bindings/receipts and active closure;row-table selected rows14→14/SELECT14→14/read mutations0;Source change then UNAVAILABLE with all history retained. Not latency improvement,1000 logical claims,new learning or full product acceptance.112 checks(Contract49/Source-row PG18/Core-row PG11/legacy-v2 PG26/readonly PG8),23 new/1196 unique/1084 historical not rerun;compatibility84 historical. Initial13/15 and type/lint failures preserved:tamper UNAVAILABLE expectation and synchronous public validation corrected;final18/18.711 prior runtime:707 unchanged/4 augmented+5 new=716;new migration150 isolated only,dependency/model/account/production access0.118/116 owner/117 HTTP/UNKNOWN2/daily null preserved;M1 PASS3/PARTIAL25/NOT_EVALUATED1,whole M0-M3 incomplete. Next lossless writer backfill/concurrent append fence,atomic routing/old-writer guard/preservation rollback and operating Ask/worker/performance acceptance.

기존 Source/MVCC/SQL proof·v2 basis validator·Core row owner·safe transaction을 AUGMENT한다. 공통 validator를 실제 두 profile이 재사용하며 기존 State Port는 부분 대체하지 않는다. 기존 OSS 고정 pin/license/REFERENCE_ONLY·solver DEFER와 guard 불변,새 dependency0. [결정](../../implementation/surfer-2026-10-27/execution/r2-08-row-source-decisions.md)·[보고서](../../implementation/surfer-2026-10-27/execution/r2-08-row-source-increment.md).


## 2026-11-02 Surfer writer backfill/fence·preservation suspension

Isolated surfer.storage-cutover.v1 implemented:legacy-v2 aggregates or matching sealed archive→immutable staged copy/cursor CAS→full verification→atomic row activation. Original both aggregates/root metadata/all8 record kinds retained,v2 active pointer selected/v1 pointer archived,exact legacy detached command replay compatible. DB statement shared advisory gate plus project route guards drain old writers/reject stale RR writers;legacy current readers and both writers blocked during COPY;ROWS fences old adapters,SUSPENDED retains bounded Source reader and all rows while stopping writes. Abort preserves stage/resumes legacy only before activation. Mixed pre-upgrade stores remain CONFLICT with no auto-selection. Mid-copy/activation rollback,admin revocation/concurrent cursors/route CAS and lost copy+activation commit acknowledgements resolved by read-only inspect verified.1000 actual post-cutover Source-bound512-character history revisions/artifact-binding-command receipts retained across suspension;complete hypothetical v1 history exceeds unchanged JSON guard,no down-conversion.129 current checks(54 Contract/12 cutover PG/26 legacy-v2 PG/18 Source-row PG/11 Core-row PG/8 readonly PG),12 new/1208 unique/1079 historical not rerun;compatibility84 historical. Initial9/11 and second10/11 fixture failures preserved:duplicate publication expected-null and incomplete hypothetical downgrade bodies corrected.716 prior runtime714 unchanged/2 augmented+3 new=719,migration151 isolated only,dependency/model/account/production access0.118/116 owner/117 HTTP/UNKNOWN2/daily null and M1 PASS3/PARTIAL25/NOT_EVALUATED1 preserved;whole M0-M3 incomplete. No operating assembly routing/deployment;COPY read unavailability/global-gate contention and actual Ask/worker/role grants/performance acceptance remain.

기존 history projector/sealed archive·Source/Core rows·safe transaction을 AUGMENT한다. 기존 OSS pin/license/REFERENCE_ONLY·solver DEFER 불변,새 외부 dependency0. 운영 dispatcher/role/배포 인수는 미완료다. [결정](../../implementation/surfer-2026-10-27/execution/r2-08-cutover-decisions.md)·[보고서](../../implementation/surfer-2026-10-27/execution/r2-08-cutover-increment.md).

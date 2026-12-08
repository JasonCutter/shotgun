# Shotgun Agent Working Rules

이 파일은 Shotgun 저장소 전체에 적용한다.

## 0. 현재 개발 전략 — ADR-173

[2026-12-08 Surfer U4 운영 단일 엔진 전환 완료](docs/implementation/surfer-2026-10-27/execution/u4-operating-cutover-2026-12-08.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u4-operating-cutover-2026-12-08-verification.json)

로컬 운영 DB 175·176과 Surfer 전용 로그인을 적용했다. 기존 Vampire 앱 로그인은 두 운영 DB에서 차단됐다. Surfer가 일반 Ask와 기존 문서 등록 이력을 제공하며, 운영 전환을 완료했다.

[2026-12-08 Surfer U4 운영 단일 엔진 전환 착수](docs/implementation/surfer-2026-10-27/execution/u4-operating-readiness-2026-12-08.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u4-operating-readiness-2026-12-08-verification.json)

운영 DB 174를 읽기 전용으로 점검했다. 격리 복사본에서 175·176 적용과 복귀를 확인했고 핵심 테이블 20개, 원문 2개, 모델 사용 청구 2,087건을 보존했다. 격리 전환·복귀 12/12와 Vampire 이관·호환 회귀 4/4를 통과했다. 후속 격리 시험에서 기존 소유자와 전용 DB 로그인으로 운영 모드 READY와 별도 사용 원장 연결을 확인했다. 운영 앱의 관리자 연결 분리와 배포 후보 확정이 남아 있다.

[2026-12-08 Surfer U3 학습 인수와 실제 모델 Ask](docs/implementation/surfer-2026-10-27/execution/u3-gate-arrival-stage3-2026-12-08.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-gate-arrival-stage3-2026-12-08-verification.json)

U3 학습 인수를 완료했다. 봉인된 8월 독립 16/16과 자정 경계 8/8, 격리 등록과 재시작 후 일반 Ask의 실제 DeepSeek 3건을 확인했다. 모델 원응답은 세 건 모두 보류였고 제품은 검증된 규칙 판정과 원문 인용을 제공했다. 원문 개정 중 발행 차단을 확인했고 U4 운영 전환은 대기 중이다.

[2026-12-08 Surfer U3 2단계 실제 도착 기록 학습과 반례 수정](docs/implementation/surfer-2026-10-27/execution/u3-gate-arrival-stage2-2026-12-08.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-gate-arrival-stage2-2026-12-08-verification.json)

미국 교통통계국의 1월 기록 32건에서 초기 규칙을 유도해 3월 독립 평가 16/16과 일반 Ask 원문 판정 2건을 확인했다. 5월 실제 반례 8건으로 기존 규칙을 격리하고 수정 후보의 개발 32/32·반례 8/8·3월 회귀 16/16을 검증했다. U3 2단계는 완료했고 8월 독립 자료는 봉인 상태다.

[2026-12-08 Surfer U3 1단계 원문 근거와 평가 봉인](docs/implementation/surfer-2026-10-27/execution/u3-gate-arrival-stage1-2026-12-08.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-gate-arrival-stage1-2026-12-08-verification.json)

King County 정기 점검 8,000건에 위험 등급·좌석 범위·직전 1년 이력을 더해도 동일 입력에서 처분이 다른 그룹 36개를 확인했다. 기존 규칙은 격리 상태다. 미국 교통통계국의 실제 도착 게이트 기록을 개발 32건·최초 독립 16건·반례 8건·최종 독립 16건으로 분리해 봉인했다. U3 1단계를 완료했고 최종 채점은 0건이다.

[2026-12-08 Surfer King County 실제 반례와 인수 후속 10턴](docs/implementation/surfer-2026-10-27/execution/u3-king-county-counterexample-ten-turns-2026-12-08.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-king-county-counterexample-ten-turns-2026-12-08-verification.json)

정기 점검 8,000건에서 기존 규칙과 실제 처분이 다른 61건을 확인했다. 공식 원문의 반례로 규칙을 격리했고 새 일반 Ask 2건에서 적용을 보류했다. 독립 자료 16건을 봉인했으며 수정 규칙을 확보하지 못했다. 혼합 Ask 단독·병행 p95는 2.074초와 2.817초였다. 이번 후보의 Windows 단기 시험은 493.1초 동안 Ask 44건·등록 3건을 처리했고, 유휴 최고 2,949.91 MiB·부하 최고 2,952.11 MiB였다. 격리 전환·복귀 12/12를 확인했고 U3 전체 인수와 U4 운영 전환은 보류했다.

[2026-12-07 Surfer King County 독립 학습과 인수 10턴](docs/implementation/surfer-2026-10-27/execution/u3-king-county-ten-turns-2026-12-07.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-king-county-ten-turns-2026-12-07-verification.json)

King County 최초 독립 13/16·보류 3건 이후 위반 유형 후보가 별도 11월 자료 16/16으로 격리 등록됐다. 새 일반 Ask 두 건의 판정·인용과 평가 원문 개정 후 중단을 확인했다. 단독·병행 p95는 1.930초와 3.234초였다. 첫 Windows 시험은 유휴 3,168.00 MiB로 156.6초에 중단됐다. Docker 재시작 후 Windows에서 7200.0초, Ask 604건·등록 31건, 유휴 최고 2,929.59 MiB·부하 최고 2,929.06 MiB였다. 격리 전환·복귀 12/12를 확인했고 U3 전체 인수와 U4 운영 전환은 보류했다.

[2026-12-06 Surfer 공개 점검 추가 근거와 Ask 원문 읽기](docs/implementation/surfer-2026-10-27/execution/u3-ask-source-material-2026-12-06.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-ask-source-material-2026-12-06-verification.json)

시카고 공개 원장의 보류 10건을 대조했고 처분이 갈리는 고위험 식당 4건을 확인했다. King County 개발 32건과 독립 16건을 봉인했다. 검증된 읽기 전용 원문을 재사용한 Ask의 단독·병행 합산 p95는 1.972초와 2.895초였다. 회차별 기준은 단독 3/3회, 병행 3/3회가 충족했다. U3 전체 인수와 U4 운영 전환은 보류했다.

[2026-12-06 Surfer 현장 관측과 2026년 최초 독립 평가](docs/implementation/surfer-2026-10-27/execution/u3-u4-witnessed-followup-ten-turns-2026-12-06.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-u4-witnessed-followup-ten-turns-2026-12-06-verification.json)

2026년 봉인 원문은 첫 독립 평가 6/16, 보류 10건, 확정 오판 0건이었다. 현재 관측값의 분류 상한은 15/16이다. 2.900초 기준은 단독 3/3회, 병행 1/3회가 충족했다. 직전 후보의 32 MiB PostgreSQL 프로필은 Windows 2시간 시험을 통과했다. 이번 후보는 같은 프로필로 약 8분 동안 Ask 44건과 등록 3건을 처리했다. 격리 전환·복귀 12/12를 확인했고 U3 전체 인수와 U4 운영 전환을 보류했다.

[2026-12-06 Surfer 점검 근거·Ask·노트북 보완 10턴](docs/implementation/surfer-2026-10-27/execution/u3-u4-inspection-recovery-ten-turns-2026-12-06.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-u4-inspection-recovery-ten-turns-2026-12-06-verification.json)

실제 점검의 이전 실패 2건을 개발에서 바로잡았다. 새 2025년 독립 평가 6/16과 관측값 상한 14/16을 확인했으며 2026년 예비 평가는 봉인했다. 병행 Ask 합산 p95는 2.946초로 2/3회 통과했다. 선택형 32 MiB PostgreSQL 프로필에서 Windows 2시간과 Ask 608건·등록 31건을 완료했다. 격리 전환·복귀 12/12를 확인했고 U3 전체 인수와 U4 운영 전환은 보류했다.

[2026-12-06 Surfer 실제 점검 전체 원문과 단일 엔진 인수 10턴](docs/implementation/surfer-2026-10-27/execution/u3-u4-full-inspection-ten-turns-2026-12-06.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-u4-full-inspection-ten-turns-2026-12-06-verification.json)

시카고 전체 위반 문단으로 학습해 새 독립 평가 14/16과 일반 Ask 원문 인용·개정 시 발행 차단을 확인했다. 병행 Ask p95는 3.232초이며 유휴 메모리 초과로 Windows 재시험은 6,938.8초에 중단했다. 격리 전환·복귀 12/12와 라우팅 104/104를 통과했다. U3 전체 인수와 U4 운영 전환은 보류했다.

[2026-12-06 Surfer 실제 점검 학습과 단일 엔진 전환 판정](docs/implementation/surfer-2026-10-27/execution/u3-u4-chicago-field-acceptance-2026-12-06.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-u4-chicago-field-acceptance-2026-12-06-verification.json)

시카고 실제 점검·재점검 81쌍에서 독립 평가 12/16·10/16·8/16을 기록했다. 반례 한 건의 판정을 바로잡았고 일반 Ask의 두 원문 인용과 격리 전환·복귀 12/12를 확인했다. 단독 혼합 Ask p95는 2.263초, 병행은 3.876초였다. 학습과 병행 지연 기준이 미달해 U3 전체 인수와 U4 운영 전환을 보류했다.

[2026-12-05 Surfer 서술형 재검 학습과 단일 엔진 전환 5단계](docs/implementation/surfer-2026-10-27/execution/u3-u4-narrative-five-2026-12-05.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-u4-narrative-five-2026-12-05-verification.json)

공식 지침 기반 승강기 기록에서 두 반례를 저장하고 수정판 34/34·별도 16/16과 자연어 Ask의 판정·인용을 확인했다. 격리 Vampire 원장의 활성 읽기와 쓰기를 함께 이관·복귀했고 진행 중 Ask 한 건의 단일 시도와 이력 보존을 확인했다. U3 전체 인수와 U4 운영 전환은 보류했다.

[2026-12-05 Surfer 철판 결함 학습과 Vampire 이관 시험](docs/implementation/surfer-2026-10-27/execution/u3-u4-steel-vp-handoff-2026-12-05.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-u4-steel-vp-handoff-2026-12-05-verification.json)

철판 실측을 업로드해 최초 평가 16/16과 반례 수정 후 별도 평가 16/16을 확인했다. 격리 Vampire 원장 11개 테이블의 쓰기 권한 이관·복귀와 원문·관계·답변 이력 보존을 검증했다. U3 전체 인수와 U4 운영 전환은 보류했다.

[2026-12-05 Surfer 개정 자동화와 단일 엔진 인수 10턴](docs/implementation/surfer-2026-10-27/execution/u3-u4-automatic-ten-turns-2026-12-05.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-u4-automatic-ten-turns-2026-12-05-verification.json)

서술형·CSV에서 승인된 개정판의 자동 재평가와 재시작 복구를 확인했다. 혼합 Ask p95는 2.437초로 세 회차 모두 목표를 충족했다. 최종 Windows 2시간 시험은 Ask 604건·등록 31건을 완료했고, 기존 기능 회귀 13건과 격리 전환·복귀 12건을 통과했다. 새 분야 검증과 운영 Vampire 저장소 소유권 이관이 남아 U3 전체 인수와 U4 정식 전환을 보류했다.

[2026-12-05 Surfer 수정 규칙의 개정판 재평가](docs/implementation/surfer-2026-10-27/execution/u3-replacement-requalification-2026-12-05.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-replacement-requalification-2026-12-05-verification.json)

개정 평가 원문의 15/16은 적용 중단을 유지했고, 별도 실측의 16/16은 저장된 평가 기록으로 재시작 후 등록을 재개했다. 이전 평가 표본을 다시 제출한 요청은 거절했다. U3 전체 인수와 U4 정식 전환은 보류했다.

[2026-12-05 Surfer 수정 규칙의 평가 원문 개정 처리](docs/implementation/surfer-2026-10-27/execution/u3-replacement-evaluation-revision-2026-12-05.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-replacement-evaluation-revision-2026-12-05-verification.json)

수정 규칙을 승인된 광학 검사 독립 평가 원문의 판본과 연결했다. 기존 저장소와 행 저장소 모두 평가 원문 개정 중 이전 규칙의 답변 발행을 차단했고, 새 일반 Ask와 재시작 뒤에도 적용을 중지했다. U3 전체 인수와 U4 정식 전환은 보류했다.

[2026-12-04 Surfer 표준 업로드와 Vampire 워커 통합](docs/implementation/surfer-2026-10-27/execution/u3-u4-optical-report-host-2026-12-04.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-u4-optical-report-host-2026-12-04-verification.json)

승인된 광학 검사 서술형 파일을 표준 업로드해 원문 위치 96곳, 최초 평가 16/16, 실제 반례 수정 회귀 33/33과 별도 평가 16/16을 확인했다. Surfer 호스트가 기존 Vampire 워커를 관리하며, 기능 회귀 13/13과 격리 저장소 전환·복귀 12/12를 통과했다. U3 전체 인수와 U4 정식 전환은 보류했다.

[2026-12-04 Surfer 실측 반례 수정과 이관 준비](docs/implementation/surfer-2026-10-27/execution/u3-u4-measured-counterexample-2026-12-04.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-u4-measured-counterexample-2026-12-04-verification.json)

공개 선별 실측의 실제 반례에서 같은 규칙의 오판·격리·수정판 적용을 일반 Ask로 확인했다. 수정 회귀 33/33과 독립 16/16을 통과했다. 혼합 Ask 36건의 p95는 2.699초다. 정규화 관측 경로를 검증했으며 U3 전체 인수와 U4 정식 전환은 보류했다.

[2026-12-04 Surfer 신규 유압 실측과 후속 10턴](docs/implementation/surfer-2026-10-27/execution/u3-u4-ten-turn-hydraulic-2026-12-04.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-u4-ten-turn-hydraulic-2026-12-04-verification.json)

FS1 안정 주기 원자료의 독립 평가 16/16과 자동 등록, 일반 Ask에서 시험대 범위 확인을 검증했다. 펌프의 활성 규칙을 수정할 실제 반례는 확보하지 못했다. 공식 TTC 사례의 규칙 격리와 수정은 재현했다. 최신 Windows 단독 2시간 시험은 Ask 596건·문서 등록 30건으로 통과했다. U3 전체 인수와 U4 정식 전환은 보류했다.

[2026-12-03 Surfer 혼합 Ask 최적화와 후속 5단계](docs/implementation/surfer-2026-10-27/execution/u3-u4-ask-latency-followup-2026-12-03.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-u4-ask-latency-followup-2026-12-03-verification.json)

혼합 Ask p95가 5.375초에서 2.850초로 줄었고 실제 모델로 원문·저장 해석·학습 규칙의 근거 3곳을 확인했다. 새 유압 펌프 후보는 독립 16건 전부 적용 보류로 등록하지 않았다. 격리 저장소 시험은 12/12였으며 U3 전체 인수와 U4 정식 전환은 보류했다.

[2026-12-03 Surfer U3·U4 후속 10턴 실행](docs/implementation/surfer-2026-10-27/execution/u3-u4-ten-turn-followup-2026-12-03.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-u4-ten-turn-followup-2026-12-03-verification.json)

새 철판 원문에서 실제 모델은 개발 31/32, 로컬 후보의 독립 평가는 14/16과 보강 후 14/16이었다. 기존 실제 반례 격리, 일반 Ask의 원문·규칙 결합 12/12와 격리 저장소 전환·복귀 12/12를 확인했다. 규칙 결합 p95는 5.78초였고 U3 전체 인수와 U4 정식 전환은 보류했다.

[2026-12-03 Surfer U3 수치 구간 학습과 일반 Ask 검증](docs/implementation/surfer-2026-10-27/execution/u3-certified-numeric-brackets-2026-12-03.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-certified-numeric-brackets-2026-12-03-verification.json)

승인된 건물 에너지 CSV의 독립 평가 16/16으로 수치 구간 6개를 등록했다. 2023년도 공시 재시험은 9/16에서 15/16으로 개선됐고, 새 2024년도 공시는 15/16이었다. 평가 원문 개정과 작성 반례 격리로 기존 규칙 적용이 중단됐다. U3 전체 인수와 U4 정식 전환은 대기 중이다.

[2026-12-03 Surfer U3 신규 CSV 원문 인수와 U4 저장소 리허설](docs/implementation/surfer-2026-10-27/execution/u3-cross-domain-original-csv-2026-12-03.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-cross-domain-original-csv-2026-12-03-verification.json)

뉴욕시 건물 에너지 CSV 원본의 독립 평가 15/16은 등록이 차단됐다. 85점 사례를 보강한 별도 16/16은 자동 등록됐고, 재시작 후 일반 Ask와 개정 뒤 적용 중단을 확인했다. 후속 연도 공시의 규칙 적용은 9/16이었다. 격리 저장소 전환·복구 12/12를 확인했으며 U3 전체 인수와 U4 정식 전환은 보류했다.

[2026-12-02 Surfer U3 Windows·WSL 3 GiB 노트북 재시험](docs/implementation/surfer-2026-10-27/execution/u3-windows-notebook-v2-retest-2026-12-02.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-windows-notebook-v2-retest-2026-12-02-verification.json)

Ask 대화 목록의 500개 경계 오류를 수정했다. 새 프로파일에서 2시간 연속으로 일반 Ask 568건과 문서 등록 29건을 완료했다. 유휴 최고 2,801.21 MiB와 부하 최고 2,798.62 MiB로 노트북 시험을 통과했다. 원문 학습의 추가 문서 유형과 U4 전환은 대기 중이다.

[2026-12-02 Surfer U3 공보 전문 학습과 노트북 장시간 검증](docs/implementation/surfer-2026-10-27/execution/u3-full-archive-learning-soak-2026-12-02.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-full-archive-learning-soak-2026-12-02-verification.json)

NOAA 일반 공보 전문과 개정 자료를 사용한 기술 토의문이 각 16/16으로 자동 등록됐고 재시작 뒤 일반 Ask에서 재사용됐다. 노트북의 장시간 시험은 유휴 기준 초과로 조기 종료했다. 단일 시험 DB의 저메모리 설정에서도 유휴 기준을 초과해 U3 전체 인수와 U4 전환을 보류했다.

[2026-12-02 Surfer U3 NOAA 공보 규칙 학습과 노트북 유휴 메모리](docs/implementation/surfer-2026-10-27/execution/u3-nhc-advisory-learning-idle-2026-12-02.md) · [검증](docs/implementation/surfer-2026-10-27/execution/u3-nhc-advisory-learning-idle-2026-12-02-verification.json)

과거 공보 발췌의 실제 모델 제안은 별개 폭풍 평가 16/16으로 자동 등록됐고 재시작 뒤 일반 Ask에서 적용됐다. 공유 WSL을 포함한 두 단기 유휴 측정은 기준 이내였다. 장시간 유휴와 더 자유로운 원문 형식의 인수는 남았다.

### 2026-10-12 VP 전체 연속 구현 승인

[후속 사용자 지시](docs/implementation/vp-full-completion-2026-10-12/execution-directive.md)와 [Master Plan](docs/implementation/vp-full-completion-2026-10-12/master-execution-plan.md)을 적용한다. A3와 VP-03~11의 비파괴적 개발·격리 검증은 승인됐다. 아래의 과거 VP-06/07 개발 STOP은 이 범위에서 대체되며, 역사 기록은 보존한다. 실제 AI 검증은 기존 인가 credential·egress·전역 예산이 유효한 격리 workload에서만 가능하다. 동결 72/432/B12·B 잔여24·Gold-B-7 보존, 운영 권위·데이터·release 안전 경계와 별도 merge 승인은 유지한다. v6·0.9 현행 정책은 이번 기능 보완에서 유지하고 v11 활성화·SSC·새 모델 채택은 자동 승인으로 해석하지 않는다. 사용자 개별 지식 검토는 추가하지 않는다.

[ADR-173](docs/architecture/adr/ADR-173-product-first-development-and-evaluation-trust-strategy.md)의 사용자 승인 전략에 따라 `제품 인수 결과 → 평가 신뢰성 → 실제 병목 → 관련 OSS 재사용 판단 → 최소 구현 → Gate 검증` 순서로 작업한다. 방법은 목표·완료 기준·기존 안전 경계 안에서 실행 에이전트가 선택하고, 요청서보다 나은 수정·절충과 검증 결과를 보고한다. 사용자의 명시적 제약과 아래의 필수 Contract·OSS·안전 Gate는 유지한다.

VP의 자료 투입/질문 두 동작, VP Ledger·SourceVersion·Evidence·권한·예산·복구·멱등성은 보존한다. 후보/동결 점수, anchor 위치, 높은 confidence를 인증된 의미 정답이나 객관적 Fact로 보고하지 않는다. 빈 품질 분모는 N/A이고 원본 선언 안정성·발행 안정성을 구분한다.

VP-05의 평가 신뢰성과 제품 병목이 입증될 때까지 prompt/schema 즉흥 변경, SSC 연속 설계, 새 모델 비교·대량 재실험은 HOLD다. B v1 잔여 24회와 중지된 평가 draft는 자동 재개하지 않는다. v11·0.9 gate 유지, Gold-B-7·운영 정책·생산 데이터·권위 변경·push/PR/merge·VP-06은 별도 명시적 승인 대상이다. 문서 정비 승인과 이 실행 승인을 혼동하지 않는다.

ADR-173은 기존 ADR 전체를 폐기하지 않는다. 로컬 사용자 승인과 Git `main`의 Canonical 게시 상태를 구분하고, [정합성 정리](docs/implementation/development-strategy-reset-2026-10-10/reconciliation.md)의 절별 변경 관계를 따른다.

## 1. 기준 문서와 우선순위

Stage 구현 또는 완료 판정 전에 다음 문서를 확인한다.

1. Canonical ADD와 관련 ADR
2. `docs/architecture/module-architecture/shotgun-module-architecture-add.md`
3. `docs/architecture/module-architecture/open-source-role-matrix.md`
4. `docs/implementation/README.md`
5. `docs/implementation/implementation-roadmap.md`
6. `docs/implementation/oss-integration-roadmap.md`
7. `docs/implementation/oss-evaluation-plan.md`
8. `docs/implementation/definition-of-done.md`
9. `docs/shotgun_reference_architecture_strategy_ko.html`

문서가 충돌하면 다음 순서로 판단한다.

1. Canonical·Evidence·Approval·Claim/Fact·Action 안전 경계
2. Module Architecture의 Port·Adapter·데이터 소유권
3. 검증된 OSS의 재사용 가능성
4. 구현 속도와 코드량 절감
5. 고급 UX와 운영 편의

과거 문서의 “핵심 엔진” 또는 “채택” 표현은 최신 Module Architecture와
Implementation Plan에 맞춰 Module·Adapter·Extract 단위로 해석한다. OSS의 전체
Runtime이나 내부 DB를 Shotgun 공통 경계로 승격하지 않는다.

## 2. 필수 개발 순서

모든 Stage와 Module 작업은 다음 순서를 지킨다.

1. 관련 ADD·ADR, Stage 목표, Target Module·Port와 완료 기준 확인
2. 해당 Stage의 기존 검증 자료와 OSS·레퍼런스 후보 검토
3. 후보별 재사용 방식 결정 및 기록
4. 결정된 경계 안에서 구현
5. Contract·Golden Corpus·보안·교체 검증
6. OSS Integration Gate를 포함한 Definition of Done 판정

즉, 기본 흐름은 다음과 같다.

아래 흐름은 §0에서 필요성이 확인된 구현 범위 안에 적용한다. 연구 후보가 제안되었다는 이유만으로 보류된 기술 실험을 착수하지 않는다.

`관련 OSS 검토 → 재사용 방식 결정 → 구현 → Contract 검증`

OSS 검토 없이 모든 기능을 처음부터 새로 구현한 작업은 완료로 판정하지 않는다.

## 3. 검증된 4개 레퍼런스

다음 레퍼런스는 단순 아이디어 후보가 아니라 기존 검증 자료가 있는 우선 재사용
대상이다. 관련 Stage에서 처음부터 일반 후보 탐색을 반복하지 말고 기존 검증
보고서·채택 매트릭스·PoC를 출발점으로 사용한다.

- `garrytan/gbrain`: Job·Fact·Search·Graph·Timeline·MCP·Discovery·Migration
- `lucasastorian/llmwiki`: HTML/XLSX 변환, Highlight·Annotation, Lint,
  Watcher·Reconcile
- `ddsyasas/llm-wiki`: Source Intake, Ask·Chat, Cost·Model·Settings,
  Action 중심 UX
- Inkeep OpenKnowledge: Visual/Source 보존 원칙, 2D Graph, Agent Activity,
  Burst Diff, Entity Vault

기존 검증 완료는 기술적 가치와 우선순위의 증거다. 실제 코드를 통합할 때 필요한
정확한 upstream commit, license, security, maintenance와 Contract 검증까지
자동으로 면제하는 것은 아니다.

레퍼런스별 기본 경계는 다음과 같다.

- gbrain은 관련 Brain·Execution 기능의 최우선 재사용 대상이지만 전체 Runtime과
  DB 모델을 Shotgun Kernel·Canonical로 사용하지 않는다.
- lucas는 필요한 변환·Evidence·Validation 부품을 독립 Package로 추출하는 방식을
  우선하며 SQLite·FTS·VaultFS·MCP CRUD 전체 Runtime은 제외한다.
- ddsyasas는 UX·View Model만 활용하며 기존 Backend·SQLite·ingest/query/lint·LLM
  client를 다시 도입하지 않는다.
- OpenKnowledge는 UI·검토 패턴을 활용하며 전체 Runtime, Canonical Markdown/Yjs,
  Git·MCP 중복 엔진은 제외한다. Yjs는 별도 결정 전 `DEFER`다.

## 4. Integration Decision

각 관련 후보는 구현 전에 다음 중 하나로 판정한다.

- `ADOPT`: 공식 Package를 Port 뒤에서 사용
- `EXTRACT`: 필요한 코드만 독립 Package로 추출·개작
- `AUGMENT`: 검증된 코드·패턴에 Shotgun 계약과 정책을 보완
- `REFERENCE_ONLY`: 설계·UX·Test 패턴만 참고
- `DEFER`: 현재 Stage에서는 연기하고 재평가 조건 기록
- `REJECT`: 범위·품질·보안·라이선스·결합도 문제로 제외
- `NO_RELEVANT_OSS`: 관련 후보가 없으며 조사 범위와 근거를 기록

결정 기록에는 최소한 다음을 포함한다.

- 공식 Repository URL
- 검토한 Version·Tag·Commit
- Target Stage·Module·Port
- 포함 범위와 제외 범위
- License·Security·Maintenance 상태
- Prototype·Golden Corpus·Benchmark 결과
- Adapter·Extract·Fork 경계
- Migration·Rollback·Replacement 방법
- Open-source Role Matrix 갱신 여부

`ADOPT`, `EXTRACT`, `AUGMENT`는 정확한 Version·Commit과 Lockfile을 고정한다.
`latest`, 고정하지 않은 Branch 또는 자동 Major Upgrade를 Production 기준으로
사용하지 않는다.

## 5. 신규 직접 구현 조건

관련 OSS가 있으면 다음 중 하나 이상의 근거가 확인될 때만 직접 구현한다.

- 관련 기능을 제공하는 후보가 없음
- Canonical·Evidence·Approval·Action 경계를 위반함
- License 또는 Security Gate를 통과하지 못함
- Port·Adapter·Fork Boundary로 격리할 수 없음
- Golden Corpus·Benchmark 필수 기준을 충족하지 못함
- 유지보수·Migration·Rollback 위험이 직접 구현보다 큼

“익숙하지 않다”, “직접 만드는 편이 빠를 것 같다”, “작은 기능이다”는 재사용
검토 생략 근거가 아니다.

신규 구현 Issue·PR에는 검토 후보, 재사용 불가 이유, 교체 가능한 Port, Contract
Test, 향후 교체 조건과 Rollback을 기록한다.

후보가 `BLOCKED` 상태이면 조용히 자체 구현으로 우회하지 않는다. Stage를
`BLOCKED`로 표시하거나 근거와 승인된 `DEFER` 결정을 남긴다.

## 6. Shotgun이 계속 소유하는 경계

OSS를 사용해도 다음 의미와 권한은 Shotgun이 소유한다.

- Stable `Source`·`SourceVersion`·`OriginalAsset`
- `EvidenceSpan`과 Source Map
- Candidate·Provenance·Validation
- User Directive·Fact Priority·Conflict
- Draft ChangeSet·Approval·Canonical Write
- Claim·Fact 분리와 HistoryEvent
- Compiled Truth Projection 의미
- Risk Decision·Action Approval·Audit
- Module Contract와 Connector Runtime의 상위 의미

OSS 내부 Type·Schema·DB ID를 공통 Contract나 Canonical ID로 노출하지 않는다.

## 7. 검증과 완료 판정

채택·추출·교체한 Adapter는 공통 Contract Test를 통과해야 한다. 이 Test는 생략할
수 없다.

변경 범위에 따라 다음을 추가한다.

- Golden Corpus Test: 변환·Evidence·검색 품질 변경
- Replay·Idempotency Test: Event·Job·Side Effect 변경
- Security·Approval Negative Test: 권한·Canonical·Action 경계 변경
- Adapter Replacement Test: OSS 채택·추출·교체 변경
- Migration·Rollback 연습: 데이터·Version·Runtime 변경

Stage는 Module·Flow·Product·Architecture·OSS Integration Gate를 모두 통과해야
`COMPLETE`다. 다음은 `COMPLETE_WITH_LIMITS`로 우회할 수 없다.

- 관련 OSS 검토를 생략한 신규 구현
- Version·License가 불명확한 OSS 채택
- 채택 OSS의 Contract Test 미실행
- Canonical·Approval·Evidence·Action 안전 경계 위반

다음 Stage로 넘어가기 전에 이전 Stage의 Critical Path와 필수 OSS Evaluation이
완료되었거나 명시적인 `DEFER` 상태여야 한다.

Stage 0~2는 OSS Integration Gate 도입 전에 구현되었으므로 Stage 3 착수 전에
현재 기준으로 소급 검토한다. 기존 구현을 무조건 폐기하지 않고, 유지·교체·보완
결정을 증거와 함께 기록한다.

## 8. 완료 보고

Stage 완료 보고에는 최소한 다음을 포함한다.

- 구현 범위와 제외 범위
- 검토한 OSS 후보
- 후보별 Integration Decision
- 채택 Version·Commit·License
- 직접 구현 범위의 OSS 재사용 불가 근거
- 통과한 Contract·Golden Corpus·Security·Replacement Test
- Migration·Rollback
- 알려진 제한과 다음 Stage에 전달할 Contract Version

이 정보가 없으면 “완료”라고 보고하지 않는다.

# Arche

[홈](https://hemidemi.github.io/) · [전체 분석과 검색](https://hemidemi.github.io/archive/)

공식 발표를 대조해 무엇이 달라졌는지 짚는 한국어 분석 블로그입니다.

## 발행 규칙

- 발행이 확정된 Markdown만 `articles/`에 둡니다. 초안과 비공개 기록은 이 공개 저장소 밖에 둡니다.
- 글마다 `layout: analysis`, 영구적인 `id`와 `permalink: /articles/…/`, `type: analysis`, `visibility: public`, `status: published`를 적습니다. `title`, 한 문장 `summary`, 최초 발행 시각 `published_at`(시간대가 있는 초 단위 ISO 8601 문자열), 주제 `axis`, 실제 인용 기관의 명칭·약칭 배열 `source_orgs`를 기록합니다. 관련 보도와 원자료를 구별합니다.
- 주제는 **자본의 흐름 / 산업과 기술의 변화 / 정책과 제도 / 사람들의 소비 변화** 중 하나입니다. 글 종류 `kind`는 **일간 / 주간 / 월간 / 연간** 중 실제 분류가 확인된 경우에만 넣습니다.
- 글 본문은 `<!-- arche:body -->`와 `<!-- arche:end -->` 사이에 씁니다. 원출처 링크와 정정 이력은 그 뒤에 둡니다. 제목은 머리말 한 곳에서 정할 수 있습니다.
- 홈과 전체 목록은 원고를 읽어 최초 발행 시각순으로 생성됩니다. 같은 글의 제목·본문을 바꾸거나 파일명을 변경해도 **기존 주소와 최초 발행 시각은 바꾸지 않습니다.** 통계 기관이 새 발표본을 낸 일은 분석 내용입니다. 우리 글의 중요한 오류를 고친 경우에는 `updated_at`과 `corrections`(각 항목 `at`, `note`)로 언제 무엇을 왜 고쳤는지 독자에게 남깁니다.
- 홈 대표는 선택 사항입니다. `_data/feature.yml`에 실제 발행 글의 `permalink`와 독자가 **지금 먼저 읽을 이유** `reason`을 함께 적습니다. 이유가 사라지면 두 값을 비웁니다. 대표는 홈 최근 목록에서만 중복을 빼며, 전체 목록과 검색에서는 원래 순서를 지킵니다.
- 검색은 제목·요약·현재 본문·주제·기관명을 대상으로 합니다. 홈에서 검색하면 [전체 분석](https://hemidemi.github.io/archive/)에 제목·최초 발행일·일치한 원문이 나옵니다. 글이 최근 목록을 넘어 쌓이고 서로 다른 주제·종류가 생기면 해당 필터를 표시합니다.

## 배포 전

이 저장소를 복제한 뒤 `git config --local core.hooksPath _checks`로 발행 전 검사를 켭니다. `git fetch origin` 후 `ruby _checks/publication.rb origin/main`으로 새 원고와 이전 발행본의 주소·시각을 비교할 수 있습니다. 훅을 켜면 `main`에 새로 공개될 각 커밋의 `articles/`도 검사합니다. 웹 편집기는 이 로컬 훅을 실행하지 않으므로, 초안은 처음부터 이 공개 저장소 밖에서 작성합니다.

GitHub Pages는 `main`의 루트에서 Jekyll로 빌드합니다. 배포 후 홈, 전체 분석 검색, 원래 글 주소 및 원기관 링크를 확인합니다.

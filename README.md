# Book Curation

YES24와 알라딘의 베스트셀러 데이터를 수집하고, 두 서점에서 공통으로 인기 있는 도서를 장르별로 보여주는 프로젝트입니다.

## 웹사이트

저장소의 `index.html`을 열면 장르별 큐레이션 사이트로 이동합니다.

- 종합도서
- 시
- 어른그림책

각 도서의 저자, 출판사, 출판일, 서점별 순위, 평점, 판매지표와 상품 링크를 확인할 수 있습니다.

> 실제 판매 부수는 공개되지 않으므로 YES24 판매지수와 알라딘 세일즈포인트를 사용합니다.

## 주요 파일

- `book-site/`: 장르별 큐레이션 웹사이트
- `*_crawler.py`: 서점별 데이터 수집기
- `crawl_category_overlaps.py`: 장르별 공통 도서 수집기
- `build_book_site_data.mjs`: 웹사이트 데이터 생성기
- `build_*excel.mjs`: 엑셀 결과 생성기
- `outputs/`: 생성된 엑셀 결과

## 사이트 데이터 다시 만들기

```powershell
node build_book_site_data.mjs
```


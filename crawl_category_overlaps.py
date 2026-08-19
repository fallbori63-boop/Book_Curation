#!/usr/bin/env python3
"""YES24/알라딘의 시·그림책 베스트셀러 공통 도서를 수집한다."""

from __future__ import annotations

import json
import re
import unicodedata
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path

from lxml import html


UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 Chrome/140.0 Safari/537.36"
)
CATEGORIES = {
    "시": {
        "yes_category": "001001046014003",  # 국내도서 > 소설/시/희곡 > 한국 시
        "aladin_cid": "50940",              # 국내도서 > 소설/시/희곡 > 시
    },
    "어른그림책": {
        "yes_category": "001001027024",     # 국내도서 > 유아 > 100세 그림책
        "aladin_cid": "73222",              # 국내도서 > 유아 > 100세 그림책
    },
}


def clean(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def fetch(url: str) -> bytes:
    request = urllib.request.Request(
        url, headers={"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"}
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read()


def first_text(node, xpath: str) -> str | None:
    values = node.xpath(xpath)
    if not values:
        return None
    value = values[0]
    if hasattr(value, "text_content"):
        value = value.text_content()
    value = clean(str(value))
    return value or None


def number(value: str | None, decimal: bool = False):
    if not value:
        return None
    match = re.search(r"\d[\d,]*(?:\.\d+)?", value)
    if not match:
        return None
    raw = match.group().replace(",", "")
    return float(raw) if decimal else int(float(raw))


def normalize_title(value: str) -> str:
    value = unicodedata.normalize("NFKC", value).lower()
    value = re.sub(r"\[[^]]+\]|\([^)]*(?:특별판|한정판|리커버)[^)]*\)\s*$", "", value)
    return re.sub(r"[^0-9a-z가-힣]", "", value)


def normalize_publisher(value: str | None) -> str:
    value = unicodedata.normalize("NFKC", value or "").lower()
    value = re.sub(r"주식회사|\(주\)|도서출판", "", value)
    return re.sub(r"[^0-9a-z가-힣]", "", value)


def crawl_yes24(category: str, limit: int = 200) -> list[dict]:
    books = []
    page_size = 80
    page = 1
    while len(books) < limit:
        params = {
            "categoryNumber": category,
            "pageNumber": page,
            "pageSize": page_size,
        }
        url = "https://www.yes24.com/product/category/bestseller?" + urllib.parse.urlencode(params)
        root = html.fromstring(fetch(url))
        title_nodes = root.xpath(
            "//a[contains(concat(' ',normalize-space(@class),' '),' gd_name ')]"
        )
        if not title_nodes:
            break
        before = len(books)
        for title_node in title_nodes:
            containers = title_node.xpath("ancestor::li[1]")
            if not containers:
                continue
            item = containers[0]
            product_url = urllib.parse.urljoin(url, title_node.get("href", ""))
            if any(book["product_url"] == product_url for book in books):
                continue
            rank_text = first_text(
                item,
                ".//*[contains(concat(' ',normalize-space(@class),' '),' ico ') "
                "and contains(concat(' ',normalize-space(@class),' '),' rank ')][1]",
            )
            authors = [
                clean(x.text_content())
                for x in item.xpath(
                    ".//*[contains(concat(' ',normalize-space(@class),' '),' info_auth ')]//a"
                )
                if clean(x.text_content())
            ]
            publisher = first_text(
                item,
                ".//*[contains(concat(' ',normalize-space(@class),' '),' info_pub ')]//a[1]",
            )
            publication_date = first_text(
                item,
                ".//*[contains(concat(' ',normalize-space(@class),' '),' info_date ')][1]",
            )
            books.append(
                {
                    "rank": number(rank_text) or len(books) + 1,
                    "title": clean(title_node.text_content()),
                    "authors": authors,
                    "publisher": publisher,
                    "publication_date": publication_date,
                    "sales_index": number(
                        first_text(item, ".//*[contains(@class,'saleNum')][1]")
                    ),
                    "rating": number(
                        first_text(item, ".//*[contains(@class,'rating_grade')]/em[contains(@class,'yes_b')][1]"),
                        decimal=True,
                    ),
                    "review_count": number(
                        first_text(item, ".//*[contains(@class,'rating_rvCount')]//*[contains(@class,'txC_blue')][1]")
                    ),
                    "product_url": product_url,
                }
            )
        if len(books) == before:
            break
        page += 1
    return books[:limit]


def crawl_aladin(cid: str, limit: int = 200) -> list[dict]:
    books = []
    page_size = 50
    page = 1
    while len(books) < limit:
        params = {
            "BestType": "Bestseller",
            "BranchType": "1",
            "CID": cid,
            "ViewRowsCount": page_size,
            "ViewType": "Detail",
            "page": page,
        }
        url = "https://www.aladin.co.kr/shop/common/wbest.aspx?" + urllib.parse.urlencode(params)
        root = html.fromstring(fetch(url))
        boxes = root.xpath("//div[contains(concat(' ',normalize-space(@class),' '),' ss_book_box ')]")
        if not boxes:
            break
        for box in boxes:
            title_nodes = box.xpath(".//a[contains(concat(' ',normalize-space(@class),' '),' bo3 ')][1]")
            if not title_nodes:
                continue
            title_node = title_nodes[0]
            product_url = urllib.parse.urljoin(url, title_node.get("href", ""))
            if any(book["product_url"] == product_url for book in books):
                continue
            info_line = next(
                (clean(li.text_content()) for li in box.xpath(".//li") if re.search(r"\|\s*\d{4}년\s*\d{1,2}월", clean(li.text_content()))),
                None,
            )
            authors = publisher = publication_month = None
            if info_line:
                parts = [clean(part) for part in info_line.split("|")]
                idx = next((i for i, part in enumerate(parts) if re.fullmatch(r"\d{4}년\s*\d{1,2}월", part)), None)
                if idx is not None and idx >= 2:
                    authors, publisher = parts[idx - 2], parts[idx - 1]
                    match = re.fullmatch(r"(\d{4})년\s*(\d{1,2})월", parts[idx])
                    if match:
                        publication_month = f"{int(match.group(1)):04d}-{int(match.group(2)):02d}"
            books.append(
                {
                    "rank": len(books) + 1,
                    "title": clean(title_node.text_content()),
                    "authors": authors,
                    "publisher": publisher,
                    "publication_month": publication_month,
                    "sales_point": number(first_text(box, ".//*[contains(@class,'sales_point')][1]")),
                    "rating": number(first_text(box, ".//*[contains(@class,'star_score')][1]"), decimal=True),
                    "review_count": number(first_text(box, ".//a[contains(@href,'CommentReview')][1]")),
                    "product_url": product_url,
                }
            )
        page += 1
    return books[:limit]


def find_matches(yes_books: list[dict], aladin_books: list[dict], limit: int = 10) -> list[dict]:
    yes_index: dict[str, list[dict]] = {}
    for book in yes_books:
        yes_index.setdefault(normalize_title(book["title"]), []).append(book)
    matches = []
    used_yes = set()
    for aladin in aladin_books:
        candidates = yes_index.get(normalize_title(aladin["title"]), [])
        same_publisher = [
            book for book in candidates
            if normalize_publisher(book["publisher"]) == normalize_publisher(aladin["publisher"])
            and book["product_url"] not in used_yes
        ]
        if not same_publisher:
            continue
        yes = min(same_publisher, key=lambda book: book["rank"])
        used_yes.add(yes["product_url"])
        avg_rating_values = [x for x in (yes["rating"], aladin["rating"]) if x is not None]
        matches.append(
            {
                "title": yes["title"],
                "yes24": yes,
                "aladin": aladin,
                "average_rank": (yes["rank"] + aladin["rank"]) / 2,
                "average_rating": sum(avg_rating_values) / len(avg_rating_values) if avg_rating_values else None,
            }
        )
    matches.sort(key=lambda x: (x["average_rank"], -(x["average_rating"] or 0)))
    for rank, match in enumerate(matches[:limit], 1):
        match["combined_rank"] = rank
    return matches[:limit]


def main() -> None:
    result = {
        "crawled_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "method": "두 사이트 분야별 베스트셀러 상위 200권에서 정규화 제목과 출판사가 같은 판본을 매칭하고 평균 순위로 정렬",
        "categories": {},
    }
    for name, config in CATEGORIES.items():
        yes_books = crawl_yes24(config["yes_category"])
        aladin_books = crawl_aladin(config["aladin_cid"])
        matches = find_matches(yes_books, aladin_books)
        result["categories"][name] = {
            "yes24_source_url": f"https://www.yes24.com/product/category/bestseller?categoryNumber={config['yes_category']}",
            "aladin_source_url": f"https://www.aladin.co.kr/shop/common/wbest.aspx?BestType=Bestseller&BranchType=1&CID={config['aladin_cid']}",
            "yes24_scanned": len(yes_books),
            "aladin_scanned": len(aladin_books),
            "count": len(matches),
            "books": matches,
        }
        print(f"{name}: YES24 {len(yes_books)}권, 알라딘 {len(aladin_books)}권, 공통 {len(matches)}권")
    output = Path("category_overlap_results.json").resolve()
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(output)


if __name__ == "__main__":
    main()

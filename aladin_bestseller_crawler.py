#!/usr/bin/env python3
"""알라딘 국내도서 주간 베스트셀러를 JSON으로 저장한다."""

from __future__ import annotations

import argparse
import json
import re
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path

from lxml import html


BASE_URL = "https://www.aladin.co.kr/shop/common/wbest.aspx"
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 Chrome/140.0 Safari/537.36"
)


def clean(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def fetch(url: str) -> bytes:
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept-Language": "ko-KR,ko;q=0.9"},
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


def parse_page(page: int, page_size: int = 50) -> list[dict]:
    params = {
        "BestType": "Bestseller",
        "BranchType": "1",
        "CID": "0",
        "ViewRowsCount": str(page_size),
        "ViewType": "Detail",
        "page": str(page),
    }
    page_url = f"{BASE_URL}?{urllib.parse.urlencode(params)}"
    root = html.fromstring(fetch(page_url))
    results = []

    boxes = root.xpath(
        "//div[contains(concat(' ',normalize-space(@class),' '),' ss_book_box ')]"
    )
    for offset, box in enumerate(boxes, 1):
        title_nodes = box.xpath(
            ".//a[contains(concat(' ',normalize-space(@class),' '),' bo3 ')][1]"
        )
        if not title_nodes:
            continue
        title_node = title_nodes[0]
        product_url = urllib.parse.urljoin(page_url, title_node.get("href", ""))
        item_match = re.search(r"[?&]ItemId=(\d+)", product_url, re.I)

        info_line = None
        for li in box.xpath(".//li"):
            text = clean(li.text_content())
            if re.search(r"\|\s*\d{4}년\s*\d{1,2}월", text):
                info_line = text
                break

        authors = None
        publisher = None
        publication_month = None
        if info_line:
            parts = [clean(part) for part in info_line.split("|")]
            date_index = next(
                (
                    i
                    for i, part in enumerate(parts)
                    if re.fullmatch(r"\d{4}년\s*\d{1,2}월", part)
                ),
                None,
            )
            if date_index is not None and date_index >= 2:
                authors = parts[date_index - 2]
                publisher = parts[date_index - 1]
                date_match = re.fullmatch(r"(\d{4})년\s*(\d{1,2})월", parts[date_index])
                if date_match:
                    publication_month = (
                        f"{int(date_match.group(1)):04d}-{int(date_match.group(2)):02d}"
                    )

        rating_text = first_text(
            box,
            ".//*[contains(concat(' ',normalize-space(@class),' '),' star_score ')][1]",
        )
        review_text = first_text(box, ".//a[contains(@href,'CommentReview')][1]")
        sales_point_text = first_text(
            box,
            ".//*[contains(concat(' ',normalize-space(@class),' '),' sales_point ')][1]",
        )
        price_text = first_text(
            box,
            ".//*[contains(concat(' ',normalize-space(@class),' '),' ss_p2 ')][1]",
        )
        image_url = first_text(box, ".//img[contains(@class,'i_cover')][1]/@src")
        subtitle = first_text(
            box,
            ".//*[contains(concat(' ',normalize-space(@class),' '),' ss_f_g2 ')][1]",
        )

        results.append(
            {
                "rank": (page - 1) * page_size + offset,
                "aladin_item_id": int(item_match.group(1)) if item_match else None,
                "title": clean(title_node.text_content()),
                "subtitle": subtitle,
                "authors": authors,
                "publisher": publisher,
                "publication_month": publication_month,
                "price_krw": number(price_text),
                "rating": number(rating_text, decimal=True),
                "review_count": number(review_text),
                "sales_point": number(sales_point_text),
                "product_url": product_url,
                "image_url": image_url,
            }
        )
    return results


def crawl(limit: int = 50) -> dict:
    books = []
    page = 1
    page_size = 50
    while len(books) < limit:
        page_books = parse_page(page, page_size)
        if not page_books:
            break
        books.extend(page_books)
        page += 1

    books = books[:limit]
    for rank, book in enumerate(books, 1):
        book["rank"] = rank
    if len(books) < limit:
        raise RuntimeError(f"베스트셀러를 {len(books)}권만 찾았습니다.")

    source_params = urllib.parse.urlencode(
        {"BestType": "Bestseller", "BranchType": "1", "CID": "0"}
    )
    return {
        "source": "알라딘 국내도서 주간 베스트셀러",
        "source_url": f"{BASE_URL}?{source_params}",
        "criteria": {
            "category": "국내도서 전체",
            "ranking_period": "최근 1주",
            "limit": limit,
        },
        "crawled_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "count": len(books),
        "books": books,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=50)
    parser.add_argument("--output", default="aladin_bestsellers.json")
    args = parser.parse_args()

    data = crawl(args.limit)
    output = Path(args.output).resolve()
    output.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{data['count']}권 저장 완료: {output}")


if __name__ == "__main__":
    main()

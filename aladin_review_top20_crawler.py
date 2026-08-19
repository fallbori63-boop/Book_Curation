#!/usr/bin/env python3
"""알라딘 국내도서 신간 중 최근 6개월 내 출간된 후기 평점 상위 20권 수집."""

from __future__ import annotations

import argparse
import calendar
import json
import re
import urllib.parse
import urllib.request
from datetime import date, datetime
from pathlib import Path

from lxml import html


BASE_URL = "https://www.aladin.co.kr/shop/common/wnew.aspx"
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 Chrome/140.0 Safari/537.36"
)


def clean(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def subtract_months(day: date, months: int) -> date:
    month_index = day.year * 12 + day.month - 1 - months
    year, month0 = divmod(month_index, 12)
    month = month0 + 1
    return date(year, month, min(day.day, calendar.monthrange(year, month)[1]))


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


def parse_page(page: int) -> list[dict]:
    params = {
        "BranchType": "1",
        "ViewRowsCount": "50",
        "ViewType": "Detail",
        "SortOrder": "3",  # 알라딘 페이지의 '평점순'
        "page": str(page),
    }
    page_url = f"{BASE_URL}?{urllib.parse.urlencode(params)}"
    root = html.fromstring(fetch(page_url))
    results = []

    boxes = root.xpath(
        "//div[contains(concat(' ',normalize-space(@class),' '),' ss_book_box ')]"
    )
    for box in boxes:
        title_node = box.xpath(
            ".//a[contains(concat(' ',normalize-space(@class),' '),' bo3 ')][1]"
        )
        if not title_node:
            continue
        title_node = title_node[0]
        product_url = urllib.parse.urljoin(page_url, title_node.get("href", ""))
        item_match = re.search(r"[?&]ItemId=(\d+)", product_url, re.I)

        info_line = None
        for li in box.xpath(".//li"):
            text = clean(li.text_content())
            if re.search(r"\|\s*\d{4}년\s*\d{1,2}월", text):
                info_line = text
                break
        if not info_line:
            continue

        parts = [clean(part) for part in info_line.split("|")]
        date_index = next(
            (i for i, part in enumerate(parts) if re.fullmatch(r"\d{4}년\s*\d{1,2}월", part)),
            None,
        )
        if date_index is None or date_index < 2:
            continue
        author_text = parts[date_index - 2]
        publisher = parts[date_index - 1]
        pub_match = re.fullmatch(r"(\d{4})년\s*(\d{1,2})월", parts[date_index])
        if not pub_match:
            continue
        published_month = date(int(pub_match.group(1)), int(pub_match.group(2)), 1)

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

        rating_match = re.search(r"\d+(?:\.\d+)?", rating_text or "")
        review_match = re.search(r"\d[\d,]*", review_text or "")
        sales_match = re.search(r"\d[\d,]*", sales_point_text or "")
        price_match = re.search(r"\d[\d,]*", price_text or "")
        if not rating_match or not review_match:
            continue

        results.append(
            {
                "aladin_item_id": int(item_match.group(1)) if item_match else None,
                "title": clean(title_node.text_content()),
                "authors": author_text,
                "publisher": publisher,
                "publication_month": published_month.isoformat()[:7],
                "rating": float(rating_match.group()),
                "review_count": int(review_match.group().replace(",", "")),
                "sales_point": (
                    int(sales_match.group().replace(",", "")) if sales_match else None
                ),
                "price_krw": int(price_match.group().replace(",", "")) if price_match else None,
                "product_url": product_url,
                "image_url": image_url,
            }
        )
    return results


def crawl(months: int = 6, limit: int = 20, max_pages: int = 3) -> dict:
    today = date.today()
    cutoff = subtract_months(today, months)
    candidates: dict[int | str, dict] = {}

    for page in range(1, max_pages + 1):
        for book in parse_page(page):
            key = book["aladin_item_id"] or book["product_url"]
            published_month = date.fromisoformat(book["publication_month"] + "-01")
            # 목록에는 월 단위만 나오므로 기준일이 속한 달 전체를 포함한다.
            if published_month >= cutoff.replace(day=1) and book["review_count"] > 0:
                candidates[key] = book

    ranked = sorted(
        candidates.values(),
        key=lambda book: (
            -book["rating"],
            -book["review_count"],
            -(book["sales_point"] or 0),
        ),
    )[:limit]
    for rank, book in enumerate(ranked, 1):
        book["rank"] = rank

    if len(ranked) < limit:
        raise RuntimeError(f"조건에 맞는 도서를 {len(ranked)}권만 찾았습니다.")

    return {
        "source": "알라딘 국내도서 신간 - 평점순",
        "source_url": BASE_URL,
        "criteria": {
            "category": "국내도서",
            "publication_window_months": months,
            "publication_cutoff_date": cutoff.isoformat(),
            "minimum_review_count": 1,
            "sort": ["rating_desc", "review_count_desc", "sales_point_desc"],
            "note": "출간일은 알라딘 목록에 표시된 월 단위이며 기준일이 속한 달 전체를 포함합니다.",
        },
        "crawled_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "count": len(ranked),
        "books": ranked,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--months", type=int, default=6)
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--max-pages", type=int, default=3)
    parser.add_argument("--output", default="aladin_review_top20_6months.json")
    args = parser.parse_args()

    data = crawl(args.months, args.limit, args.max_pages)
    output = Path(args.output).resolve()
    output.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{data['count']}권 저장 완료: {output}")


if __name__ == "__main__":
    main()

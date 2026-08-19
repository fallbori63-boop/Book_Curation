#!/usr/bin/env python3
"""YES24 국내도서 일간 베스트셀러를 JSON으로 저장한다."""

from __future__ import annotations

import argparse
import json
import re
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path

from lxml import html


DEFAULT_URL = (
    "https://www.yes24.com/product/category/daybestseller"
    "?categoryNumber=001&pageNumber=1&pageSize=24&type=day"
)


def clean(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def first_text(node, xpath: str) -> str | None:
    values = node.xpath(xpath)
    if not values:
        return None
    value = values[0]
    if hasattr(value, "text_content"):
        value = value.text_content()
    value = clean(str(value))
    return value or None


def integer(value: str | None) -> int | None:
    if not value:
        return None
    digits = re.sub(r"[^0-9]", "", value)
    return int(digits) if digits else None


def fetch(url: str) -> bytes:
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 Chrome/140.0 Safari/537.36"
            ),
            "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.7",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read()


def crawl(url: str) -> dict:
    root = html.fromstring(fetch(url))
    title_nodes = root.xpath(
        "//a[contains(concat(' ', normalize-space(@class), ' '), ' gd_name ')]"
    )
    books = []

    for title_node in title_nodes:
        containers = title_node.xpath("ancestor::li[1]")
        if not containers:
            continue
        item = containers[0]
        product_url = urllib.parse.urljoin(url, title_node.get("href", ""))

        rank_text = first_text(
            item,
            ".//*[contains(concat(' ',normalize-space(@class),' '),' ico ') "
            "and contains(concat(' ',normalize-space(@class),' '),' rank ')][1]",
        )
        rank = integer(rank_text)
        if rank is None:
            rank = len(books) + 1

        author_parts = [
            clean(x.text_content())
            for x in item.xpath(".//*[contains(@class,'info_auth')]//a")
            if clean(x.text_content())
        ]
        publisher = first_text(
            item,
            ".//*[contains(concat(' ',normalize-space(@class),' '),' info_pub ')]//a[1]",
        )
        if not publisher:
            # 현재 YES24 마크업은 저자/출판사를 같은 영역에 배치하기도 한다.
            info_links = [
                clean(x.text_content())
                for x in item.xpath(".//*[contains(@class,'info_auth')]//a")
                if clean(x.text_content())
            ]
            if len(info_links) >= 2:
                publisher = info_links[-1]
                author_parts = info_links[:-1]

        price_text = first_text(item, ".//*[contains(@class,'yes_b') and contains(.,'원')][1]")
        if not price_text:
            price_text = first_text(item, ".//*[contains(@class,'txt_num') and contains(.,'원')][1]")
        publication_date = first_text(
            item,
            ".//*[contains(concat(' ',normalize-space(@class),' '),' info_date ')][1]",
        )
        sales_index_text = first_text(
            item,
            ".//*[contains(concat(' ',normalize-space(@class),' '),' saleNum ')][1]",
        )
        review_text = first_text(
            item,
            ".//*[contains(concat(' ',normalize-space(@class),' '),' rating_rvCount ')]"
            "//*[contains(concat(' ',normalize-space(@class),' '),' txC_blue ')][1]",
        )
        score_text = first_text(
            item,
            ".//*[contains(concat(' ',normalize-space(@class),' '),' rating_grade ')]"
            "/em[contains(concat(' ',normalize-space(@class),' '),' yes_b ')][1]",
        )
        image_url = first_text(item, ".//img[contains(@class,'lazy') or contains(@class,'img_bdr')][1]/@data-original")
        if not image_url:
            image_url = first_text(item, ".//img[1]/@src")

        books.append(
            {
                "rank": rank,
                "title": clean(title_node.text_content()),
                "authors": author_parts,
                "publisher": publisher,
                "publication_date": publication_date,
                "price_krw": integer(price_text),
                "sales_index": integer(sales_index_text),
                "review_count": integer(review_text),
                "review_score": (
                    float(match.group(1))
                    if score_text and (match := re.search(r"([0-9]+(?:\.[0-9]+)?)", score_text))
                    else None
                ),
                "product_url": product_url,
                "image_url": urllib.parse.urljoin(url, image_url) if image_url else None,
            }
        )

    if not books:
        raise RuntimeError("도서 목록을 찾지 못했습니다. YES24 페이지 구조를 확인하세요.")

    return {
        "source": "YES24 국내도서 일간 베스트셀러",
        "source_url": url,
        "crawled_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "count": len(books),
        "books": books,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default=DEFAULT_URL)
    parser.add_argument("--output", default="yes24_bestsellers.json")
    args = parser.parse_args()

    data = crawl(args.url)
    output = Path(args.output).resolve()
    output.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{data['count']}개 도서를 저장했습니다: {output}")


if __name__ == "__main__":
    main()

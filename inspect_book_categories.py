import urllib.request
from lxml import html

UA = {"User-Agent": "Mozilla/5.0"}
urls = {
    "yes24_lit": "https://www.yes24.com/product/category/bestseller?categoryNumber=001001046",
    "yes24_child": "https://www.yes24.com/product/category/bestseller?categoryNumber=001001027",
    "aladin": "https://www.aladin.co.kr/shop/common/wbest.aspx?BestType=Bestseller&BranchType=1&CID=13789",
}

for name, url in urls.items():
    root = html.fromstring(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read())
    print(name)
    seen = set()
    for anchor in root.xpath("//a[@href]"):
        text = " ".join(anchor.text_content().split())
        href = anchor.get("href")
        wanted = text in {"시", "그림책", "한국시", "외국시"} or "그림책" in text
        if name.startswith("yes24") and "categoryNumber=" in href and len(text) <= 20:
            wanted = wanted or "시" in text
        if name == "aladin" and "wbrowse.aspx?CID=" in href and len(text) <= 12:
            wanted = wanted or text in {"시", "유아", "소설/시/희곡"}
        if wanted:
            pair = (text, anchor.get("href"))
            if pair not in seen:
                seen.add(pair)
                print(ascii(text), anchor.get("href"))

if __name__ == "__main__":
    from crawl_category_overlaps import crawl_yes24, crawl_aladin
    print("YES_PICTURE_TOP")
    for b in crawl_yes24("001001027001", 30):
        print(b["rank"], ascii(b["title"]), ascii(b["publisher"] or ""))
    print("ALADIN_PICTURE_TOP")
    for b in crawl_aladin("106168", 30):
        print(b["rank"], ascii(b["title"]), ascii(b["publisher"] or ""))

import re
import urllib.request
from collections import Counter
from lxml import html

URL = "https://www.aladin.co.kr/shop/common/wnew.aspx?BranchType=1&ViewRowsCount=50&SortOrder=3&page=1"
req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0"})
raw = urllib.request.urlopen(req, timeout=30).read()
root = html.fromstring(raw)

links = root.xpath("//a[contains(@href,'ItemId=')]")
print("item links", len(links))
for link in links[:5]:
    print(ascii(" ".join(link.text_content().split())), link.get("href"))
    print([(a.tag, a.get("class")) for a in list(link.iterancestors())[:6]])

classes = Counter()
for el in root.xpath("//*[@class]"):
    for cls in el.get("class", "").split():
        classes[cls] += 1
print("classes", classes.most_common(80))

text = " ".join(root.text_content().split())
for key in ["평점", "출간", "세일즈포인트", "리뷰"]:
    print(key, text.find(key))

for box in root.xpath("//div[contains(concat(' ',normalize-space(@class),' '),' ss_book_box ')]")[:3]:
    print("BOX", ascii(" | ".join(" ".join(x.text_content().split()) for x in box.xpath(".//li"))))
    for el in box.xpath(".//*[@class]"):
        cls = el.get("class", "")
        if cls in {"bo3", "ss_p2", "star_score", "sales_point", "ss_f_g2"}:
            print(cls, ascii(" ".join(el.text_content().split())), el.get("href"), el.get("style"))

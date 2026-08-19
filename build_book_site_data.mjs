import fs from "node:fs/promises";
import path from "node:path";

const yes = JSON.parse(await fs.readFile("yes24_bestsellers.json", "utf8"));
const aladin = JSON.parse(await fs.readFile("aladin_bestsellers.json", "utf8"));
const categories = JSON.parse(await fs.readFile("category_overlap_results.json", "utf8"));

function normalizeTitle(title) {
  return title.normalize("NFKC").toLowerCase()
    .replace(/reading\s*\(리딩\)/gi, "rc")
    .replace(/listening\s*\(리스닝\)/gi, "lc")
    .replace(/\([^)]*(특별판|완역본|리딩|리스닝)[^)]*\)\s*$/gi, "")
    .replace(/[^0-9a-z가-힣]/g, "");
}

function normalizePublisher(value) {
  return (value || "").normalize("NFKC").toLowerCase()
    .replace(/주식회사|\(주\)|도서출판/g, "")
    .replace(/[^0-9a-z가-힣]/g, "");
}

const yesIndex = new Map();
for (const book of yes.books) {
  const key = normalizeTitle(book.title);
  if (!yesIndex.has(key)) yesIndex.set(key, []);
  yesIndex.get(key).push(book);
}

const general = [];
const used = new Set();
for (const a of aladin.books) {
  const candidates = yesIndex.get(normalizeTitle(a.title)) || [];
  const matched = candidates.find((y) =>
    normalizePublisher(y.publisher) === normalizePublisher(a.publisher) && !used.has(y.product_url));
  if (!matched) continue;
  used.add(matched.product_url);
  general.push({
    title: matched.title,
    yes24: matched,
    aladin: a,
    average_rank: (matched.rank + a.rank) / 2,
    average_rating: [matched.review_score, a.rating].filter((v) => v != null)
      .reduce((sum, value, _, values) => sum + value / values.length, 0),
  });
}
general.sort((a, b) => a.average_rank - b.average_rank || b.average_rating - a.average_rating);
general.forEach((book, index) => { book.combined_rank = index + 1; });

function simplify(match) {
  const yesBook = match.yes24;
  const aladinBook = match.aladin;
  return {
    rank: match.combined_rank,
    title: match.title,
    yesRank: yesBook.rank,
    aladinRank: aladinBook.rank,
    averageRank: match.average_rank,
    publicationDate: yesBook.publication_date || aladinBook.publication_month || "-",
    authors: Array.isArray(yesBook.authors) ? yesBook.authors.join(", ") : (yesBook.authors || aladinBook.authors || "-"),
    publisher: yesBook.publisher || aladinBook.publisher || "-",
    yesSales: yesBook.sales_index,
    aladinSales: aladinBook.sales_point,
    yesRating: yesBook.review_score ?? yesBook.rating ?? null,
    aladinRating: aladinBook.rating ?? null,
    averageRating: match.average_rating ?? null,
    yesUrl: yesBook.product_url,
    aladinUrl: aladinBook.product_url,
  };
}

const siteData = {
  generatedAt: categories.crawled_at,
  note: "실제 판매부수는 공개되지 않아 YES24 판매지수와 알라딘 세일즈포인트를 표시합니다.",
  genres: {
    general: {
      label: "종합도서",
      description: "YES24 국내도서 일간 베스트와 알라딘 국내도서 주간 베스트의 공통 인기 도서",
      books: general.map(simplify),
    },
    poetry: {
      label: "시",
      description: "YES24 한국 시와 알라딘 시 분야의 공통 인기 도서 상위 10권",
      books: categories.categories["시"].books.map(simplify),
    },
    adultPicture: {
      label: "어른그림책",
      description: "YES24와 알라딘 100세 그림책 분야의 공통 인기 도서 상위 10권",
      books: categories.categories["어른그림책"].books.map(simplify),
    },
  },
};

await fs.writeFile(
  path.join("book-site", "data.js"),
  `window.BOOK_SITE_DATA = ${JSON.stringify(siteData, null, 2)};\n`,
  "utf8",
);
console.log(JSON.stringify(Object.fromEntries(
  Object.entries(siteData.genres).map(([key, value]) => [key, value.books.length]),
)));

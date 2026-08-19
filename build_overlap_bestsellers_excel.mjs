import fs from "node:fs/promises";
import path from "node:path";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const yes = JSON.parse(await fs.readFile(path.resolve("yes24_bestsellers.json"), "utf8"));
const aladin = JSON.parse(await fs.readFile(path.resolve("aladin_bestsellers.json"), "utf8"));
const outputDir = path.resolve("outputs", "overlap_bestsellers_20260819");
const outputPath = path.join(outputDir, "YES24_알라딘_공통_베스트셀러_순위.xlsx");

function normalizeTitle(title) {
  return title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/reading\s*\(리딩\)/gi, "rc")
    .replace(/listening\s*\(리스닝\)/gi, "lc")
    .replace(/\([^)]*(특별판|완역본|리딩|리스닝)[^)]*\)\s*$/gi, "")
    .replace(/[^0-9a-z가-힣]/g, "");
}

function normalizePublisher(value) {
  return (value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/주식회사|\(주\)|도서출판/g, "")
    .replace(/[^0-9a-z가-힣]/g, "");
}

const yesByTitle = new Map();
for (const book of yes.books) {
  const key = normalizeTitle(book.title);
  if (!yesByTitle.has(key)) yesByTitle.set(key, []);
  yesByTitle.get(key).push(book);
}

const matches = [];
const usedYesUrls = new Set();
for (const a of aladin.books) {
  const candidates = yesByTitle.get(normalizeTitle(a.title)) || [];
  if (!candidates.length) continue;
  const aPub = normalizePublisher(a.publisher);
  let candidate = candidates.find(
    (y) => normalizePublisher(y.publisher) === aPub && !usedYesUrls.has(y.product_url),
  );
  if (!candidate && candidates.length === 1 && !usedYesUrls.has(candidates[0].product_url)) {
    candidate = candidates[0];
  }
  if (!candidate) continue;
  usedYesUrls.add(candidate.product_url);
  matches.push({
    yes: candidate,
    aladin: a,
    averageRank: (candidate.rank + a.rank) / 2,
    averageRating:
      candidate.review_score != null && a.rating != null
        ? (candidate.review_score + a.rating) / 2
        : candidate.review_score ?? a.rating ?? null,
  });
}

matches.sort(
  (a, b) =>
    a.averageRank - b.averageRank ||
    (b.averageRating ?? -1) - (a.averageRating ?? -1) ||
    a.yes.rank - b.yes.rank,
);

const workbook = Workbook.create();
const sheet = workbook.worksheets.add("공통 베스트셀러");
sheet.showGridLines = false;

sheet.mergeCells("A1:O1");
sheet.getRange("A1").values = [["YES24 × 알라딘 공통 베스트셀러 분석"]];
sheet.getRange("A1:O1").format = {
  fill: "#17324D",
  font: { bold: true, color: "#FFFFFF", size: 16 },
  horizontalAlignment: "center",
  verticalAlignment: "center",
};
sheet.getRange("A1:O1").format.rowHeight = 34;

sheet.mergeCells("A2:O3");
sheet.getRange("A2").values = [[
  `공통 도서 ${matches.length}권 · 종합 순위는 두 사이트 판매 순위 평균이 낮은 순(동점은 평균 후기 평점 우선)입니다. ` +
    "두 사이트는 실제 판매부수를 공개하지 않아 YES24 판매지수와 알라딘 세일즈포인트를 대체 지표로 표시했습니다.",
]];
sheet.getRange("A2:O3").format = {
  fill: "#EAF1F8",
  font: { color: "#334155", italic: true, size: 10 },
  horizontalAlignment: "left",
  verticalAlignment: "center",
  wrapText: true,
  borders: { preset: "outside", style: "thin", color: "#B8C7D5" },
};

const headers = [[
  "종합 순위", "도서명", "YES24 순위", "알라딘 순위", "평균 순위",
  "출판일", "저자", "출판사", "YES24 판매지수", "알라딘 세일즈포인트",
  "YES24 평점", "알라딘 평점", "평균 평점", "YES24 URL", "알라딘 URL",
]];
sheet.getRange("A5:O5").values = headers;
sheet.getRange("A5:O5").format = {
  fill: "#2E5D7B",
  font: { bold: true, color: "#FFFFFF" },
  horizontalAlignment: "center",
  verticalAlignment: "center",
  wrapText: true,
  borders: { preset: "outside", style: "thin", color: "#17324D" },
};
sheet.getRange("A5:O5").format.rowHeight = 34;

const rows = matches.map((m, index) => {
  const dateMatch = /^(\d{4})년\s*(\d{1,2})월/.exec(m.yes.publication_date || "");
  const publicationDate = dateMatch
    ? new Date(Number(dateMatch[1]), Number(dateMatch[2]) - 1, 1)
    : m.aladin.publication_month
      ? new Date(`${m.aladin.publication_month}-01T00:00:00`)
      : null;
  return [
    index + 1,
    m.yes.title,
    m.yes.rank,
    m.aladin.rank,
    null,
    publicationDate,
    (m.yes.authors || []).join(", ") || m.aladin.authors || "",
    m.yes.publisher || m.aladin.publisher || "",
    m.yes.sales_index,
    m.aladin.sales_point,
    m.yes.review_score,
    m.aladin.rating,
    null,
    m.yes.product_url,
    m.aladin.product_url,
  ];
});

const firstRow = 6;
const lastRow = firstRow + rows.length - 1;
sheet.getRange(`A${firstRow}:O${lastRow}`).values = rows;
sheet.getRange(`E${firstRow}`).formulas = [[`=AVERAGE(C${firstRow}:D${firstRow})`]];
sheet.getRange(`E${firstRow}:E${lastRow}`).fillDown();
sheet.getRange(`M${firstRow}`).formulas = [[
  `=IF(AND(K${firstRow}="",L${firstRow}=""),"",AVERAGE(K${firstRow}:L${firstRow}))`,
]];
sheet.getRange(`M${firstRow}:M${lastRow}`).fillDown();

for (let row = firstRow; row <= lastRow; row += 2) {
  sheet.getRange(`A${row}:O${row}`).format.fill = "#F4F7FA";
}
sheet.getRange(`A${firstRow}:E${lastRow}`).format.horizontalAlignment = "center";
sheet.getRange(`F${firstRow}:F${lastRow}`).format = {
  horizontalAlignment: "center",
  numberFormat: "yyyy-mm",
};
sheet.getRange(`G${firstRow}:H${lastRow}`).format.wrapText = true;
sheet.getRange(`I${firstRow}:J${lastRow}`).format = {
  horizontalAlignment: "right",
  numberFormat: "#,##0",
};
sheet.getRange(`K${firstRow}:M${lastRow}`).format = {
  horizontalAlignment: "center",
  numberFormat: "0.0",
};
sheet.getRange(`N${firstRow}:O${lastRow}`).format = {
  font: { color: "#0563C1", underline: true, size: 9 },
};
sheet.getRange(`A${firstRow}:O${lastRow}`).format.rowHeight = 32;

const widths = [10, 38, 11, 11, 11, 12, 28, 18, 16, 18, 12, 12, 12, 42, 42];
for (let col = 0; col < widths.length; col++) {
  sheet.getRangeByIndexes(0, col, 1, 1).format.columnWidth = widths[col];
}
sheet.freezePanes.freezeRows(5);

await fs.mkdir(outputDir, { recursive: true });
const check = await workbook.inspect({
  kind: "table",
  range: `공통 베스트셀러!A1:O${lastRow}`,
  include: "values,formulas",
  tableMaxRows: 30,
  tableMaxCols: 15,
});
console.log(check.ndjson);

const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 100 },
  summary: "final formula error scan",
});
console.log(errors.ndjson);

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);
console.log(JSON.stringify({ outputPath, matches: matches.length }));

if (process.argv.includes("--render")) {
  const preview = await workbook.render({
    sheetName: "공통 베스트셀러",
    range: `A1:M${lastRow}`,
    scale: 1,
    format: "png",
  });
  await fs.writeFile(
    path.join(outputDir, "공통_베스트셀러_미리보기.png"),
    new Uint8Array(await preview.arrayBuffer()),
  );
}

import fs from "node:fs/promises";
import path from "node:path";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const yesPath = path.resolve("yes24_bestsellers.json");
const aladinPath = path.resolve("aladin_review_top20_6months.json");
const outputDir = path.resolve("outputs", "common_books_20260819");
const outputPath = path.join(outputDir, "YES24_알라딘_공통도서_순위.xlsx");
const previewPath = path.join(outputDir, "공통도서_비교_미리보기.png");

const yes = JSON.parse(await fs.readFile(yesPath, "utf8"));
const aladin = JSON.parse(await fs.readFile(aladinPath, "utf8"));

const normalizeTitle = (title) =>
  title.normalize("NFKC").toLowerCase().replace(/[^0-9a-z가-힣]/g, "");

const yesMap = new Map();
for (const book of yes.books) {
  const key = normalizeTitle(book.title);
  if (!yesMap.has(key) || book.rank < yesMap.get(key).rank) yesMap.set(key, book);
}

const common = [];
for (const a of aladin.books) {
  const y = yesMap.get(normalizeTitle(a.title));
  if (y) {
    common.push({
      title: a.title,
      yesRank: y.rank,
      aladinRank: a.rank,
      rankGap: Math.abs(y.rank - a.rank),
      author: a.authors || (y.authors || []).join(", "),
      publisher: a.publisher || y.publisher,
      aladinRating: a.rating,
      aladinReviews: a.review_count,
      yesSalesIndex: y.sales_index,
      yesUrl: y.product_url,
      aladinUrl: a.product_url,
    });
  }
}
common.sort((a, b) => a.yesRank - b.yesRank || a.aladinRank - b.aladinRank);

const workbook = Workbook.create();
const sheet = workbook.worksheets.add("공통 도서 비교");
sheet.showGridLines = false;

sheet.mergeCells("A1:L1");
sheet.getRange("A1").values = [["YES24 × 알라딘 공통 도서 순위 비교"]];
sheet.getRange("A1:L1").format = {
  fill: "#1E3A5F",
  font: { bold: true, color: "#FFFFFF", size: 16 },
  horizontalAlignment: "center",
  verticalAlignment: "center",
};
sheet.getRange("A1:L1").format.rowHeight = 34;

sheet.getRange("A3:B5").values = [
  ["YES24 수집 도서", yes.books.length],
  ["알라딘 수집 도서", aladin.books.length],
  ["공통 도서", common.length],
];
sheet.getRange("A3:A5").format = {
  fill: "#DCE6F1",
  font: { bold: true, color: "#17324D" },
};
sheet.getRange("B3:B5").format = {
  fill: "#F3F7FA",
  font: { bold: true, color: common.length ? "#17324D" : "#B42318", size: 13 },
  horizontalAlignment: "center",
  numberFormat: "0\"권\"",
};

sheet.mergeCells("D3:L5");
sheet.getRange("D3").values = [[
  common.length
    ? `제목 정규화 기준 공통 도서 ${common.length}권을 찾았습니다.`
    : "제목 정규화 기준으로 두 결과에 공통으로 포함된 도서는 없습니다.",
]];
sheet.getRange("D3:L5").format = {
  fill: common.length ? "#E8F5EE" : "#FFF1F0",
  font: { bold: true, color: common.length ? "#166534" : "#B42318", size: 12 },
  horizontalAlignment: "center",
  verticalAlignment: "center",
  wrapText: true,
  borders: { preset: "outside", style: "thin", color: common.length ? "#86B99B" : "#E5A19A" },
};

const commonHeaders = [[
  "도서명", "YES24 순위", "알라딘 순위", "순위 차이", "저자", "출판사",
  "알라딘 평점", "알라딘 후기 수", "YES24 판매지수", "YES24 URL", "알라딘 URL", "일치 기준",
]];
sheet.getRange("A7:L7").values = commonHeaders;
sheet.getRange("A7:L7").format = {
  fill: "#2E5D7B",
  font: { bold: true, color: "#FFFFFF" },
  horizontalAlignment: "center",
  verticalAlignment: "center",
};

if (common.length) {
  const rows = common.map((b) => [
    b.title, b.yesRank, b.aladinRank, b.rankGap, b.author, b.publisher,
    b.aladinRating, b.aladinReviews, b.yesSalesIndex, b.yesUrl, b.aladinUrl, "정규화 제목 일치",
  ]);
  sheet.getRange(`A8:L${7 + rows.length}`).values = rows;
} else {
  sheet.mergeCells("A8:L9");
  sheet.getRange("A8").values = [["공통 도서 없음"]];
  sheet.getRange("A8:L9").format = {
    fill: "#FAFAFA",
    font: { italic: true, color: "#6B7280", size: 12 },
    horizontalAlignment: "center",
    verticalAlignment: "center",
    borders: { preset: "outside", style: "thin", color: "#D1D5DB" },
  };
}

sheet.mergeCells("A11:F11");
sheet.getRange("A11").values = [["원본 순위 대조표"]];
sheet.getRange("A11:F11").format = {
  fill: "#DCE6F1", font: { bold: true, color: "#17324D" }, horizontalAlignment: "center",
};
sheet.getRange("A12:F12").values = [[
  "YES24 순위", "YES24 도서명", "일치 여부", "알라딘 순위", "알라딘 도서명", "일치 여부",
]];
sheet.getRange("A12:F12").format = {
  fill: "#4B7895", font: { bold: true, color: "#FFFFFF" }, horizontalAlignment: "center",
};

const maxRows = Math.max(yes.books.length, aladin.books.length);
const comparisonRows = [];
const commonKeys = new Set(common.map((b) => normalizeTitle(b.title)));
for (let i = 0; i < maxRows; i++) {
  const y = yes.books[i];
  const a = aladin.books[i];
  comparisonRows.push([
    y?.rank ?? null,
    y?.title ?? "",
    y && commonKeys.has(normalizeTitle(y.title)) ? "공통" : "-",
    a?.rank ?? null,
    a?.title ?? "",
    a && commonKeys.has(normalizeTitle(a.title)) ? "공통" : "-",
  ]);
}
sheet.getRange(`A13:F${12 + maxRows}`).values = comparisonRows;
for (let row = 13; row <= 12 + maxRows; row += 2) {
  sheet.getRange(`A${row}:F${row}`).format.fill = "#F5F8FB";
}

sheet.getRange(`A13:A${12 + maxRows}`).format = { horizontalAlignment: "center", numberFormat: "0" };
sheet.getRange(`D13:D${12 + maxRows}`).format = { horizontalAlignment: "center", numberFormat: "0" };
sheet.getRange(`B13:B${12 + maxRows}`).format.wrapText = true;
sheet.getRange(`E13:E${12 + maxRows}`).format.wrapText = true;
sheet.getRange(`C13:C${12 + maxRows}`).format.horizontalAlignment = "center";
sheet.getRange(`F13:F${12 + maxRows}`).format.horizontalAlignment = "center";

const widths = [11, 38, 11, 11, 38, 11, 12, 14, 16, 38, 38, 16];
for (let col = 0; col < widths.length; col++) {
  sheet.getRangeByIndexes(0, col, 1, 1).format.columnWidth = widths[col];
}
sheet.freezePanes.freezeRows(7);

await fs.mkdir(outputDir, { recursive: true });
const inspect = await workbook.inspect({
  kind: "table",
  range: `공통 도서 비교!A1:L${Math.min(18, 12 + maxRows)}`,
  include: "values,formulas",
  tableMaxRows: 18,
  tableMaxCols: 12,
});
console.log(inspect.ndjson);

const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 100 },
  summary: "final formula error scan",
});
console.log(errors.ndjson);

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);
console.log(JSON.stringify({ outputPath, commonCount: common.length }));

if (process.argv.includes("--render")) {
  const preview = await workbook.render({
    sheetName: "공통 도서 비교",
    range: `A1:F${12 + maxRows}`,
    scale: 1,
    format: "png",
  });
  await fs.writeFile(previewPath, new Uint8Array(await preview.arrayBuffer()));
  console.log(JSON.stringify({ previewPath }));
}

import fs from "node:fs/promises";
import path from "node:path";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const sourcePath = path.resolve("yes24_bestsellers.json");
const outputDir = path.resolve("outputs", "yes24_bestseller_20260819");
const outputPath = path.join(outputDir, "yes24_베스트셀러_판매순위.xlsx");

const source = JSON.parse(await fs.readFile(sourcePath, "utf8"));
const books = [...source.books].sort((a, b) => a.rank - b.rank);

const workbook = Workbook.create();
const sheet = workbook.worksheets.add("판매순위");
console.log("stage: workbook-created");
sheet.showGridLines = false;

sheet.mergeCells("A1:G1");
sheet.getRange("A1").values = [["YES24 국내도서 일간 베스트셀러"]];
sheet.getRange("A1:G1").format = {
  fill: "#17324D",
  font: { bold: true, color: "#FFFFFF", size: 16 },
  horizontalAlignment: "center",
  verticalAlignment: "center",
};
sheet.getRange("A1:G1").format.rowHeight = 32;

sheet.mergeCells("A2:G2");
sheet.getRange("A2").values = [[
  `수집 시각: ${source.crawled_at}  |  주의: YES24는 실제 판매부수를 공개하지 않아 '판매지수'를 수록했습니다.`,
]];
sheet.getRange("A2:G2").format = {
  fill: "#EAF1F8",
  font: { color: "#334155", italic: true, size: 10 },
  horizontalAlignment: "left",
  verticalAlignment: "center",
  wrapText: true,
};
sheet.getRange("A2:G2").format.rowHeight = 28;

const headers = [["판매 순위", "도서명", "출판일", "저자", "출판사", "판매지수", "상품 URL"]];
sheet.getRange("A4:G4").values = headers;

const rows = books.map((book) => {
  const match = /^(\d{4})년\s*(\d{1,2})월/.exec(book.publication_date || "");
  const pubDate = match ? new Date(Number(match[1]), Number(match[2]) - 1, 1) : null;
  return [
    book.rank,
    book.title,
    pubDate,
    (book.authors || []).join(", "),
    book.publisher || "",
    book.sales_index,
    book.product_url,
  ];
});
sheet.getRange(`A5:G${4 + rows.length}`).values = rows;

sheet.getRange("A4:G4").format = {
  fill: "#2E5D7B",
  font: { bold: true, color: "#FFFFFF" },
  horizontalAlignment: "center",
  verticalAlignment: "center",
  borders: { preset: "outside", style: "thin", color: "#17324D" },
};
sheet.getRange("A4:G4").format.rowHeight = 26;
for (let row = 5; row <= 4 + rows.length; row += 2) {
  sheet.getRange(`A${row}:G${row}`).format.fill = "#F4F7FA";
}

sheet.getRange(`A5:A${4 + rows.length}`).format = {
  horizontalAlignment: "center",
  numberFormat: "0",
};
sheet.getRange(`B5:B${4 + rows.length}`).format = { wrapText: true, verticalAlignment: "center" };
sheet.getRange(`C5:C${4 + rows.length}`).format = {
  horizontalAlignment: "center",
  numberFormat: "yyyy-mm",
};
sheet.getRange(`D5:E${4 + rows.length}`).format = { wrapText: true, verticalAlignment: "center" };
sheet.getRange(`F5:F${4 + rows.length}`).format = {
  horizontalAlignment: "right",
  numberFormat: "#,##0",
};
sheet.getRange(`G5:G${4 + rows.length}`).format = {
  font: { color: "#0563C1", underline: true, size: 9 },
  wrapText: false,
};

sheet.getRange("A:A").format.columnWidth = 10;
sheet.getRange("B:B").format.columnWidth = 38;
sheet.getRange("C:C").format.columnWidth = 12;
sheet.getRange("D:D").format.columnWidth = 28;
sheet.getRange("E:E").format.columnWidth = 18;
sheet.getRange("F:F").format.columnWidth = 14;
sheet.getRange("G:G").format.columnWidth = 46;
sheet.getRange(`A5:G${4 + rows.length}`).format.rowHeight = 30;
sheet.freezePanes.freezeRows(4);
console.log("stage: formatted");

await fs.mkdir(outputDir, { recursive: true });

const check = await workbook.inspect({
  kind: "table",
  range: "판매순위!A1:G10",
  include: "values,formulas",
  tableMaxRows: 10,
  tableMaxCols: 7,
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
console.log("stage: exported");
await output.save(outputPath);
console.log(JSON.stringify({ outputPath, rows: rows.length }));

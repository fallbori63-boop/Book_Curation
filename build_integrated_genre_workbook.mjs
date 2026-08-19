import fs from "node:fs/promises";
import path from "node:path";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const inputPath = path.resolve(
  "outputs",
  "overlap_bestsellers_20260819",
  "YES24_알라딘_공통_베스트셀러_순위.xlsx",
);
const categoryPath = path.resolve("category_overlap_results.json");
const outputDir = path.resolve("outputs", "integrated_genres_20260819");
const outputPath = path.join(
  outputDir,
  "YES24_알라딘_공통인기도서_종합도서_시_그림책.xlsx",
);

const input = await FileBlob.load(inputPath);
const workbook = await SpreadsheetFile.importXlsx(input);
const categoryData = JSON.parse(await fs.readFile(categoryPath, "utf8"));

const general = workbook.worksheets.getItem("공통 베스트셀러");
general.name = "종합도서";

const sheetNames = ["종합도서", "시", "그림책"];
function addNavigation(sheet, activeName) {
  const cells = ["A4", "B4", "C4"];
  for (let i = 0; i < sheetNames.length; i++) {
    const name = sheetNames[i];
    const cell = sheet.getRange(cells[i]);
    cell.formulas = [[`=HYPERLINK("#'${name}'!A1","${name}")`]];
    cell.format = {
      fill: name === activeName ? "#17324D" : "#DCE6F1",
      font: {
        bold: true,
        color: name === activeName ? "#FFFFFF" : "#17324D",
        underline: name !== activeName,
      },
      horizontalAlignment: "center",
      verticalAlignment: "center",
      borders: { preset: "outside", style: "thin", color: "#8DA9BF" },
    };
  }
  sheet.getRange("A4:C4").format.rowHeight = 24;
}

addNavigation(general, "종합도서");

const headers = [[
  "종합 순위", "도서명", "YES24 순위", "알라딘 순위", "평균 순위",
  "출판일", "저자", "출판사", "YES24 판매지수", "알라딘 세일즈포인트",
  "YES24 평점", "알라딘 평점", "평균 평점", "YES24 URL", "알라딘 URL",
]];
const widths = [10, 38, 11, 11, 11, 12, 28, 18, 16, 18, 12, 12, 12, 42, 42];

function publicationDate(match) {
  const yesText = match.yes24.publication_date || "";
  const yesMatch = /^(\d{4})년\s*(\d{1,2})월/.exec(yesText);
  if (yesMatch) return new Date(Number(yesMatch[1]), Number(yesMatch[2]) - 1, 1);
  if (match.aladin.publication_month) {
    return new Date(`${match.aladin.publication_month}-01T00:00:00`);
  }
  return null;
}

function buildCategorySheet(name) {
  const data = categoryData.categories[name];
  const sheet = workbook.worksheets.add(name);
  sheet.showGridLines = false;

  sheet.mergeCells("A1:O1");
  sheet.getRange("A1").values = [[`YES24 × 알라딘 공통 인기 도서 — ${name}`]];
  sheet.getRange("A1:O1").format = {
    fill: name === "시" ? "#5B3A70" : "#2F6B5F",
    font: { bold: true, color: "#FFFFFF", size: 16 },
    horizontalAlignment: "center",
    verticalAlignment: "center",
  };
  sheet.getRange("A1:O1").format.rowHeight = 34;

  sheet.mergeCells("A2:O3");
  sheet.getRange("A2").values = [[
    `${name} 분야 공통 도서 ${data.count}권 · 두 사이트 분야별 인기 순위 평균이 낮은 순입니다. ` +
      "실제 판매부수는 공개되지 않아 YES24 판매지수와 알라딘 세일즈포인트를 표시했습니다.",
  ]];
  sheet.getRange("A2:O3").format = {
    fill: name === "시" ? "#F2EAF7" : "#E9F4F0",
    font: { color: "#334155", italic: true, size: 10 },
    horizontalAlignment: "left",
    verticalAlignment: "center",
    wrapText: true,
    borders: { preset: "outside", style: "thin", color: "#B8C7D5" },
  };

  addNavigation(sheet, name);
  sheet.getRange("A5:O5").values = headers;
  sheet.getRange("A5:O5").format = {
    fill: name === "시" ? "#76528A" : "#477E72",
    font: { bold: true, color: "#FFFFFF" },
    horizontalAlignment: "center",
    verticalAlignment: "center",
    wrapText: true,
    borders: { preset: "outside", style: "thin", color: "#29485F" },
  };
  sheet.getRange("A5:O5").format.rowHeight = 34;

  const rows = data.books.map((match) => [
    match.combined_rank,
    match.title,
    match.yes24.rank,
    match.aladin.rank,
    null,
    publicationDate(match),
    (match.yes24.authors || []).join(", ") || match.aladin.authors || "",
    match.yes24.publisher || match.aladin.publisher || "",
    match.yes24.sales_index,
    match.aladin.sales_point,
    match.yes24.rating,
    match.aladin.rating,
    null,
    match.yes24.product_url,
    match.aladin.product_url,
  ]);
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
    sheet.getRange(`A${row}:O${row}`).format.fill = name === "시" ? "#FAF7FC" : "#F4F9F7";
  }
  sheet.getRange(`A${firstRow}:E${lastRow}`).format.horizontalAlignment = "center";
  sheet.getRange(`F${firstRow}:F${lastRow}`).format = {
    horizontalAlignment: "center", numberFormat: "yyyy-mm",
  };
  sheet.getRange(`G${firstRow}:H${lastRow}`).format.wrapText = true;
  sheet.getRange(`I${firstRow}:J${lastRow}`).format = {
    horizontalAlignment: "right", numberFormat: "#,##0",
  };
  sheet.getRange(`K${firstRow}:M${lastRow}`).format = {
    horizontalAlignment: "center", numberFormat: "0.0",
  };
  sheet.getRange(`N${firstRow}:O${lastRow}`).format = {
    font: { color: "#0563C1", underline: true, size: 9 },
  };
  sheet.getRange(`A${firstRow}:O${lastRow}`).format.rowHeight = 32;
  for (let col = 0; col < widths.length; col++) {
    sheet.getRangeByIndexes(0, col, 1, 1).format.columnWidth = widths[col];
  }
  sheet.freezePanes.freezeRows(5);
  return { sheet, lastRow };
}

const poetry = buildCategorySheet("시");
const picture = buildCategorySheet("그림책");

await fs.mkdir(outputDir, { recursive: true });
for (const [sheetName, lastRow] of [["종합도서", 20], ["시", poetry.lastRow], ["그림책", picture.lastRow]]) {
  const check = await workbook.inspect({
    kind: "table",
    range: `${sheetName}!A1:O${lastRow}`,
    include: "values,formulas",
    tableMaxRows: 20,
    tableMaxCols: 15,
  });
  console.log(check.ndjson);
}
const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 200 },
  summary: "final formula error scan",
});
console.log(errors.ndjson);

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);
console.log(JSON.stringify({ outputPath, sheets: sheetNames }));

if (process.argv.includes("--render")) {
  for (const [sheetName, lastRow] of [["종합도서", 20], ["시", poetry.lastRow], ["그림책", picture.lastRow]]) {
    const preview = await workbook.render({
      sheetName,
      range: `A1:M${lastRow}`,
      scale: 1,
      format: "png",
    });
    await fs.writeFile(
      path.join(outputDir, `${sheetName}_미리보기.png`),
      new Uint8Array(await preview.arrayBuffer()),
    );
  }
}

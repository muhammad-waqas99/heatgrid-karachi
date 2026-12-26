export type Cell = string | number;
export type Sheet = { name: string; headers: string[]; rows: Cell[][] };
function safe(cell: Cell) {
  return typeof cell === "string" && /^[\s\uFEFF]*[=+@-]/.test(cell) ? "'" + cell : cell;
}
function csvRow(row: Cell[]) {
  return row.map((c) => '"' + String(safe(c)).replaceAll('"', '""') + '"').join(",");
}
export async function cityFile(
  format: string,
  sheets: Sheet[],
  metadata: string,
  progress: (v: number) => void,
) {
  progress(20);
  if (format === "CSV") {
    // Keep one rectangular CSV schema even when tables have different columns.
    const columns = [...new Set(sheets.flatMap((s) => s.headers))];
    const lines = [csvRow(["HeatGrid Karachi", "Section", ...columns])];
    for (const sheet of sheets) {
      const indices = columns.map((name) => sheet.headers.indexOf(name));
      for (const row of sheet.rows.length ? sheet.rows : [["No matching records"]]) {
        lines.push(csvRow([metadata, sheet.name, ...indices.map((index) => row[index] ?? "")]));
      }
    }
    return new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  }
  if (format === "Excel") {
    const { default: ExcelJS } = await import("exceljs");
    const book = new ExcelJS.Workbook();
    book.creator = "HeatGrid Karachi";
    for (const s of sheets) {
      const ws = book.addWorksheet(s.name, { views: [{ state: "frozen", ySplit: 3 }] });
      ws.addRow(["HeatGrid Karachi   /   " + s.name]);
      ws.addRow([metadata]);
      ws.addRow(s.headers);
      ws.addRows(s.rows.map((row) => row.map(safe)));
      for (let i = 1; i <= 3; i++) {
        if (i < 3) ws.mergeCells(i, 1, i, s.headers.length);
        const row = ws.getRow(i);
        row.height = i === 2 ? 36 : 24;
        row.eachCell((c) => {
          c.font = { bold: i !== 2, color: { argb: "FFFFFFFF" } };
          c.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: i === 3 ? "FF08756A" : "FF143657" },
          };
          c.alignment = { vertical: "middle", wrapText: true };
        });
      }
      ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: s.headers.length } };
      ws.columns.forEach((col, i) => {
        col.width = s.rows.reduce(
          (w, r) => Math.max(w, Math.min(55, String(r[i]).length + 3)),
          Math.max(s.headers.length === 2 ? 32 : 19, s.headers[i].length + 5),
        );
      });
      ws.eachRow((row, n) => {
        if (n > 3) row.alignment = { vertical: "middle", wrapText: true };
      });
    }
    progress(75);
    return new Blob([await book.xlsx.writeBuffer()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
  }
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  for (const [i, s] of sheets.entries()) {
    if (i) doc.addPage();
    progress(35 + Math.round((i / sheets.length) * 55));
    let y = 92;
    if (s.name === "Summary") {
      const stats = s.rows.filter((r) => typeof r[1] === "number").slice(0, 5);
      const max = Math.max(1, ...stats.map((r) => Number(r[1])));
      for (const row of stats) {
        doc
          .setTextColor("#153354")
          .setFontSize(10)
          .text(String(row[0]), 40, y + 9);
        doc
          .setFillColor("#08756A")
          .roundedRect(205, y, Math.max(0.1, (Number(row[1]) / max) * 450), 10, 2, 2, "F");
        doc.text(String(row[1]), 675, y + 9);
        y += 18;
      }
      y += 12;
    }
    autoTable(doc, {
      head: [s.headers],
      body: s.rows.length ? s.rows : [["No matching records"]],
      startY: y,
      margin: { top: 88, bottom: 42 },
      styles: { fontSize: s.headers.length > 8 ? 8 : 10, cellPadding: 6, overflow: "linebreak" },
      rowPageBreak: "avoid",
      headStyles: { fillColor: "#1251A1" },
      alternateRowStyles: { fillColor: "#EFF5FA" },
      showHead: "everyPage",
      didDrawPage: () => {
        doc.setFillColor("#143657").rect(0, 0, width, 68, "F");
        doc
          .setFontSize(16)
          .setTextColor("#FFFFFF")
          .text("HeatGrid Karachi   /   " + s.name, 40, 28);
        doc.setFontSize(9).text(metadata, 40, 49, { maxWidth: width - 80 });
      },
    });
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc
      .setFontSize(9)
      .setTextColor("#435568")
      .text("City Operations    /    " + i + " of " + pages, 40, 575);
  }
  return doc.output("blob");
}

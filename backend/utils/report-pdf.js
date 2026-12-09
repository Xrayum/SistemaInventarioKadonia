const PDFDocument = require("pdfkit");
const path = require("path");

const colors = {
  accent: "#0A1B38",
  gold: "#C79A3B",
  ink: "#172235",
  muted: "#657185",
  pale: "#F7F1E5",
  row: "#F5F7FA",
  line: "#DCE2E8",
  white: "#FFFFFF"
};
const logoPath = path.join(
  __dirname,
  "..",
  "..",
  "frontend",
  "assets",
  "logo-monograma-kadonia.png"
);

function formatCurrency(value) {
  return Number(value).toLocaleString("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0
  });
}

function formatDate(value) {
  return new Date(value).toLocaleString("es-CO", {
    dateStyle: "short",
    timeZone: "America/Bogota"
  });
}

function formatDateTime(value) {
  return new Date(value).toLocaleString("es-CO", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Bogota"
  });
}

function formatReportRange(report) {
  const date = value => {
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
  };
  if (report.tipo === "inventario") return "Estado actual del inventario";
  if (report.desde && report.hasta) {
    return `Periodo: ${date(report.desde)} a ${date(report.hasta)}`;
  }
  if (report.desde) return `Desde: ${date(report.desde)}`;
  if (report.hasta) return `Hasta: ${date(report.hasta)}`;
  return "Periodo: todo el historial disponible";
}

function createReportPdf(report) {
  const document = new PDFDocument({
    size: "LETTER",
    margin: 48,
    bufferPages: true
  });
  const x = document.page.margins.left;
  const width = document.page.width - x - document.page.margins.right;
  const contentBottom = document.page.height - document.page.margins.bottom - 22;
  const contentStart = 118;

  function drawHeader() {
    document.rect(0, 0, document.page.width, 10).fill(colors.accent);
    document.image(logoPath, x, 24, { fit: [126, 46] });
    document.font("Helvetica-Bold").fontSize(7).fillColor(colors.gold)
      .text("REPORTE", x + 144, 26, { width: width - 144 });
    document.font("Helvetica-Bold").fontSize(13).fillColor(colors.accent)
      .text(report.titulo, x + 144, 39, {
        width: width - 144,
        height: 20,
        ellipsis: true
      });
    document.font("Helvetica").fontSize(8).fillColor(colors.muted)
      .text(formatReportRange(report), x + 144, 60, {
        width: width - 144
      });
    document.text(
      `Generado por ${report.generadoPor} · ${formatDateTime(report.generadoEn)}`,
      x + 144,
      74,
      { width: width - 144, ellipsis: true }
    );
    if (report.tipo === "compras") {
      document.text(`Proveedor: ${report.filtroProveedor}`, x + 144, 86, {
        width: width - 144,
        ellipsis: true
      });
    }
    document.rect(x, 101, width, 2).fill(colors.gold);
    document.y = contentStart;
  }

  function addPage() {
    document.addPage();
    drawHeader();
  }

  function ensureSpace(height) {
    if (document.y + height <= contentBottom) return false;
    addPage();
    return true;
  }

  function drawSection(title) {
    ensureSpace(32);
    const y = document.y;
    document.font("Helvetica-Bold").fontSize(12).fillColor(colors.accent)
      .text(title, x, y, { width });
    document.rect(x, y + 18, 30, 2).fill(colors.gold);
    document.y = y + 28;
  }

  function drawTableHeader(columns) {
    const y = document.y;
    document.rect(x, y, width, 25).fill(colors.accent);
    document.font("Helvetica-Bold").fontSize(8).fillColor(colors.white);
    let columnX = x;
    columns.forEach(column => {
      document.text(column.title, columnX + 6, y + 8, {
        width: column.width - 12,
        align: column.align || "left",
        ellipsis: true
      });
      columnX += column.width;
    });
    document.y = y + 25;
  }

  function drawTable(columns, rows, emptyMessage) {
    ensureSpace(55);
    drawTableHeader(columns);
    if (!rows.length) {
      const y = document.y;
      document.font("Helvetica").fontSize(9).fillColor(colors.muted)
        .text(emptyMessage, x + 7, y + 8, { width: width - 14 });
      document.y = y + 32;
      return;
    }

    rows.forEach((row, index) => {
      const values = row.map(value => String(value ?? "—"));
      document.font("Helvetica").fontSize(8);
      const heights = values.map((value, cellIndex) =>
        document.heightOfString(value, {
          width: columns[cellIndex].width - 12,
          lineGap: 1
        })
      );
      const rowHeight = Math.max(27, ...heights.map(height => height + 10));
      if (ensureSpace(rowHeight + 25)) drawTableHeader(columns);

      const y = document.y;
      if (index % 2 === 1) {
        document.rect(x, y, width, rowHeight).fill(colors.row);
      }
      let columnX = x;
      document.font("Helvetica").fontSize(8).fillColor(colors.ink);
      values.forEach((value, cellIndex) => {
        const column = columns[cellIndex];
        document.text(value, columnX + 6, y + 5, {
          width: column.width - 12,
          height: rowHeight - 8,
          align: column.align || "left",
          lineGap: 1,
          ellipsis: true
        });
        columnX += column.width;
      });
      document.strokeColor(colors.line)
        .moveTo(x, y + rowHeight)
        .lineTo(x + width, y + rowHeight)
        .stroke();
      document.y = y + rowHeight;
    });
    document.y += 12;
  }

  function drawSummaryCards() {
    const summary = report.resumen;
    const cards = [
      {
        label: "VENTAS NETAS",
        value: formatCurrency(summary.ventas.neto),
        detail: "tras descontar reembolsos"
      },
      {
        label: "COMPRAS",
        value: formatCurrency(summary.compras.total),
        detail: `${summary.compras.cantidad} compras recibidas`
      },
      {
        label: "PRODUCTOS",
        value: String(summary.productos.cantidad),
        detail: `${summary.productos.unidades} unidades`
      },
      {
        label: "STOCK BAJO",
        value: String(report.productosStockBajo.length),
        detail: "productos por revisar"
      }
    ];
    const gap = 8;
    const cardWidth = (width - gap * 3) / 4;
    const cardHeight = 58;
    ensureSpace(cardHeight + 12);
    const y = document.y;
    cards.forEach((card, index) => {
      const cardX = x + index * (cardWidth + gap);
      document.roundedRect(cardX, y, cardWidth, cardHeight, 4)
        .fill(colors.pale);
      document.rect(cardX, y, 3, cardHeight).fill(colors.gold);
      document.font("Helvetica-Bold").fontSize(7).fillColor(colors.muted)
        .text(card.label, cardX + 9, y + 7, { width: cardWidth - 16 });
      document.font("Helvetica-Bold").fontSize(11).fillColor(colors.accent)
        .text(card.value, cardX + 9, y + 21, {
          width: cardWidth - 16,
          ellipsis: true
        });
      document.font("Helvetica").fontSize(7).fillColor(colors.muted)
        .text(card.detail, cardX + 9, y + 42, {
          width: cardWidth - 16,
          ellipsis: true
        });
    });
    document.y = y + cardHeight + 12;
    document.font("Helvetica").fontSize(8).fillColor(colors.muted)
      .text(
        `Ventas brutas: ${formatCurrency(summary.ventas.total)} · ` +
        `Reembolsos: ${formatCurrency(summary.ventas.reembolsos)} · ` +
        `Ventas netas: ${formatCurrency(summary.ventas.neto)}`,
        x,
        document.y,
        { width }
      );
    document.y += 24;
    document.text(
      "Compras respetan el periodo seleccionado; el inventario corresponde al estado actual.",
      x,
      document.y,
      { width }
    );
    document.y += 18;
  }

  function salesRows(sales, includeSeller) {
    if (includeSeller) {
      return sales.map(sale => [
        `#${sale.id_venta}`,
        formatDate(sale.fecha_venta),
        sale.cliente,
        sale.vendedor,
        sale.productos || "Sin detalle",
        sale.modo_pago || "—",
        formatCurrency(sale.total),
        formatCurrency(sale.monto_reembolsado),
        formatCurrency(sale.total_neto)
      ]);
    }
    return sales.map(sale => [
      `#${sale.id_venta}`,
      formatDate(sale.fecha_venta),
      sale.cliente,
      sale.productos || "Sin detalle",
      formatCurrency(sale.total),
      formatCurrency(sale.monto_reembolsado),
      formatCurrency(sale.total_neto)
    ]);
  }

  function purchaseRows(purchases) {
    return purchases.map(purchase => [
      `#${purchase.id_compra}`,
      formatDate(purchase.fecha_compra),
      purchase.proveedor,
      purchase.responsable,
      purchase.productos || "Sin detalle",
      formatCurrency(purchase.total)
    ]);
  }

  drawHeader();

  if (report.tipo === "resumen") {
    drawSection("Indicadores generales");
    drawSummaryCards();
    drawSection(`Productos con stock bajo (${report.productosStockBajo.length})`);
    drawTable(
      [
        { title: "Producto", width: 140 },
        { title: "Referencia", width: 85 },
        { title: "Color", width: 70 },
        { title: "Talla", width: 50 },
        { title: "Unidades", width: 75, align: "right" },
        { title: "Mínimo", width: 96, align: "right" }
      ],
      report.productosStockBajo.map(product => [
        product.nombre,
        product.referencia,
        product.color,
        product.talla,
        Number(product.cantidad),
        Number(product.stock_minimo)
      ]),
      "No hay productos con stock bajo."
    );
    drawSection("Compras recientes (máx. 20)");
    drawTable(
      [
        { title: "Compra", width: 55 },
        { title: "Fecha", width: 72 },
        { title: "Proveedor", width: 100 },
        { title: "Responsable", width: 85 },
        { title: "Productos", width: 145 },
        { title: "Total", width: 59, align: "right" }
      ],
      purchaseRows(report.ultimasCompras || []),
      "No hay compras para el periodo seleccionado."
    );
    drawSection("Últimas ventas");
    drawTable(
      [
        { title: "Venta", width: 40 },
        { title: "Fecha", width: 60 },
        { title: "Cliente", width: 80 },
        { title: "Productos", width: 130 },
        { title: "Bruto", width: 65, align: "right" },
        { title: "Reembolso", width: 65, align: "right" },
        { title: "Neto", width: 76, align: "right" }
      ],
      salesRows(report.registros, false),
      "No hay ventas para mostrar."
    );
  } else if (report.tipo === "ventas") {
    drawSection("Ventas registradas");
    drawTable(
      [
        { title: "Venta", width: 36 },
        { title: "Fecha", width: 56 },
        { title: "Cliente", width: 58 },
        { title: "Vendedor", width: 58 },
        { title: "Productos", width: 122 },
        { title: "Pago", width: 48 },
        { title: "Bruto", width: 50, align: "right" },
        { title: "Reembolso", width: 44, align: "right" },
        { title: "Neto", width: 44, align: "right" }
      ],
      salesRows(report.registros, true),
      "No hay ventas para el periodo seleccionado."
    );
  } else if (report.tipo === "compras") {
    drawSection("Compras recibidas");
    drawTable(
      [
        { title: "Compra", width: 55 },
        { title: "Fecha", width: 72 },
        { title: "Proveedor", width: 100 },
        { title: "Responsable", width: 85 },
        { title: "Productos", width: 145 },
        { title: "Total", width: 59, align: "right" }
      ],
      purchaseRows(report.registros),
      "No hay compras para el periodo seleccionado."
    );
  } else {
    drawSection("Estado de productos activos");
    drawTable(
      [
        { title: "Producto", width: 130 },
        { title: "Categoría", width: 76 },
        { title: "Color", width: 78 },
        { title: "Talla", width: 46 },
        { title: "Unidades", width: 54, align: "right" },
        { title: "Mínimo", width: 54, align: "right" },
        { title: "Estado", width: 78 }
      ],
      report.registros.map(product => [
        `${product.nombre}\n${product.codigo || product.referencia || ""}`,
        product.categoria,
        product.color,
        product.talla,
        Number(product.cantidad),
        Number(product.stock_minimo),
        Number(product.cantidad) <= Number(product.stock_minimo)
          ? "Stock bajo"
          : "Disponible"
      ]),
      "No hay productos activos."
    );
  }

  const pageRange = document.bufferedPageRange();
  for (let index = 0; index < pageRange.count; index += 1) {
    document.switchToPage(pageRange.start + index);
    const footerY = document.page.height - document.page.margins.bottom - 10;
    document.strokeColor(colors.line)
      .moveTo(x, footerY - 5)
      .lineTo(x + width, footerY - 5)
      .stroke();
    document.font("Helvetica").fontSize(8).fillColor(colors.muted)
      .text("Jeans Kadonia · Reporte interno", x, footerY, { width: width / 2 });
    document.text(`Página ${index + 1} de ${pageRange.count}`, x + width / 2,
      footerY, { width: width / 2, align: "right" });
  }
  document.switchToPage(pageRange.start + pageRange.count - 1);
  return document;
}

module.exports = createReportPdf;

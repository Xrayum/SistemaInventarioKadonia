const PDFDocument = require("pdfkit");
const path = require("path");

const colors = {
  accent: "#0A1B38",
  gold: "#C79A3B",
  ink: "#172235",
  muted: "#657185",
  pale: "#F7F1E5",
  row: "#F5F7FA",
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
    currency: "COP"
  });
}

function formatSaleDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("es-CO", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Bogota"
  });
}

function writeDetail(document, label, value, x, y, width) {
  document.font("Helvetica-Bold").fontSize(8).fillColor(colors.muted);
  document.text(label.toUpperCase(), x, y, { width });
  y += document.heightOfString(label.toUpperCase(), { width }) + 2;

  document.font("Helvetica").fontSize(10).fillColor(colors.ink);
  document.text(value, x, y, { width });
  return y + document.heightOfString(value, { width }) + 9;
}

function drawTableHeader(document, x, y, columns) {
  const { description, quantity, unitPrice, amount } = columns;
  const height = 28;
  document.rect(x, y, description + quantity + unitPrice + amount, height)
    .fill(colors.accent);
  document.font("Helvetica-Bold").fontSize(9).fillColor(colors.white);
  document.text("Descripción", x + 8, y + 9, { width: description - 16 });
  document.text("Cant.", x + description, y + 9, {
    width: quantity,
    align: "center"
  });
  document.text("Valor unit.", x + description + quantity + 4, y + 9, {
    width: unitPrice - 8,
    align: "right"
  });
  document.text("Importe", x + description + quantity + unitPrice + 4, y + 9, {
    width: amount - 8,
    align: "right"
  });
  return y + height;
}

function measureItemRow(document, item, descriptionWidth) {
  const name = item.nombre || "Producto";
  const description = [
    item.codigo,
    item.talla ? `Talla ${item.talla}` : "",
    item.color
  ].filter(Boolean).join(" · ");

  document.font("Helvetica-Bold").fontSize(10);
  const nameHeight = document.heightOfString(name, {
    width: descriptionWidth - 16
  });
  document.font("Helvetica").fontSize(8);
  const detailHeight = description
    ? document.heightOfString(description, { width: descriptionWidth - 16 }) + 2
    : 0;

  return {
    name,
    description,
    height: Math.max(34, nameHeight + detailHeight + 12)
  };
}

function drawItemRow(document, item, row, x, y, columns, alternate) {
  const rowWidth = columns.description + columns.quantity +
    columns.unitPrice + columns.amount;
  if (alternate) {
    document.rect(x, y, rowWidth, row.height).fill(colors.row);
  }
  document.strokeColor("#D9E1E5")
    .moveTo(x, y + row.height)
    .lineTo(x + rowWidth, y + row.height)
    .stroke();

  document.font("Helvetica-Bold").fontSize(10).fillColor(colors.ink)
    .text(row.name, x + 8, y + 6, {
      width: columns.description - 16
    });
  if (row.description) {
    document.font("Helvetica-Bold").fontSize(10);
    const nameHeight = document.heightOfString(row.name, {
      width: columns.description - 16
    });
    document.font("Helvetica").fontSize(8).fillColor(colors.muted)
      .text(row.description, x + 8, y + 7 + nameHeight, {
        width: columns.description - 16
      });
  }

  document.font("Helvetica").fontSize(9).fillColor(colors.ink);
  document.text(String(Number(item.cantidad)), x + columns.description, y + 9, {
    width: columns.quantity,
    align: "center"
  });
  document.text(formatCurrency(item.precio_unitario),
    x + columns.description + columns.quantity + 4,
    y + 9,
    { width: columns.unitPrice - 8, align: "right" });
  document.text(formatCurrency(item.subtotal),
    x + columns.description + columns.quantity + columns.unitPrice + 4,
    y + 9,
    { width: columns.amount - 8, align: "right" });
}

function drawTotalLine(document, label, amount, x, y, width) {
  document.font("Helvetica").fontSize(10).fillColor(colors.ink)
    .text(label, x, y, { width: width / 2 });
  document.text(formatCurrency(amount), x + width / 2, y, {
    width: width / 2,
    align: "right"
  });
}

function createSaleReceiptPdf(sale, items) {
  const document = new PDFDocument({ size: "LETTER", margin: 48 });
  const x = document.page.margins.left;
  const width = document.page.width - x - document.page.margins.right;
  const columns = {
    description: 280,
    quantity: 46,
    unitPrice: 96,
    amount: width - 422
  };

  document.rect(0, 0, document.page.width, 12).fill(colors.accent);
  document.image(logoPath, x, 34, { fit: [180, 64] });
  document.font("Helvetica-Bold").fontSize(10).fillColor(colors.accent)
    .text("COMPROBANTE DE VENTA", x + 190, 48, { width: 176 });
  document.font("Helvetica").fontSize(8).fillColor(colors.muted)
    .text("Documento interno", x + 190, 65, { width: 176 });
  document.fontSize(8).fillColor(colors.muted)
    .text("No es factura electrónica", x + 190, 79, { width: 176 });

  const numberBoxX = document.page.width - document.page.margins.right - 136;
  document.roundedRect(numberBoxX, 34, 136, 68, 6).fill(colors.pale);
  document.roundedRect(numberBoxX, 34, 136, 68, 6)
    .lineWidth(0.7)
    .strokeColor(colors.gold)
    .stroke();
  document.font("Helvetica-Bold").fontSize(8).fillColor(colors.accent)
    .text("COMPROBANTE N.º", numberBoxX + 8, 46, {
      width: 120,
      align: "center"
    });
  document.fontSize(17).fillColor(colors.ink)
    .text(`#${sale.id_venta}`, numberBoxX + 8, 64, {
      width: 120,
      align: "center"
    });

  document.rect(x, 116, width, 2).fill(colors.gold);

  const leftWidth = 290;
  const rightX = x + 330;
  const rightWidth = width - 330;
  let leftY = 138;
  leftY = writeDetail(
    document,
    "Cliente",
    sale.cliente || "Venta general",
    x,
    leftY,
    leftWidth
  );
  if (sale.documento) {
    leftY = writeDetail(document, "Documento", sale.documento, x, leftY, leftWidth);
  }
  if (sale.telefono) {
    leftY = writeDetail(document, "Teléfono", sale.telefono, x, leftY, leftWidth);
  }
  if (sale.direccion) {
    leftY = writeDetail(document, "Dirección", sale.direccion, x, leftY, leftWidth);
  }

  let rightY = 138;
  rightY = writeDetail(
    document,
    "Fecha de venta",
    formatSaleDate(sale.fecha_venta),
    rightX,
    rightY,
    rightWidth
  );
  rightY = writeDetail(
    document,
    "Forma de pago",
    sale.modo_pago || "No especificada",
    rightX,
    rightY,
    rightWidth
  );
  writeDetail(
    document,
    "Atendió",
    sale.vendedor || "No especificado",
    rightX,
    rightY,
    rightWidth
  );

  let y = Math.max(leftY, rightY) + 10;
  const tableX = x;
  const footerSpace = 205;
  const drawContinuationHeader = () => {
    const headerY = document.page.margins.top;
    document.font("Helvetica-Bold").fontSize(10).fillColor(colors.ink)
      .text(`Comprobante #${sale.id_venta} · Continuación`, x, headerY);
    y = drawTableHeader(document, tableX, headerY + 24, columns);
  };

  y = drawTableHeader(document, tableX, y, columns);
  if (items.length === 0) {
    document.font("Helvetica").fontSize(10).fillColor(colors.muted)
      .text("Esta venta no tiene productos registrados.", tableX + 8, y + 10);
    y += 38;
  }

  items.forEach((item, index) => {
    const row = measureItemRow(document, item, columns.description);
    if (y + row.height + footerSpace > document.page.height -
        document.page.margins.bottom) {
      document.addPage();
      y = document.page.margins.top;
      drawContinuationHeader();
    }
    drawItemRow(document, item, row, tableX, y, columns, index % 2 === 1);
    y += row.height;
  });

  if (y + footerSpace > document.page.height - document.page.margins.bottom) {
    document.addPage();
    y = document.page.margins.top;
    drawContinuationHeader();
  }

  const totalWidth = 232;
  const totalX = x + width - totalWidth;
  y += 16;
  drawTotalLine(document, "Subtotal", sale.subtotal, totalX, y, totalWidth);
  y += 19;
  if (Number(sale.descuento) > 0) {
    drawTotalLine(document, "Descuento", sale.descuento, totalX, y, totalWidth);
    y += 19;
  }
  document.roundedRect(totalX, y, totalWidth, 34, 4).fill(colors.accent);
  document.rect(totalX, y, 4, 34).fill(colors.gold);
  document.font("Helvetica-Bold").fontSize(11).fillColor(colors.white)
    .text("TOTAL", totalX + 12, y + 11, { width: 90 });
  document.text(formatCurrency(sale.total), totalX + 100, y + 11, {
    width: totalWidth - 112,
    align: "right"
  });
  y += 54;

  document.rect(x, y, width, 1).fill("#D9E1E5");
  y += 12;
  document.font("Helvetica-Bold").fontSize(8).fillColor(colors.accent)
    .text("INFORMACIÓN", x, y);
  y += 12;
  document.font("Helvetica").fontSize(8).fillColor(colors.muted)
    .text(
      "Comprobante para control interno. No reemplaza una factura electrónica.",
      x,
      y,
      { width }
    );
  y += 18;
  document.font("Helvetica-Bold").fontSize(9).fillColor(colors.ink)
    .text("Gracias por tu compra.", x, y, { width, align: "center" });

  return document;
}

module.exports = createSaleReceiptPdf;

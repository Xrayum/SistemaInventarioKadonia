const test = require("node:test");
const assert = require("node:assert/strict");
const createSaleReceiptPdf = require("../utils/sale-receipt-pdf");

function getPdfBuffer(document) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    document.on("data", chunk => chunks.push(chunk));
    document.once("end", () => resolve(Buffer.concat(chunks)));
    document.once("error", reject);
    document.end();
  });
}

test("genera un PDF de comprobante interno para una venta", async () => {
  const document = createSaleReceiptPdf({
    id_venta: 31,
    fecha_venta: "2026-12-08T15:00:00.000Z",
    modo_pago: "Efectivo",
    subtotal: 50000,
    descuento: 0,
    total: 50000,
    cliente: "Cliente de prueba",
    documento: "123",
    telefono: "3000000000",
    direccion: "Calle 10 # 20-30",
    vendedor: "Usuario de prueba"
  }, [{
    nombre: "Jean recto",
    codigo: "JN-01",
    talla: "10",
    color: "Azul",
    cantidad: 2,
    precio_unitario: 25000,
    descuento: 0,
    subtotal: 50000
  }]);

  const pdf = await getPdfBuffer(document);
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.length > 1000);
});

test("continúa el detalle en otra página cuando no cabe en una sola", async () => {
  const items = Array.from({ length: 22 }, (_, index) => ({
    nombre: `Jean de prueba ${index + 1}`,
    codigo: `JK-${index + 1}`,
    talla: "32",
    color: "Azul",
    cantidad: 1,
    precio_unitario: 85000,
    descuento: 0,
    subtotal: 85000
  }));
  const document = createSaleReceiptPdf({
    id_venta: 31,
    fecha_venta: "2026-12-08T15:00:00.000Z",
    modo_pago: "Efectivo",
    subtotal: 1870000,
    descuento: 0,
    total: 1870000,
    cliente: "Cliente de prueba",
    vendedor: "Usuario de prueba"
  }, items);

  const pdf = await getPdfBuffer(document);
  const pages = pdf.toString("latin1").match(/\/Type \/Page\b/g) || [];
  assert.ok(pages.length > 1);
});

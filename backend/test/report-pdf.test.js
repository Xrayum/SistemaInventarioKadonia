const test = require("node:test");
const assert = require("node:assert/strict");
const createReportPdf = require("../utils/report-pdf");

function getPdfBuffer(document) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    document.on("data", chunk => chunks.push(chunk));
    document.once("end", () => resolve(Buffer.concat(chunks)));
    document.once("error", reject);
    document.end();
  });
}

function baseReport(tipo, registros = []) {
  return {
    tipo,
    titulo: {
      resumen: "Resumen general",
      ventas: "Ventas por vendedor",
      compras: "Compras por proveedor",
      inventario: "Inventario y stock bajo"
    }[tipo],
    desde: "2026-12-01",
    hasta: "2026-12-08",
    generadoPor: "Usuario de prueba",
    generadoEn: "2026-12-08T15:00:00.000Z",
    resumen: {
      ventas: {
        cantidad: 2,
        total: 130000,
        reembolsos: 10000,
        neto: 120000
      },
      compras: { cantidad: 1, total: 50000 },
      productos: { cantidad: 3, unidades: 12 }
    },
    filtroProveedor: "Todos los proveedores",
    ultimasCompras: [],
    productosStockBajo: [{
      nombre: "Jean recto",
      referencia: "JK-01",
      cantidad: 1,
      stock_minimo: 3
    }],
    registros
  };
}

test("genera PDF de reportes de ventas, compras, inventario y resumen", async () => {
  const summaryReport = baseReport("resumen");
  summaryReport.ultimasCompras = [{
    id_compra: 12,
    fecha_compra: "2026-12-08T15:00:00.000Z",
    proveedor: "Sin proveedor",
    responsable: "Usuario de prueba",
    productos: "Tela x2",
    total: 50000
  }];
  const purchaseReport = baseReport("compras", [{
    id_compra: 12,
    fecha_compra: "2026-12-08T15:00:00.000Z",
    proveedor: "Sin proveedor",
    responsable: "Usuario de prueba",
    productos: "Tela x2",
    total: 50000
  }]);
  purchaseReport.filtroProveedor = "Sin proveedor";
  const reports = [
    summaryReport,
    baseReport("ventas", [{
      id_venta: 31,
      fecha_venta: "2026-12-08T15:00:00.000Z",
      cliente: "Cliente de prueba",
      vendedor: "Usuario de prueba",
      productos: "Jean recto x1",
      modo_pago: "Efectivo",
      monto_reembolsado: 0,
      total_neto: 85000,
      total: 85000
    }]),
    purchaseReport,
    baseReport("inventario", [{
      codigo: "JK-01",
      referencia: "REF-01",
      nombre: "Jean recto",
      categoria: "Jeans",
      cantidad: 1,
      stock_minimo: 3
    }])
  ];

  for (const report of reports) {
    const pdf = await getPdfBuffer(createReportPdf(report));
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    assert.ok(pdf.length > 1000);
  }
});

test("continúa las tablas de reportes en páginas adicionales", async () => {
  const sales = Array.from({ length: 60 }, (_, index) => ({
    id_venta: index + 1,
    fecha_venta: "2026-12-08T15:00:00.000Z",
    cliente: `Cliente ${index + 1}`,
    vendedor: "Usuario de prueba",
    productos: "Jean recto clásico talla 32 x1",
    modo_pago: "Efectivo",
    monto_reembolsado: 0,
    total_neto: 85000,
    total: 85000
  }));
  const pdf = await getPdfBuffer(createReportPdf(baseReport("ventas", sales)));
  const pages = pdf.toString("latin1").match(/\/Type \/Page\b/g) || [];
  assert.ok(pages.length > 1);
});

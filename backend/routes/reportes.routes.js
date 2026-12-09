const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");
const requireRole = require("../middleware/role.middleware");
const createReportPdf = require("../utils/report-pdf");

router.use(authenticate);

router.get("/dashboard", async (req, res) => {
  try {
    const database = db.promise();
    const [[productCounts]] = await database.query(
      `SELECT COUNT(*) AS productos,
              COALESCE(SUM(i.cantidad), 0) AS unidades,
              COALESCE(
                SUM(COALESCE(i.cantidad, 0) <= p.stock_minimo),
                0
              ) AS stockBajo
       FROM productos p
       LEFT JOIN inventario i ON i.id_producto = p.id_producto
       WHERE p.estado = 1`
    );
    const [[salesToday]] = await database.query(
      `SELECT COUNT(*) AS total FROM ventas
       WHERE estado = 'completada' AND DATE(fecha_venta) = CURDATE()`
    );
    let purchasesToday = { total: null };
    if (["administrador", "supervisor"].includes(req.user.rol)) {
      [[purchasesToday]] = await database.query(
        `SELECT COUNT(*) AS total FROM compras
         WHERE estado = 'recibida' AND DATE(fecha_compra) = CURDATE()`
      );
    }
    const [lowStock] = await database.query(
      `SELECT p.id_producto, p.referencia, p.nombre, p.color, p.talla,
              COALESCE(i.cantidad, 0) AS cantidad, p.stock_minimo
       FROM productos p
       LEFT JOIN inventario i ON i.id_producto = p.id_producto
       WHERE p.estado = 1
         AND COALESCE(i.cantidad, 0) <= p.stock_minimo
       ORDER BY i.cantidad, p.nombre
       LIMIT 10`
    );
    const [recentSales] = await database.query(
      `SELECT v.id_venta, v.fecha_venta, v.total,
              COALESCE(
                (SELECT SUM(r.monto) FROM reembolsos r
                 WHERE r.id_venta = v.id_venta),
                0
              ) AS monto_reembolsado,
              v.total - COALESCE(
                (SELECT SUM(r.monto) FROM reembolsos r
                 WHERE r.id_venta = v.id_venta),
                0
              ) AS total_neto,
              COALESCE(c.nombre, 'Venta general') AS cliente,
              GROUP_CONCAT(
                CONCAT(
                  p.nombre, ' - Color: ', p.color, ' - Talla: ', p.talla
                )
                ORDER BY p.nombre, p.color, p.talla SEPARATOR ', '
              ) AS productos
       FROM ventas v
       LEFT JOIN clientes c ON c.id_cliente = v.id_cliente
       LEFT JOIN detalle_ventas d ON d.id_venta = v.id_venta
       LEFT JOIN productos p ON p.id_producto = d.id_producto
       WHERE v.estado = 'completada'
       GROUP BY v.id_venta, v.fecha_venta, v.total, c.nombre
       ORDER BY v.fecha_venta DESC
       LIMIT 5`
    );
    const [weeklySales] = await database.query(
      `SELECT DATE(fecha_venta) AS fecha, SUM(total) AS total
       FROM ventas
       WHERE estado = 'completada'
         AND fecha_venta >= CURDATE() - INTERVAL 6 DAY
       GROUP BY DATE(fecha_venta)
       ORDER BY fecha`
    );
    const [categoryCounts] = await database.query(
      `SELECT c.nombre, COUNT(p.id_producto) AS total
       FROM categorias c
       LEFT JOIN productos p
         ON p.id_categoria = c.id_categoria AND p.estado = 1
       WHERE c.estado = 1
       GROUP BY c.id_categoria, c.nombre
       ORDER BY c.nombre`
    );

    return res.json({
      productos: Number(productCounts.productos),
      unidades: Number(productCounts.unidades),
      stockBajo: Number(productCounts.stockBajo),
      ventasHoy: Number(salesToday.total),
      comprasHoy: purchasesToday.total === null
        ? null
        : Number(purchasesToday.total),
      productosStockBajo: lowStock,
      ultimasVentas: recentSales,
      ventasSemana: weeklySales,
      productosPorCategoria: categoryCounts
    });
  } catch (error) {
    console.error("Error generando datos del dashboard:", error.message);
    return res.status(500).json({
      mensaje: "No se pudieron cargar los datos del dashboard."
    });
  }
});

const reportTemplates = {
  resumen: "Resumen general",
  ventas: "Ventas por vendedor",
  compras: "Compras por proveedor",
  inventario: "Inventario y stock bajo"
};

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}

function getReportOptions(req, res) {
  const tipo = req.query.tipo === undefined ? "resumen" : req.query.tipo;
  const desde = req.query.desde === undefined ? "" : req.query.desde;
  const hasta = req.query.hasta === undefined ? "" : req.query.hasta;
  const proveedor = req.query.proveedor === undefined ? "" : req.query.proveedor;

  if (
    typeof tipo !== "string" ||
    !Object.prototype.hasOwnProperty.call(reportTemplates, tipo)
  ) {
    res.status(400).json({ mensaje: "Selecciona una plantilla de reporte válida." });
    return null;
  }
  if (
    (desde !== "" && !isValidDate(desde)) ||
    (hasta !== "" && !isValidDate(hasta)) ||
    (desde && hasta && desde > hasta)
  ) {
    res.status(400).json({
      mensaje: "El rango de fechas no es válido."
    });
    return null;
  }
  if (tipo === "inventario" && (desde || hasta)) {
    res.status(400).json({
      mensaje: "El reporte de inventario muestra el estado actual y no admite fechas."
    });
    return null;
  }

  let proveedorId = null;
  let sinProveedor = false;
  if (proveedor !== "") {
    if (tipo !== "compras" || typeof proveedor !== "string") {
      res.status(400).json({
        mensaje: "El filtro de proveedor solo se admite en reportes de compras."
      });
      return null;
    }
    if (proveedor === "sin_proveedor") {
      sinProveedor = true;
    } else if (/^[1-9]\d*$/.test(proveedor) &&
        Number.isSafeInteger(Number(proveedor))) {
      proveedorId = Number(proveedor);
    } else {
      res.status(400).json({ mensaje: "El proveedor seleccionado no es válido." });
      return null;
    }
  }

  return { tipo, desde, hasta, proveedorId, sinProveedor };
}

function getDateFilter(column, options, requiredConditions = []) {
  const conditions = [...requiredConditions];
  const values = [];
  if (options.desde) {
    conditions.push(`${column} >= ?`);
    values.push(`${options.desde} 00:00:00`);
  }
  if (options.hasta) {
    conditions.push(`${column} < DATE_ADD(?, INTERVAL 1 DAY)`);
    values.push(`${options.hasta} 00:00:00`);
  }
  return {
    where: conditions.length ? `WHERE ${conditions.join(" AND ")}` : "",
    values
  };
}

async function getSalesRows(database, options, limit) {
  const filter = getDateFilter(
    "v.fecha_venta",
    options,
    ["v.estado = 'completada'"]
  );
  const limitClause = limit ? `LIMIT ${limit}` : "";
  const [rows] = await database.query(
    `SELECT v.id_venta, v.fecha_venta, v.modo_pago, v.total,
            COALESCE(c.nombre, 'Venta general') AS cliente,
            u.nombre_completo AS vendedor,
            COALESCE(
              (SELECT SUM(r.monto) FROM reembolsos r
               WHERE r.id_venta = v.id_venta),
              0
            ) AS monto_reembolsado,
            v.total - COALESCE(
              (SELECT SUM(r.monto) FROM reembolsos r
               WHERE r.id_venta = v.id_venta),
              0
            ) AS total_neto,
            GROUP_CONCAT(
              CONCAT(
                p.nombre, ' - Color: ', p.color, ' - Talla: ', p.talla,
                ' x', d.cantidad
              )
              ORDER BY p.nombre, p.color, p.talla SEPARATOR ', '
            ) AS productos
     FROM ventas v
     INNER JOIN usuarios u ON u.id_usuario = v.id_usuario
     LEFT JOIN clientes c ON c.id_cliente = v.id_cliente
     LEFT JOIN detalle_ventas d ON d.id_venta = v.id_venta
     LEFT JOIN productos p ON p.id_producto = d.id_producto
     ${filter.where}
     GROUP BY v.id_venta, v.fecha_venta, v.modo_pago, v.total,
              c.nombre, u.nombre_completo
     ORDER BY v.fecha_venta DESC
     ${limitClause}`,
    filter.values
  );
  return rows;
}

async function getPurchaseRows(database, options, limit) {
  const filter = getDateFilter(
    "c.fecha_compra",
    options,
    ["c.estado = 'recibida'"]
  );
  if (options.sinProveedor) {
    filter.where += " AND c.id_proveedor IS NULL";
  } else if (options.proveedorId) {
    filter.where += " AND c.id_proveedor = ?";
    filter.values.push(options.proveedorId);
  }
  const limitClause = limit ? "LIMIT ?" : "";
  if (limit) filter.values.push(limit);
  const [rows] = await database.query(
    `SELECT c.id_compra, c.fecha_compra, c.total,
            COALESCE(p.nombre, 'Sin proveedor') AS proveedor,
            u.nombre_completo AS responsable,
            GROUP_CONCAT(
              CONCAT(
                pr.nombre, ' - Color: ', pr.color, ' - Talla: ', pr.talla,
                ' x', d.cantidad
              )
              ORDER BY pr.nombre, pr.color, pr.talla SEPARATOR ', '
            ) AS productos
     FROM compras c
     INNER JOIN usuarios u ON u.id_usuario = c.id_usuario
     LEFT JOIN proveedores p ON p.id_proveedor = c.id_proveedor
     LEFT JOIN detalle_compras d ON d.id_compra = c.id_compra
     LEFT JOIN productos pr ON pr.id_producto = d.id_producto
     ${filter.where}
     GROUP BY c.id_compra, c.fecha_compra, c.total, p.nombre,
              u.nombre_completo
     ORDER BY c.fecha_compra DESC
     ${limitClause}`,
    filter.values
  );
  return rows;
}

async function getInventoryRows(database) {
  const [rows] = await database.query(
    `SELECT p.codigo, p.referencia, p.nombre, p.color, p.talla,
            c.nombre AS categoria,
            COALESCE(i.cantidad, 0) AS cantidad, p.stock_minimo
     FROM productos p
     INNER JOIN categorias c ON c.id_categoria = p.id_categoria
     LEFT JOIN inventario i ON i.id_producto = p.id_producto
     WHERE p.estado = 1
     ORDER BY (COALESCE(i.cantidad, 0) <= p.stock_minimo) DESC, p.nombre`
  );
  return rows;
}

async function buildReport(database, options, generatedBy) {
  const report = {
    ...options,
    titulo: reportTemplates[options.tipo],
    generadoPor: generatedBy,
    generadoEn: new Date().toISOString(),
    resumen: null,
    registros: [],
    ultimasCompras: [],
    productosStockBajo: []
  };

  if (options.tipo === "resumen") {
    const salesFilter = getDateFilter(
      "fecha_venta",
      options,
      ["estado = 'completada'"]
    );
    const refundsFilter = getDateFilter(
      "v.fecha_venta",
      options,
      ["v.estado = 'completada'"]
    );
    const purchasesFilter = getDateFilter(
      "fecha_compra",
      options,
      ["estado = 'recibida'"]
    );
    const [[sales]] = await database.query(
      `SELECT COUNT(*) AS cantidad, COALESCE(SUM(total), 0) AS total
       FROM ventas ${salesFilter.where}`,
      salesFilter.values
    );
    const [[purchases]] = await database.query(
      `SELECT COUNT(*) AS cantidad, COALESCE(SUM(total), 0) AS total
       FROM compras ${purchasesFilter.where}`,
      purchasesFilter.values
    );
    const [[refunds]] = await database.query(
      `SELECT COALESCE(SUM(r.monto), 0) AS total
       FROM reembolsos r
       INNER JOIN ventas v ON v.id_venta = r.id_venta
       ${refundsFilter.where}`,
      refundsFilter.values
    );
    const [[products]] = await database.query(
      `SELECT COUNT(*) AS cantidad,
              COALESCE(SUM(i.cantidad), 0) AS unidades
       FROM productos p
       LEFT JOIN inventario i ON i.id_producto = p.id_producto
       WHERE p.estado = 1`
    );
    const [lowStock] = await database.query(
      `SELECT p.nombre, p.referencia, p.color, p.talla, p.stock_minimo,
              COALESCE(i.cantidad, 0) AS cantidad
       FROM productos p
       LEFT JOIN inventario i ON i.id_producto = p.id_producto
       WHERE p.estado = 1
         AND COALESCE(i.cantidad, 0) <= p.stock_minimo
       ORDER BY COALESCE(i.cantidad, 0), p.nombre`
    );
    report.resumen = {
      ventas: {
        cantidad: Number(sales.cantidad),
        total: Number(sales.total),
        reembolsos: Number(refunds.total),
        neto: Number(sales.total) - Number(refunds.total)
      },
      compras: {
        cantidad: Number(purchases.cantidad),
        total: Number(purchases.total)
      },
      productos: {
        cantidad: Number(products.cantidad),
        unidades: Number(products.unidades)
      }
    };
    report.registros = await getSalesRows(database, options, 20);
    report.ultimasCompras = await getPurchaseRows(database, options, 20);
    report.productosStockBajo = lowStock;
  } else if (options.tipo === "ventas") {
    report.registros = await getSalesRows(database, options);
  } else if (options.tipo === "compras") {
    report.filtroProveedor = "Todos los proveedores";
    if (options.sinProveedor) {
      report.filtroProveedor = "Sin proveedor";
    } else if (options.proveedorId) {
      const [[supplier]] = await database.query(
        "SELECT nombre FROM proveedores WHERE id_proveedor = ?",
        [options.proveedorId]
      );
      report.filtroProveedor = supplier
        ? supplier.nombre
        : `Proveedor #${options.proveedorId}`;
    }
    report.registros = await getPurchaseRows(database, options);
  } else {
    report.registros = await getInventoryRows(database);
  }

  return report;
}

router.get("/", requireRole("administrador", "supervisor"), async (req, res) => {
  const options = getReportOptions(req, res);
  if (!options) return;

  try {
    const report = await buildReport(db.promise(), options, req.user.nombre);
    return res.json(report);
  } catch (error) {
    console.error("Error generando reporte:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo generar el reporte."
    });
  }
});

router.get("/pdf", requireRole("administrador", "supervisor"), async (req, res) => {
  const options = getReportOptions(req, res);
  if (!options) return;

  try {
    const report = await buildReport(db.promise(), options, req.user.nombre);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="reporte-${report.tipo}.pdf"`
    );

    const document = createReportPdf(report);
    document.on("error", error => {
      console.error("Error generando PDF:", error.message);
      res.destroy(error);
    });
    document.pipe(res);
    document.end();
  } catch (error) {
    console.error("Error preparando PDF de reportes:", error.message);
    if (!res.headersSent) {
      return res.status(500).json({
        mensaje: "No se pudo generar el PDF del reporte."
      });
    }
    return res.destroy(error);
  }
});

module.exports = router;
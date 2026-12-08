const express = require("express");
const router = express.Router();
const createSaleReceiptPdf = require("../utils/sale-receipt-pdf");
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");
const requireRole = require("../middleware/role.middleware");
const registrarAuditoria = require("../utils/auditoria");
const parsePagination = require("../utils/pagination");
const {
  aggregateInventoryItems,
  planInventoryReversal
} = require("../utils/inventory-reversal");

router.use(authenticate);

function listSales(completedOnly) {
  return async (req, res) => {
    let requestedPage;
    let limit;
    try {
      ({ page: requestedPage, limit } = parsePagination(req.query));
    } catch (error) {
      return res.status(400).json({ mensaje: error.message });
    }

    const stateFilter = completedOnly
      ? "WHERE estado = 'completada'"
      : "";
    const salesFilter = completedOnly
      ? "WHERE v.estado = 'completada'"
      : "";
    try {
      const database = db.promise();
      const [[count]] = await database.query(
        `SELECT COUNT(*) AS total FROM ventas ${stateFilter}`
      );
      const total = Number(count.total);
      const totalPaginas = Math.max(1, Math.ceil(total / limit));
      const pagina = Math.min(requestedPage, totalPaginas);
      const offset = (pagina - 1) * limit;
      const [sales] = await database.query(
        `SELECT v.id_venta, v.fecha_venta, v.total, v.estado, v.modo_pago,
                COALESCE(c.nombre, 'Venta general') AS cliente,
                GROUP_CONCAT(p.nombre ORDER BY p.nombre SEPARATOR ', ') AS productos
         FROM ventas v
         LEFT JOIN clientes c ON c.id_cliente = v.id_cliente
         LEFT JOIN detalle_ventas d ON d.id_venta = v.id_venta
         LEFT JOIN productos p ON p.id_producto = d.id_producto
         ${salesFilter}
         GROUP BY v.id_venta, v.fecha_venta, v.total, v.estado,
                  v.modo_pago, c.nombre
         ORDER BY v.fecha_venta DESC, v.id_venta DESC
         LIMIT ? OFFSET ?`,
        [limit, offset]
      );
      return res.json({
        items: sales,
        pagina,
        limite: limit,
        total,
        totalPaginas
      });
    } catch (error) {
      const recordType = completedOnly ? "comprobantes" : "ventas";
      console.error(`Error consultando ${recordType}:`, error.message);
      return res.status(500).json({
        mensaje: completedOnly
          ? "No se pudieron consultar los comprobantes."
          : "No se pudieron consultar las ventas."
      });
    }
  };
}

router.get("/", listSales(false));
router.get("/comprobantes", listSales(true));

router.get("/:id/comprobante.pdf", async (req, res) => {
  const saleId = Number(req.params.id);
  if (!Number.isSafeInteger(saleId) || saleId <= 0) {
    return res.status(400).json({ mensaje: "El número de venta no es válido." });
  }

  try {
    const database = db.promise();
    const [sales] = await database.query(
      `SELECT v.id_venta, v.fecha_venta, v.modo_pago, v.subtotal,
              v.descuento, v.total, v.estado,
              COALESCE(c.nombre, 'Venta general') AS cliente,
              c.documento, c.telefono, c.direccion,
              u.nombre_completo AS vendedor
       FROM ventas v
       LEFT JOIN clientes c ON c.id_cliente = v.id_cliente
       INNER JOIN usuarios u ON u.id_usuario = v.id_usuario
       WHERE v.id_venta = ?`,
      [saleId]
    );
    if (!sales.length) {
      return res.status(404).json({ mensaje: "Venta no encontrada." });
    }
    if (sales[0].estado !== "completada") {
      return res.status(409).json({
        mensaje: "No se puede generar un comprobante para una venta anulada."
      });
    }

    const [items] = await database.query(
      `SELECT d.cantidad, d.precio_unitario, d.descuento, d.subtotal,
              p.nombre, p.codigo, p.talla, p.color
       FROM detalle_ventas d
       INNER JOIN productos p ON p.id_producto = d.id_producto
       WHERE d.id_venta = ?
       ORDER BY d.id_detalle_venta`,
      [saleId]
    );
    const document = createSaleReceiptPdf(sales[0], items);
    document.on("error", error => {
      console.error("Error generando comprobante de venta:", error.message);
      res.destroy(error);
    });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="comprobante-venta-${saleId}.pdf"`
    );
    document.pipe(res);
    document.end();
  } catch (error) {
    console.error("Error preparando comprobante de venta:", error.message);
    if (res.headersSent) return res.destroy(error);
    return res.status(500).json({
      mensaje: "No se pudo generar el comprobante de venta."
    });
  }
});

router.post("/", async (req, res) => {
  const { id_cliente, modo_pago, items } = req.body;

  if (
    id_cliente !== undefined &&
    id_cliente !== null &&
    id_cliente !== "" &&
    (    !Number.isSafeInteger(Number(id_cliente)) || Number(id_cliente) <= 0)
  ) {
    return res.status(400).json({
      mensaje: "El cliente seleccionado no es válido."
    });
  }

  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    items.some(item =>
      !item ||
      typeof item !== "object" ||
      !Number.isSafeInteger(Number(item.id_producto)) ||
      Number(item.id_producto) <= 0 ||
      !Number.isSafeInteger(Number(item.cantidad)) ||
      Number(item.cantidad) <= 0 ||
      Number(item.cantidad) > 4294967295
    )
  ) {
    return res.status(400).json({
      mensaje: "Agrega al menos un producto con una cantidad válida."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    const clientId = id_cliente ? Number(id_cliente) : null;
    if (clientId !== null) {
      const [clients] = await connection.execute(
        "SELECT id_cliente FROM clientes WHERE id_cliente = ? AND estado = 1 FOR UPDATE",
        [clientId]
      );
      if (!clients.length) {
        const error = new Error("El cliente seleccionado no existe o está inactivo.");
        error.status = 400;
        throw error;
      }
    }

    const [saleResult] = await connection.execute(
      `INSERT INTO ventas
        (id_cliente, id_usuario, modo_pago, subtotal, descuento, total)
       VALUES (?, ?, ?, 0, 0, 0)`,
      [
        clientId,
        req.user.id,
        typeof modo_pago === "string" && modo_pago.trim()
          ? modo_pago.trim()
          : "Efectivo"
      ]
    );

    let subtotal = 0;
    for (const item of items) {
      const productId = Number(item.id_producto);
      const quantity = Number(item.cantidad);
      const [products] = await connection.execute(
        `SELECT p.precio_venta, i.cantidad
         FROM productos p
         INNER JOIN inventario i ON i.id_producto = p.id_producto
         WHERE p.id_producto = ? AND p.estado = 1
         FOR UPDATE`,
        [productId]
      );

      if (!products.length) {
        const error = new Error("Uno de los productos no existe o está inactivo.");
        error.status = 404;
        throw error;
      }

      if (Number(products[0].cantidad) < quantity) {
        const error = new Error(`Stock insuficiente para el producto ${productId}.`);
        error.status = 409;
        throw error;
      }

      const price = Number(products[0].precio_venta);
      const lineTotal = price * quantity;
      subtotal += lineTotal;

      await connection.execute(
        `INSERT INTO detalle_ventas
          (id_venta, id_producto, cantidad, precio_unitario, descuento, subtotal)
         VALUES (?, ?, ?, ?, 0, ?)`,
        [saleResult.insertId, productId, quantity, price, lineTotal]
      );
      await connection.execute(
        "UPDATE inventario SET cantidad = cantidad - ? WHERE id_producto = ?",
        [quantity, productId]
      );
      await connection.execute(
        `INSERT INTO movimientos_inventario
          (id_producto, id_usuario, tipo, cantidad, motivo)
         VALUES (?, ?, 'salida', ?, ?)`,
        [productId, req.user.id, quantity, `Venta #${saleResult.insertId}`]
      );
      await registrarAuditoria(connection, {
        idUsuario: req.user.id,
        accion: "inventario_salida",
        entidad: "inventario",
        entidadId: productId,
        motivo: `Venta #${saleResult.insertId}`,
        detalles: { cantidad: quantity, idVenta: saleResult.insertId }
      });
    }

    await connection.execute(
      "UPDATE ventas SET subtotal = ?, total = ? WHERE id_venta = ?",
      [subtotal, subtotal, saleResult.insertId]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "venta_registrada",
      entidad: "venta",
      entidadId: saleResult.insertId,
      motivo: "Venta registrada",
      detalles: { total: subtotal, productos: items.length }
    });
    await connection.commit();
    return res.status(201).json({
      mensaje: "Venta registrada correctamente.",
      id_venta: saleResult.insertId,
      total: subtotal
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo venta:", rollbackError.message);
      }
    }
    if (error.status) {
      return res.status(error.status).json({ mensaje: error.message });
    }
    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({
        mensaje: "El cliente seleccionado no existe."
      });
    }
    console.error("Error registrando venta:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo registrar la venta."
    });
  } finally {
    if (connection) connection.release();
  }
});

router.patch("/:id/anular", requireRole("administrador", "supervisor"), async (req, res) => {
  const saleId = Number(req.params.id);
  const motivo = typeof req.body.motivo === "string" ? req.body.motivo.trim() : "";
  if (
    !Number.isSafeInteger(saleId) ||
    saleId <= 0 ||
    motivo.length < 3 ||
    motivo.length > 255
  ) {
    return res.status(400).json({
      mensaje: "La venta o el motivo de anulación no son válidos."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    const [sales] = await connection.execute(
      "SELECT estado FROM ventas WHERE id_venta = ? FOR UPDATE",
      [saleId]
    );
    if (!sales.length) {
      const error = new Error("Venta no encontrada.");
      error.status = 404;
      throw error;
    }
    if (sales[0].estado !== "completada") {
      const error = new Error("La venta ya fue anulada o no se puede anular.");
      error.status = 409;
      throw error;
    }

    const [details] = await connection.execute(
      `SELECT id_producto, cantidad
       FROM detalle_ventas
       WHERE id_venta = ?
       ORDER BY id_producto`,
      [saleId]
    );
    const items = aggregateInventoryItems(details);
    if (items.length === 0) {
      const error = new Error("La venta no tiene productos para devolver al inventario.");
      error.status = 409;
      throw error;
    }
    const productIds = items.map(item => item.id_producto);
    const placeholders = productIds.map(() => "?").join(", ");
    const [stockRows] = await connection.execute(
      `SELECT id_producto, cantidad
       FROM inventario
       WHERE id_producto IN (${placeholders})
       ORDER BY id_producto
       FOR UPDATE`,
      productIds
    );
    const reversal = planInventoryReversal(items, stockRows, "entrada");

    for (const item of reversal) {
      await connection.execute(
        "UPDATE inventario SET cantidad = ? WHERE id_producto = ?",
        [item.cantidadNueva, item.id_producto]
      );
      await connection.execute(
        `INSERT INTO movimientos_inventario
          (id_producto, id_usuario, tipo, cantidad, motivo)
         VALUES (?, ?, 'entrada', ?, ?)`,
        [
          item.id_producto,
          req.user.id,
          item.cantidad,
          `Anulación venta #${saleId}`
        ]
      );
    }

    await connection.execute(
      "UPDATE ventas SET estado = 'anulada' WHERE id_venta = ?",
      [saleId]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "venta_anulada",
      entidad: "venta",
      entidadId: saleId,
      motivo,
      detalles: { productos: reversal }
    });
    await connection.commit();
    return res.json({
      mensaje: "Venta anulada y productos devueltos al inventario."
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo anulación de venta:", rollbackError.message);
      }
    }
    if (error.status) {
      return res.status(error.status).json({ mensaje: error.message });
    }
    console.error("Error anulando venta:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo anular la venta."
    });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
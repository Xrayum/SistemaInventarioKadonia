const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");
const requireRole = require("../middleware/role.middleware");
const registrarAuditoria = require("../utils/auditoria");
const parsePagination = require("../utils/pagination");
const {
  aggregateInventoryItems,
  planInventoryReversal
} = require("../utils/inventory-reversal");

router.use(authenticate, requireRole("administrador", "supervisor"));

router.get("/", async (req, res) => {
  let requestedPage;
  let limit;
  try {
    ({ page: requestedPage, limit } = parsePagination(req.query));
  } catch (error) {
    return res.status(400).json({ mensaje: error.message });
  }

  try {
    const database = db.promise();
    const [[count]] = await database.query(
      "SELECT COUNT(*) AS total FROM compras"
    );
    const total = Number(count.total);
    const totalPaginas = Math.max(1, Math.ceil(total / limit));
    const pagina = Math.min(requestedPage, totalPaginas);
    const offset = (pagina - 1) * limit;
    const [purchases] = await database.query(
      `SELECT c.id_compra, c.fecha_compra, c.total, c.estado,
              COALESCE(p.nombre, 'Sin proveedor') AS proveedor,
              GROUP_CONCAT(
                CONCAT(pr.nombre, ' - Color: ', pr.color, ' - Talla: ', pr.talla)
                ORDER BY pr.nombre, pr.color, pr.talla SEPARATOR ', '
              ) AS productos
       FROM compras c
       LEFT JOIN proveedores p ON p.id_proveedor = c.id_proveedor
       LEFT JOIN detalle_compras d ON d.id_compra = c.id_compra
       LEFT JOIN productos pr ON pr.id_producto = d.id_producto
       GROUP BY c.id_compra, c.fecha_compra, c.total, c.estado, p.nombre
       ORDER BY c.fecha_compra DESC, c.id_compra DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );
    return res.json({
      items: purchases,
      pagina,
      limite: limit,
      total,
      totalPaginas
    });
  } catch (error) {
    console.error("Error consultando compras:", error.message);
    return res.status(500).json({
      mensaje: "No se pudieron consultar las compras."
    });
  }
});

router.post("/", async (req, res) => {
  const { id_proveedor, items } = req.body;
  const supplierId = id_proveedor === undefined ||
    id_proveedor === null ||
    id_proveedor === ""
    ? null
    : Number(id_proveedor);

  if (
    (supplierId !== null &&
      (!Number.isSafeInteger(supplierId) || supplierId <= 0)) ||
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

    if (supplierId !== null) {
      const [suppliers] = await connection.execute(
        "SELECT id_proveedor FROM proveedores WHERE id_proveedor = ? AND estado = 1 FOR UPDATE",
        [supplierId]
      );
      if (!suppliers.length) {
        const error = new Error("El proveedor seleccionado no existe o está inactivo.");
        error.status = 400;
        throw error;
      }
    }

    const [purchaseResult] = await connection.execute(
      `INSERT INTO compras (id_proveedor, id_usuario, total, estado)
       VALUES (?, ?, 0, 'recibida')`,
      [supplierId, req.user.id]
    );

    let total = 0;
    for (const item of items) {
      const productId = Number(item.id_producto);
      const quantity = Number(item.cantidad);
      const [products] = await connection.execute(
        `SELECT p.precio_compra, COALESCE(i.cantidad, 0) AS cantidad
         FROM productos p
         LEFT JOIN inventario i ON i.id_producto = p.id_producto
         WHERE p.id_producto = ? AND p.estado = 1
         FOR UPDATE`,
        [productId]
      );

      if (!products.length) {
        const error = new Error("Uno de los productos no existe o está inactivo.");
        error.status = 404;
        throw error;
      }

      if (Number(products[0].cantidad) + quantity > 4294967295) {
        const error = new Error(
          `La compra supera la capacidad de inventario del producto ${productId}.`
        );
        error.status = 409;
        throw error;
      }

      const price = Number(products[0].precio_compra);
      const lineTotal = price * quantity;
      total += lineTotal;

      await connection.execute(
        `INSERT INTO detalle_compras
          (id_compra, id_producto, cantidad, precio_unitario, subtotal)
         VALUES (?, ?, ?, ?, ?)`,
        [purchaseResult.insertId, productId, quantity, price, lineTotal]
      );
      await connection.execute(
        `INSERT INTO inventario (id_producto, cantidad)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE
           cantidad = inventario.cantidad + VALUES(cantidad)`,
        [productId, quantity]
      );
      await connection.execute(
        `INSERT INTO movimientos_inventario
          (id_producto, id_usuario, tipo, cantidad, motivo)
         VALUES (?, ?, 'entrada', ?, ?)`,
        [productId, req.user.id, quantity, `Compra #${purchaseResult.insertId}`]
      );
      await registrarAuditoria(connection, {
        idUsuario: req.user.id,
        accion: "inventario_entrada",
        entidad: "inventario",
        entidadId: productId,
        motivo: `Compra #${purchaseResult.insertId}`,
        detalles: { cantidad: quantity, idCompra: purchaseResult.insertId }
      });
    }

    await connection.execute(
      "UPDATE compras SET total = ? WHERE id_compra = ?",
      [total, purchaseResult.insertId]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "compra_registrada",
      entidad: "compra",
      entidadId: purchaseResult.insertId,
      motivo: "Compra registrada",
      detalles: { total, productos: items.length }
    });
    await connection.commit();
    return res.status(201).json({
      mensaje: "Compra registrada correctamente.",
      id_compra: purchaseResult.insertId,
      total
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo compra:", rollbackError.message);
      }
    }
    if (error.status) {
      return res.status(error.status).json({ mensaje: error.message });
    }
    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({
        mensaje: "El proveedor seleccionado no existe."
      });
    }
    console.error("Error registrando compra:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo registrar la compra."
    });
  } finally {
    if (connection) connection.release();
  }
});

router.patch("/:id/anular", async (req, res) => {
  const purchaseId = Number(req.params.id);
  const motivo = typeof req.body.motivo === "string" ? req.body.motivo.trim() : "";
  if (
    !Number.isSafeInteger(purchaseId) ||
    purchaseId <= 0 ||
    motivo.length < 3 ||
    motivo.length > 255
  ) {
    return res.status(400).json({
      mensaje: "La compra o el motivo de anulación no son válidos."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    const [purchases] = await connection.execute(
      "SELECT estado FROM compras WHERE id_compra = ? FOR UPDATE",
      [purchaseId]
    );
    if (!purchases.length) {
      const error = new Error("Compra no encontrada.");
      error.status = 404;
      throw error;
    }
    if (purchases[0].estado !== "recibida") {
      const error = new Error("La compra ya fue anulada o no se puede anular.");
      error.status = 409;
      throw error;
    }

    const [details] = await connection.execute(
      `SELECT id_producto, cantidad
       FROM detalle_compras
       WHERE id_compra = ?
       ORDER BY id_producto`,
      [purchaseId]
    );
    const items = aggregateInventoryItems(details);
    if (items.length === 0) {
      const error = new Error("La compra no tiene productos para retirar del inventario.");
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
    const reversal = planInventoryReversal(items, stockRows, "salida");

    for (const item of reversal) {
      await connection.execute(
        "UPDATE inventario SET cantidad = ? WHERE id_producto = ?",
        [item.cantidadNueva, item.id_producto]
      );
      await connection.execute(
        `INSERT INTO movimientos_inventario
          (id_producto, id_usuario, tipo, cantidad, motivo)
         VALUES (?, ?, 'salida', ?, ?)`,
        [
          item.id_producto,
          req.user.id,
          item.cantidad,
          `Anulación compra #${purchaseId}`
        ]
      );
    }

    await connection.execute(
      "UPDATE compras SET estado = 'anulada' WHERE id_compra = ?",
      [purchaseId]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "compra_anulada",
      entidad: "compra",
      entidadId: purchaseId,
      motivo,
      detalles: { productos: reversal }
    });
    await connection.commit();
    return res.json({
      mensaje: "Compra anulada y unidades retiradas del inventario."
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo anulación de compra:", rollbackError.message);
      }
    }
    if (error.status) {
      return res.status(error.status).json({ mensaje: error.message });
    }
    console.error("Error anulando compra:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo anular la compra."
    });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
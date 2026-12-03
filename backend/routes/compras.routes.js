const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");
const requireRole = require("../middleware/role.middleware");
const registrarAuditoria = require("../utils/auditoria");

router.use(authenticate, requireRole("administrador", "supervisor"));

router.get("/", async (req, res) => {
  try {
    const [purchases] = await db.promise().query(
      `SELECT c.id_compra, c.fecha_compra, c.total, c.estado,
              COALESCE(p.nombre, 'Sin proveedor') AS proveedor,
              GROUP_CONCAT(pr.nombre ORDER BY pr.nombre SEPARATOR ', ') AS productos
       FROM compras c
       LEFT JOIN proveedores p ON p.id_proveedor = c.id_proveedor
       LEFT JOIN detalle_compras d ON d.id_compra = c.id_compra
       LEFT JOIN productos pr ON pr.id_producto = d.id_producto
       GROUP BY c.id_compra, c.fecha_compra, c.total, c.estado, p.nombre
       ORDER BY c.fecha_compra DESC
       LIMIT 100`
    );
    return res.json(purchases);
  } catch (error) {
    console.error("Error consultando compras:", error.message);
    return res.status(500).json({
      mensaje: "No se pudieron consultar las compras."
    });
  }
});

router.post("/", async (req, res) => {
  const { id_proveedor, items } = req.body;

  if (
    !Number.isInteger(Number(id_proveedor)) ||
    Number(id_proveedor) <= 0 ||
    !Array.isArray(items) ||
    items.length === 0 ||
    items.some(item =>
      !Number.isInteger(Number(item.id_producto)) ||
      Number(item.id_producto) <= 0 ||
      !Number.isInteger(Number(item.cantidad)) ||
      Number(item.cantidad) <= 0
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

    const [suppliers] = await connection.execute(
      "SELECT id_proveedor FROM proveedores WHERE id_proveedor = ? AND estado = 1 FOR UPDATE",
      [Number(id_proveedor)]
    );
    if (!suppliers.length) {
      const error = new Error("El proveedor seleccionado no existe o está inactivo.");
      error.status = 400;
      throw error;
    }

    const [purchaseResult] = await connection.execute(
      `INSERT INTO compras (id_proveedor, id_usuario, total, estado)
       VALUES (?, ?, 0, 'recibida')`,
      [Number(id_proveedor), req.user.id]
    );

    let total = 0;
    for (const item of items) {
      const productId = Number(item.id_producto);
      const quantity = Number(item.cantidad);
      const [products] = await connection.execute(
        `SELECT precio_compra
         FROM productos
         WHERE id_producto = ? AND estado = 1
         FOR UPDATE`,
        [productId]
      );

      if (!products.length) {
        const error = new Error("Uno de los productos no existe o está inactivo.");
        error.status = 404;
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

module.exports = router;
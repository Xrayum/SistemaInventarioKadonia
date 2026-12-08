const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");
const requireRole = require("../middleware/role.middleware");
const registrarAuditoria = require("../utils/auditoria");
const calculateInventoryAdjustment = require("../utils/inventory-adjustment");

router.use(authenticate);

router.get("/", async (req, res) => {
  try {
    const [inventory] = await db.promise().query(
      `SELECT p.id_producto, p.codigo, p.referencia, p.nombre,
              p.talla, p.color, p.precio_venta, p.stock_minimo,
              COALESCE(i.cantidad, 0) AS cantidad,
              i.fecha_actualizada
       FROM productos p
       LEFT JOIN inventario i ON i.id_producto = p.id_producto
       WHERE p.estado = 1
       ORDER BY p.nombre, p.talla`
    );
    return res.json(inventory);
  } catch (error) {
    console.error("Error consultando inventario:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo consultar el inventario."
    });
  }
});

router.post("/ajustes", requireRole("administrador", "supervisor"), async (req, res) => {
  const rawCantidad = req.body.cantidad;
  const productId = Number(req.body.id_producto);
  const cantidad = Number(rawCantidad);
  const motivo = typeof req.body.motivo === "string" ? req.body.motivo.trim() : "";

  if (
    !Number.isSafeInteger(productId) ||
    productId <= 0 ||
    (typeof rawCantidad !== "number" && typeof rawCantidad !== "string") ||
    String(rawCantidad).trim() === "" ||
    !Number.isSafeInteger(cantidad) ||
    cantidad < 0 ||
    cantidad > 4294967295 ||
    motivo.length < 3 ||
    motivo.length > 255
  ) {
    return res.status(400).json({
      mensaje: "Ingresa un producto, una cantidad física válida y un motivo."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    const [products] = await connection.execute(
      `SELECT p.nombre, COALESCE(i.cantidad, 0) AS cantidad
       FROM productos p
       LEFT JOIN inventario i ON i.id_producto = p.id_producto
       WHERE p.id_producto = ? AND p.estado = 1
       FOR UPDATE`,
      [productId]
    );
    if (!products.length) {
      await connection.rollback();
      return res.status(404).json({
        mensaje: "El producto no existe o está inactivo."
      });
    }

    const ajuste = calculateInventoryAdjustment(
      Number(products[0].cantidad),
      cantidad
    );
    const { cantidadAnterior, diferencia } = ajuste;
    if (diferencia === 0) {
      await connection.commit();
      return res.json({
        mensaje: "El conteo físico coincide con el inventario registrado.",
        cantidad
      });
    }

    await connection.execute(
      `INSERT INTO inventario (id_producto, cantidad)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE cantidad = VALUES(cantidad)`,
      [productId, cantidad]
    );
    await connection.execute(
      `INSERT INTO movimientos_inventario
        (id_producto, id_usuario, tipo, cantidad, motivo)
       VALUES (?, ?, 'ajuste', ?, ?)`,
      [productId, req.user.id, Math.abs(diferencia), motivo]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "inventario_ajustado",
      entidad: "inventario",
      entidadId: productId,
      motivo,
      detalles: {
        producto: products[0].nombre,
        cantidadAnterior,
        cantidadNueva: ajuste.cantidadNueva,
        diferencia
      }
    });

    await connection.commit();
    return res.json({
      mensaje: "El inventario se ajustó al conteo físico.",
      cantidad,
      diferencia
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo ajuste de inventario:", rollbackError.message);
      }
    }
    console.error("Error ajustando inventario:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo ajustar el inventario."
    });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
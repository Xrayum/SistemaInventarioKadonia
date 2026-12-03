const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");
const registrarAuditoria = require("../utils/auditoria");

router.use(authenticate);

router.get("/", async (req, res) => {
  try {
    const [sales] = await db.promise().query(
      `SELECT v.id_venta, v.fecha_venta, v.total, v.estado,
              COALESCE(c.nombre, 'Venta general') AS cliente,
              GROUP_CONCAT(p.nombre ORDER BY p.nombre SEPARATOR ', ') AS productos
       FROM ventas v
       LEFT JOIN clientes c ON c.id_cliente = v.id_cliente
       LEFT JOIN detalle_ventas d ON d.id_venta = v.id_venta
       LEFT JOIN productos p ON p.id_producto = d.id_producto
       GROUP BY v.id_venta, v.fecha_venta, v.total, v.estado, c.nombre
       ORDER BY v.fecha_venta DESC
       LIMIT 100`
    );
    return res.json(sales);
  } catch (error) {
    console.error("Error consultando ventas:", error.message);
    return res.status(500).json({
      mensaje: "No se pudieron consultar las ventas."
    });
  }
});

router.post("/", async (req, res) => {
  const { id_cliente, modo_pago, items } = req.body;

  if (
    id_cliente !== undefined &&
    id_cliente !== null &&
    id_cliente !== "" &&
    (!Number.isInteger(Number(id_cliente)) || Number(id_cliente) <= 0)
  ) {
    return res.status(400).json({
      mensaje: "El cliente seleccionado no es válido."
    });
  }

  if (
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

module.exports = router;
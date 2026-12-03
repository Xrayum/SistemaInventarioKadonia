const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");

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

module.exports = router;
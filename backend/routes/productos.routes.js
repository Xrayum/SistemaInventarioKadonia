const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");
const requireRole = require("../middleware/role.middleware");
const registrarAuditoria = require("../utils/auditoria");
const preciosProductoValidos = require("../utils/precios-producto");
const {
  assertNoReferences,
  parsePermanentDeleteRequest
} = require("../utils/permanent-delete");

router.use(authenticate);

router.get("/", async (req, res) => {
  try {
    const includeInactive =
      req.query.incluirInactivos === "1" &&
      ["administrador", "supervisor"].includes(req.user.rol);
    const activeFilter = includeInactive ? "" : "WHERE p.estado = 1";
    const [products] = await db.promise().query(
      `SELECT p.id_producto, p.codigo, p.referencia, p.nombre,
              p.id_categoria, p.talla, p.color,
              ${req.user.rol === "vendedor" ? "" : "p.precio_compra,"}
              p.precio_venta, p.stock_minimo, p.estado,
              c.nombre AS categoria, COALESCE(i.cantidad, 0) AS cantidad
       FROM productos p
       INNER JOIN categorias c ON c.id_categoria = p.id_categoria
       LEFT JOIN inventario i ON i.id_producto = p.id_producto
       ${activeFilter}
       ORDER BY p.id_producto DESC`
    );
    return res.json(products);
  } catch (error) {
    console.error("Error consultando productos:", error.message);
    return res.status(500).json({
      mensaje: "No se pudieron consultar los productos."
    });
  }
});

router.post("/", requireRole("administrador", "supervisor"), async (req, res) => {
  const {
    codigo,
    referencia,
    nombre,
    id_categoria,
    talla,
    color,
    precio_compra,
    precio_venta,
    cantidad,
    stock_minimo
  } = req.body;

  if (
    typeof codigo !== "string" ||
    !codigo.trim() ||
    typeof referencia !== "string" ||
    !referencia.trim() ||
    typeof nombre !== "string" ||
    !nombre.trim() ||
    id_categoria === undefined ||
    id_categoria === null ||
    typeof talla !== "string" ||
    !talla.trim() ||
    typeof color !== "string" ||
    !color.trim() ||
    precio_compra === undefined ||
    precio_venta === undefined ||
    cantidad === undefined
  ) {
    return res.status(400).json({
      mensaje: "Completa todos los campos obligatorios."
    });
  }

  const categoria = Number(id_categoria);
  const compra = Number(precio_compra);
  const venta = Number(precio_venta);
  const unidades = Number(cantidad);
  const minimo = stock_minimo === undefined || stock_minimo === ""
    ? 5
    : Number(stock_minimo);

  if (
    !Number.isSafeInteger(categoria) ||
    categoria <= 0 ||
    !preciosProductoValidos(compra, venta) ||
    !Number.isSafeInteger(unidades) ||
    unidades < 0 ||
    unidades > 4294967295 ||
    !Number.isSafeInteger(minimo) ||
    minimo < 0 ||
    minimo > 4294967295
  ) {
    return res.status(400).json({
      mensaje: "Revisa la categoría, los precios y las cantidades."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    const [result] = await connection.execute(
      `INSERT INTO productos (
         codigo, referencia, nombre, id_categoria, talla, color,
         precio_compra, precio_venta, stock_minimo
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        codigo.trim(),
        referencia.trim(),
        nombre.trim(),
        categoria,
        String(talla).trim(),
        color.trim(),
        compra,
        venta,
        minimo
      ]
    );

    await connection.execute(
      "INSERT INTO inventario (id_producto, cantidad) VALUES (?, ?)",
      [result.insertId, unidades]
    );

    if (unidades > 0) {
      await connection.execute(
        `INSERT INTO movimientos_inventario
          (id_producto, id_usuario, tipo, cantidad, motivo)
         VALUES (?, ?, 'entrada', ?, 'Inventario inicial')`,
        [result.insertId, req.user.id, unidades]
      );
      await registrarAuditoria(connection, {
        idUsuario: req.user.id,
        accion: "inventario_entrada",
        entidad: "inventario",
        entidadId: result.insertId,
        motivo: "Inventario inicial",
        detalles: { cantidad: unidades }
      });
    }

    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "producto_creado",
      entidad: "producto",
      entidadId: result.insertId,
      motivo: "Producto creado",
      detalles: { codigo: codigo.trim(), nombre: nombre.trim(), inventarioInicial: unidades }
    });
    await connection.commit();
    return res.status(201).json({
      mensaje: "Producto guardado correctamente.",
      id_producto: result.insertId
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo alta de producto:", rollbackError.message);
      }
    }

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        mensaje: "El código o la referencia del producto ya existen."
      });
    }
    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({
        mensaje: "La categoría seleccionada no existe."
      });
    }

    console.error("Error guardando producto:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo guardar el producto."
    });
  } finally {
    if (connection) connection.release();
  }
});

router.put("/:id", requireRole("administrador", "supervisor"), async (req, res) => {
  const productId = Number(req.params.id);
  const {
    codigo,
    referencia,
    nombre,
    id_categoria,
    talla,
    color,
    precio_compra,
    precio_venta,
    stock_minimo
  } = req.body;
  const motivo = typeof req.body.motivo === "string" ? req.body.motivo.trim() : "";
  const categoria = Number(id_categoria);
  const compra = Number(precio_compra);
  const venta = Number(precio_venta);
  const minimo = Number(stock_minimo);

  if (
    !Number.isSafeInteger(productId) ||
    productId <= 0 ||
    typeof codigo !== "string" ||
    !codigo.trim() ||
    typeof referencia !== "string" ||
    !referencia.trim() ||
    typeof nombre !== "string" ||
    !nombre.trim() ||
    !Number.isSafeInteger(categoria) ||
    categoria <= 0 ||
    typeof talla !== "string" ||
    !talla.trim() ||
    typeof color !== "string" ||
    !color.trim() ||
    !preciosProductoValidos(compra, venta) ||
    !Number.isSafeInteger(minimo) ||
    minimo < 0 ||
    minimo > 4294967295 ||
    motivo.length < 3 ||
    motivo.length > 255
  ) {
    return res.status(400).json({
      mensaje: "Revisa los datos del producto y el motivo de actualización."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [products] = await connection.execute(
      `SELECT codigo, referencia, nombre, id_categoria, talla, color,
              precio_compra, precio_venta, stock_minimo
       FROM productos
       WHERE id_producto = ?
       FOR UPDATE`,
      [productId]
    );
    if (!products.length) {
      const error = new Error("Producto no encontrado.");
      error.status = 404;
      throw error;
    }

    await connection.execute(
      `UPDATE productos
       SET codigo = ?, referencia = ?, nombre = ?, id_categoria = ?,
           talla = ?, color = ?, precio_compra = ?, precio_venta = ?,
           stock_minimo = ?
       WHERE id_producto = ?`,
      [
        codigo.trim(),
        referencia.trim(),
        nombre.trim(),
        categoria,
        talla.trim(),
        color.trim(),
        compra,
        venta,
        minimo,
        productId
      ]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "producto_actualizado",
      entidad: "producto",
      entidadId: productId,
      motivo,
      detalles: {
        antes: products[0],
        despues: {
          codigo: codigo.trim(),
          referencia: referencia.trim(),
          nombre: nombre.trim(),
          id_categoria: categoria,
          talla: talla.trim(),
          color: color.trim(),
          precio_compra: compra,
          precio_venta: venta,
          stock_minimo: minimo
        }
      }
    });

    await connection.commit();
    return res.json({ mensaje: "Producto actualizado correctamente." });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo actualización del producto:", rollbackError.message);
      }
    }
    if (error.status) {
      return res.status(error.status).json({ mensaje: error.message });
    }
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        mensaje: "El código o la referencia del producto ya existen."
      });
    }
    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({
        mensaje: "La categoría seleccionada no existe."
      });
    }
    console.error("Error actualizando producto:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo actualizar el producto."
    });
  } finally {
    if (connection) connection.release();
  }
});

router.patch("/:id/estado", requireRole("administrador", "supervisor"), async (req, res) => {
  const productId = Number(req.params.id);
  const estado = Number(req.body.estado);
  const motivo = typeof req.body.motivo === "string" ? req.body.motivo.trim() : "";

  if (
    !Number.isInteger(productId) ||
    productId <= 0 ||
    ![0, 1].includes(estado) ||
    motivo.length < 3 ||
    motivo.length > 255
  ) {
    return res.status(400).json({
      mensaje: "El producto, estado o motivo no son válidos."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [products] = await connection.execute(
      "SELECT id_producto, nombre FROM productos WHERE id_producto = ? FOR UPDATE",
      [productId]
    );
    if (!products.length) {
      const error = new Error("Producto no encontrado.");
      error.status = 404;
      throw error;
    }
    await connection.execute(
      "UPDATE productos SET estado = ? WHERE id_producto = ?",
      [estado, productId]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: estado ? "producto_reactivado" : "producto_desactivado",
      entidad: "producto",
      entidadId: productId,
      motivo,
      detalles: { nombre: products[0].nombre }
    });
    await connection.commit();
    return res.json({
      mensaje: estado ? "Producto reactivado." : "Producto desactivado."
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo estado del producto:", rollbackError.message);
      }
    }
    if (error.status) return res.status(error.status).json({ mensaje: error.message });
    console.error("Error cambiando estado del producto:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo actualizar el estado del producto."
    });
  } finally {
    if (connection) connection.release();
  }
});

router.delete("/:id", requireRole("administrador"), async (req, res) => {
  let connection;
  try {
    const { id: productId, reason } = parsePermanentDeleteRequest(
      req.params.id,
      req.body.motivo
    );
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [products] = await connection.execute(
      `SELECT p.nombre, COALESCE(i.cantidad, 0) AS cantidad
       FROM productos p
       LEFT JOIN inventario i ON i.id_producto = p.id_producto
       WHERE p.id_producto = ?
       FOR UPDATE`,
      [productId]
    );
    if (!products.length) {
      const error = new Error("Producto no encontrado.");
      error.status = 404;
      throw error;
    }
    if (Number(products[0].cantidad) > 0) {
      const error = new Error(
        "No se puede eliminar el producto mientras tenga unidades en inventario."
      );
      error.status = 409;
      throw error;
    }

    const [[references]] = await connection.execute(
      `SELECT
         (SELECT COUNT(*) FROM movimientos_inventario WHERE id_producto = ?) AS movimientos,
         (SELECT COUNT(*) FROM detalle_ventas WHERE id_producto = ?) AS ventas,
         (SELECT COUNT(*) FROM detalle_compras WHERE id_producto = ?) AS compras`,
      [productId, productId, productId]
    );
    assertNoReferences({
      "movimientos de inventario": references.movimientos,
      "detalles de ventas": references.ventas,
      "detalles de compras": references.compras
    });

    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "producto_eliminado_definitivamente",
      entidad: "producto",
      entidadId: productId,
      motivo: reason,
      detalles: { nombre: products[0].nombre }
    });
    await connection.execute(
      "DELETE FROM inventario WHERE id_producto = ?",
      [productId]
    );
    await connection.execute(
      "DELETE FROM productos WHERE id_producto = ?",
      [productId]
    );
    await connection.commit();
    return res.json({ mensaje: "Producto eliminado definitivamente." });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo eliminación del producto:", rollbackError.message);
      }
    }
    if (error.status) return res.status(error.status).json({ mensaje: error.message });
    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.errno === 1451) {
      return res.status(409).json({
        mensaje: "No se puede eliminar el producto porque tiene registros relacionados."
      });
    }
    console.error("Error eliminando producto definitivamente:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo eliminar definitivamente el producto."
    });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;

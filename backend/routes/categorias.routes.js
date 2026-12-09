const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");
const requireRole = require("../middleware/role.middleware");
const registrarAuditoria = require("../utils/auditoria");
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
    const [categories] = await db.promise().query(
      `SELECT id_categoria, nombre, descripcion, estado
       FROM categorias
       ${includeInactive ? "" : "WHERE estado = 1"}
       ORDER BY nombre`
    );
    return res.json(categories);
  } catch (error) {
    console.error("Error consultando categorías:", error.message);
    return res.status(500).json({
      mensaje: "No se pudieron consultar las categorías."
    });
  }
});

router.post("/", requireRole("administrador", "supervisor"), async (req, res) => {
  const { nombre, descripcion } = req.body;
  if (
    typeof nombre !== "string" ||
    !nombre.trim() ||
    nombre.trim().length > 100 ||
    (descripcion !== undefined &&
      descripcion !== null &&
      typeof descripcion !== "string")
  ) {
    return res.status(400).json({
      mensaje: "Ingresa un nombre de categoría válido."
    });
  }
  const descripcionLimpia = typeof descripcion === "string"
    ? descripcion.trim()
    : "";
  if (descripcionLimpia.length > 255) {
    return res.status(400).json({
      mensaje: "La descripción no puede superar 255 caracteres."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [result] = await connection.execute(
      "INSERT INTO categorias (nombre, descripcion) VALUES (?, ?)",
      [nombre.trim(), descripcionLimpia || null]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "categoria_creada",
      entidad: "categoria",
      entidadId: result.insertId,
      motivo: "Categoría creada",
      detalles: { nombre: nombre.trim() }
    });
    await connection.commit();
    return res.status(201).json({
      mensaje: "Categoría creada correctamente.",
      id_categoria: result.insertId
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo alta de categoría:", rollbackError.message);
      }
    }
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        mensaje: "Ya existe una categoría con ese nombre."
      });
    }
    console.error("Error creando categoría:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo crear la categoría."
    });
  } finally {
    if (connection) connection.release();
  }
});

router.put("/:id", requireRole("administrador", "supervisor"), async (req, res) => {
  const categoryId = Number(req.params.id);
  const { nombre, descripcion } = req.body;
  const motivo = typeof req.body.motivo === "string" ? req.body.motivo.trim() : "";
  const descripcionLimpia = typeof descripcion === "string" ? descripcion.trim() : "";
  if (
    !Number.isSafeInteger(categoryId) ||
    categoryId <= 0 ||
    typeof nombre !== "string" ||
    !nombre.trim() ||
    nombre.trim().length > 100 ||
    (descripcion !== undefined &&
      descripcion !== null &&
      typeof descripcion !== "string") ||
    descripcionLimpia.length > 255 ||
    motivo.length < 3 ||
    motivo.length > 255
  ) {
    return res.status(400).json({
      mensaje: "Revisa los datos de categoría y el motivo de actualización."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [categories] = await connection.execute(
      "SELECT nombre, descripcion FROM categorias WHERE id_categoria = ? FOR UPDATE",
      [categoryId]
    );
    if (!categories.length) {
      const error = new Error("Categoría no encontrada.");
      error.status = 404;
      throw error;
    }
    await connection.execute(
      "UPDATE categorias SET nombre = ?, descripcion = ? WHERE id_categoria = ?",
      [nombre.trim(), descripcionLimpia || null, categoryId]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "categoria_actualizada",
      entidad: "categoria",
      entidadId: categoryId,
      motivo,
      detalles: {
        antes: categories[0],
        despues: { nombre: nombre.trim(), descripcion: descripcionLimpia || null }
      }
    });
    await connection.commit();
    return res.json({ mensaje: "Categoría actualizada correctamente." });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo actualización de categoría:", rollbackError.message);
      }
    }
    if (error.status) {
      return res.status(error.status).json({ mensaje: error.message });
    }
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        mensaje: "Ya existe una categoría con ese nombre."
      });
    }
    console.error("Error actualizando categoría:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo actualizar la categoría."
    });
  } finally {
    if (connection) connection.release();
  }
});

router.patch("/:id/estado", requireRole("administrador", "supervisor"), async (req, res) => {
  const categoryId = Number(req.params.id);
  const estado = Number(req.body.estado);
  const motivo = typeof req.body.motivo === "string" ? req.body.motivo.trim() : "";
  if (
    !Number.isSafeInteger(categoryId) ||
    categoryId <= 0 ||
    ![0, 1].includes(estado) ||
    motivo.length < 3 ||
    motivo.length > 255
  ) {
    return res.status(400).json({
      mensaje: "La categoría, el estado o el motivo no son válidos."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [categories] = await connection.execute(
      "SELECT nombre FROM categorias WHERE id_categoria = ? FOR UPDATE",
      [categoryId]
    );
    if (!categories.length) {
      const error = new Error("Categoría no encontrada.");
      error.status = 404;
      throw error;
    }
    await connection.execute(
      "UPDATE categorias SET estado = ? WHERE id_categoria = ?",
      [estado, categoryId]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: estado ? "categoria_reactivada" : "categoria_desactivada",
      entidad: "categoria",
      entidadId: categoryId,
      motivo,
      detalles: { nombre: categories[0].nombre }
    });
    await connection.commit();
    return res.json({
      mensaje: estado ? "Categoría reactivada." : "Categoría desactivada."
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo estado de categoría:", rollbackError.message);
      }
    }
    if (error.status) {
      return res.status(error.status).json({ mensaje: error.message });
    }
    console.error("Error cambiando estado de categoría:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo actualizar el estado de la categoría."
    });
  } finally {
    if (connection) connection.release();
  }
});

router.delete("/:id", requireRole("administrador"), async (req, res) => {
  let connection;
  try {
    const { id: categoryId, reason } = parsePermanentDeleteRequest(
      req.params.id,
      req.body.motivo
    );
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [categories] = await connection.execute(
      "SELECT nombre FROM categorias WHERE id_categoria = ? FOR UPDATE",
      [categoryId]
    );
    if (!categories.length) {
      const error = new Error("Categoría no encontrada.");
      error.status = 404;
      throw error;
    }
    const [[references]] = await connection.execute(
      "SELECT COUNT(*) AS productos FROM productos WHERE id_categoria = ?",
      [categoryId]
    );
    assertNoReferences({ "productos asociados": references.productos });

    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "categoria_eliminada_definitivamente",
      entidad: "categoria",
      entidadId: categoryId,
      motivo: reason,
      detalles: { nombre: categories[0].nombre }
    });
    await connection.execute(
      "DELETE FROM categorias WHERE id_categoria = ?",
      [categoryId]
    );
    await connection.commit();
    return res.json({ mensaje: "Categoría eliminada definitivamente." });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo eliminación de categoría:", rollbackError.message);
      }
    }
    if (error.status) return res.status(error.status).json({ mensaje: error.message });
    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.errno === 1451) {
      return res.status(409).json({
        mensaje: "No se puede eliminar la categoría porque tiene productos asociados."
      });
    }
    console.error("Error eliminando categoría definitivamente:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo eliminar definitivamente la categoría."
    });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;

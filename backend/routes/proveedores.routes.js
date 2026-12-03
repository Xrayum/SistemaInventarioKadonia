const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");
const requireRole = require("../middleware/role.middleware");
const registrarAuditoria = require("../utils/auditoria");

router.use(authenticate, requireRole("administrador", "supervisor"));

router.get("/", async (req, res) => {
  try {
    const includeInactive = req.query.incluirInactivos === "1";
    const activeFilter = includeInactive ? "" : "WHERE estado = 1";
    const [suppliers] = await db.promise().query(
      `SELECT id_proveedor, nombre, documento, telefono, correo, direccion, estado
       FROM proveedores
       ${activeFilter}
       ORDER BY nombre`
    );
    return res.json(suppliers);
  } catch (error) {
    console.error("Error consultando proveedores:", error.message);
    return res.status(500).json({
      mensaje: "No se pudieron consultar los proveedores."
    });
  }
});

router.post("/", async (req, res) => {
  const { nombre, documento, telefono, correo, direccion } = req.body;

  if (typeof nombre !== "string" || !nombre.trim()) {
    return res.status(400).json({
      mensaje: "El nombre del proveedor es obligatorio."
    });
  }

  try {
    const [result] = await db.promise().execute(
      `INSERT INTO proveedores (nombre, documento, telefono, correo, direccion)
       VALUES (?, ?, ?, ?, ?)`,
      [
        nombre.trim(),
        documento?.trim() || null,
        telefono?.trim() || null,
        correo?.trim() || null,
        direccion?.trim() || null
      ]
    );
    return res.status(201).json({
      mensaje: "Proveedor guardado correctamente.",
      id_proveedor: result.insertId
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        mensaje: "El documento o correo ya está registrado para otro proveedor."
      });
    }
    console.error("Error guardando proveedor:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo guardar el proveedor."
    });
  }
});

router.patch("/:id/estado", async (req, res) => {
  const supplierId = Number(req.params.id);
  const estado = Number(req.body.estado);
  const motivo = typeof req.body.motivo === "string" ? req.body.motivo.trim() : "";
  if (
    !Number.isInteger(supplierId) ||
    supplierId <= 0 ||
    ![0, 1].includes(estado) ||
    motivo.length < 3 ||
    motivo.length > 255
  ) {
    return res.status(400).json({
      mensaje: "El proveedor, estado o motivo no son válidos."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [suppliers] = await connection.execute(
      "SELECT id_proveedor, nombre FROM proveedores WHERE id_proveedor = ? FOR UPDATE",
      [supplierId]
    );
    if (!suppliers.length) {
      const error = new Error("Proveedor no encontrado.");
      error.status = 404;
      throw error;
    }
    await connection.execute(
      "UPDATE proveedores SET estado = ? WHERE id_proveedor = ?",
      [estado, supplierId]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: estado ? "proveedor_reactivado" : "proveedor_desactivado",
      entidad: "proveedor",
      entidadId: supplierId,
      motivo,
      detalles: { nombre: suppliers[0].nombre }
    });
    await connection.commit();
    return res.json({
      mensaje: estado ? "Proveedor reactivado." : "Proveedor desactivado."
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo estado del proveedor:", rollbackError.message);
      }
    }
    if (error.status) return res.status(error.status).json({ mensaje: error.message });
    console.error("Error cambiando estado del proveedor:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo actualizar el estado del proveedor."
    });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;

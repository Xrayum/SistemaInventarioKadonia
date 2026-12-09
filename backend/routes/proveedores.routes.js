const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");
const requireRole = require("../middleware/role.middleware");
const registrarAuditoria = require("../utils/auditoria");
const { isValidEmail } = require("../utils/validation");
const {
  assertNoReferences,
  parsePermanentDeleteRequest
} = require("../utils/permanent-delete");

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
  const optionalFields = [documento, telefono, correo, direccion];

  if (
    typeof nombre !== "string" ||
    !nombre.trim() ||
    optionalFields.some(value =>
      value !== undefined && value !== null && typeof value !== "string"
    )
  ) {
    return res.status(400).json({
      mensaje: "Ingresa un nombre y datos de contacto válidos."
    });
  }

  const correoLimpio = typeof correo === "string" ? correo.trim() : "";
  if (correoLimpio && !isValidEmail(correoLimpio)) {
    return res.status(400).json({
      mensaje: "El correo electrónico del proveedor no es válido."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [result] = await connection.execute(
      `INSERT INTO proveedores (nombre, documento, telefono, correo, direccion)
       VALUES (?, ?, ?, ?, ?)`,
      [
        nombre.trim(),
        documento?.trim() || null,
        telefono?.trim() || null,
        correoLimpio || null,
        direccion?.trim() || null
      ]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "proveedor_creado",
      entidad: "proveedor",
      entidadId: result.insertId,
      motivo: "Proveedor creado",
      detalles: { nombre: nombre.trim() }
    });
    await connection.commit();
    return res.status(201).json({
      mensaje: "Proveedor guardado correctamente.",
      id_proveedor: result.insertId
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo alta de proveedor:", rollbackError.message);
      }
    }
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        mensaje: "El documento o correo ya está registrado para otro proveedor."
      });
    }
    console.error("Error guardando proveedor:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo guardar el proveedor."
    });
  } finally {
    if (connection) connection.release();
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

router.delete("/:id", requireRole("administrador"), async (req, res) => {
  let connection;
  try {
    const { id: supplierId, reason } = parsePermanentDeleteRequest(
      req.params.id,
      req.body.motivo
    );
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [suppliers] = await connection.execute(
      "SELECT nombre FROM proveedores WHERE id_proveedor = ? FOR UPDATE",
      [supplierId]
    );
    if (!suppliers.length) {
      const error = new Error("Proveedor no encontrado.");
      error.status = 404;
      throw error;
    }
    const [[references]] = await connection.execute(
      "SELECT COUNT(*) AS compras FROM compras WHERE id_proveedor = ?",
      [supplierId]
    );
    assertNoReferences({ "compras asociadas": references.compras });

    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "proveedor_eliminado_definitivamente",
      entidad: "proveedor",
      entidadId: supplierId,
      motivo: reason,
      detalles: { nombre: suppliers[0].nombre }
    });
    await connection.execute(
      "DELETE FROM proveedores WHERE id_proveedor = ?",
      [supplierId]
    );
    await connection.commit();
    return res.json({ mensaje: "Proveedor eliminado definitivamente." });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo eliminación del proveedor:", rollbackError.message);
      }
    }
    if (error.status) return res.status(error.status).json({ mensaje: error.message });
    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.errno === 1451) {
      return res.status(409).json({
        mensaje: "No se puede eliminar el proveedor porque tiene compras asociadas."
      });
    }
    console.error("Error eliminando proveedor definitivamente:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo eliminar definitivamente el proveedor."
    });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;

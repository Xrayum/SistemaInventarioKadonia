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

router.use(authenticate);

router.get("/", async (req, res) => {
  try {
    const includeInactive =
      req.query.incluirInactivos === "1" &&
      ["administrador", "supervisor"].includes(req.user.rol);
    const activeFilter = includeInactive ? "" : "WHERE estado = 1";
    const [clients] = await db.promise().query(
      `SELECT id_cliente, nombre, documento, telefono, correo, direccion, estado
       FROM clientes
       ${activeFilter}
       ORDER BY nombre`
    );
    return res.json(clients);
  } catch (error) {
    console.error("Error consultando clientes:", error.message);
    return res.status(500).json({
      mensaje: "No se pudieron consultar los clientes."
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
      mensaje: "El correo electrónico del cliente no es válido."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [result] = await connection.execute(
      `INSERT INTO clientes (nombre, documento, telefono, correo, direccion)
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
      accion: "cliente_creado",
      entidad: "cliente",
      entidadId: result.insertId,
      motivo: "Cliente creado",
      detalles: { nombre: nombre.trim() }
    });
    await connection.commit();
    return res.status(201).json({
      mensaje: "Cliente guardado correctamente.",
      id_cliente: result.insertId
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo alta de cliente:", rollbackError.message);
      }
    }
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        mensaje: "El documento o correo ya está registrado."
      });
    }
    console.error("Error guardando cliente:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo guardar el cliente."
    });
  } finally {
    if (connection) connection.release();
  }
});

router.patch("/:id/estado", requireRole("administrador", "supervisor"), async (req, res) => {
  const clientId = Number(req.params.id);
  const estado = Number(req.body.estado);
  const motivo = typeof req.body.motivo === "string" ? req.body.motivo.trim() : "";
  if (
    !Number.isInteger(clientId) ||
    clientId <= 0 ||
    ![0, 1].includes(estado) ||
    motivo.length < 3 ||
    motivo.length > 255
  ) {
    return res.status(400).json({
      mensaje: "El cliente, estado o motivo no son válidos."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [clients] = await connection.execute(
      "SELECT id_cliente, nombre FROM clientes WHERE id_cliente = ? FOR UPDATE",
      [clientId]
    );
    if (!clients.length) {
      const error = new Error("Cliente no encontrado.");
      error.status = 404;
      throw error;
    }
    await connection.execute(
      "UPDATE clientes SET estado = ? WHERE id_cliente = ?",
      [estado, clientId]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: estado ? "cliente_reactivado" : "cliente_desactivado",
      entidad: "cliente",
      entidadId: clientId,
      motivo,
      detalles: { nombre: clients[0].nombre }
    });
    await connection.commit();
    return res.json({
      mensaje: estado ? "Cliente reactivado." : "Cliente desactivado."
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo estado del cliente:", rollbackError.message);
      }
    }
    if (error.status) return res.status(error.status).json({ mensaje: error.message });
    console.error("Error cambiando estado del cliente:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo actualizar el estado del cliente."
    });
  } finally {
    if (connection) connection.release();
  }
});

router.delete("/:id", requireRole("administrador"), async (req, res) => {
  let connection;
  try {
    const { id: clientId, reason } = parsePermanentDeleteRequest(
      req.params.id,
      req.body.motivo
    );
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [clients] = await connection.execute(
      "SELECT nombre FROM clientes WHERE id_cliente = ? FOR UPDATE",
      [clientId]
    );
    if (!clients.length) {
      const error = new Error("Cliente no encontrado.");
      error.status = 404;
      throw error;
    }
    const [[references]] = await connection.execute(
      "SELECT COUNT(*) AS ventas FROM ventas WHERE id_cliente = ?",
      [clientId]
    );
    assertNoReferences({ "ventas asociadas": references.ventas });

    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "cliente_eliminado_definitivamente",
      entidad: "cliente",
      entidadId: clientId,
      motivo: reason,
      detalles: { nombre: clients[0].nombre }
    });
    await connection.execute(
      "DELETE FROM clientes WHERE id_cliente = ?",
      [clientId]
    );
    await connection.commit();
    return res.json({ mensaje: "Cliente eliminado definitivamente." });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo eliminación del cliente:", rollbackError.message);
      }
    }
    if (error.status) return res.status(error.status).json({ mensaje: error.message });
    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.errno === 1451) {
      return res.status(409).json({
        mensaje: "No se puede eliminar el cliente porque tiene ventas asociadas."
      });
    }
    console.error("Error eliminando cliente definitivamente:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo eliminar definitivamente el cliente."
    });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
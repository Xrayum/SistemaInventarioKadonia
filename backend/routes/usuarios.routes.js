const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");
const requireRole = require("../middleware/role.middleware");
const registrarAuditoria = require("../utils/auditoria");
const {
  assertNoReferences,
  parsePermanentDeleteRequest
} = require("../utils/permanent-delete");

router.use(authenticate, requireRole("administrador"));

router.get("/", async (req, res) => {
  try {
    const [users] = await db.promise().query(
      `SELECT u.id_usuario, u.nombre_completo, u.usuario,
              r.nombre AS rol, u.estado, u.fecha_creacion
       FROM usuarios u
       INNER JOIN roles r ON r.id_rol = u.id_rol
       ORDER BY u.nombre_completo`
    );
    return res.json(users);
  } catch (error) {
    console.error("Error consultando usuarios:", error.message);
    return res.status(500).json({
      mensaje: "No se pudieron consultar los usuarios."
    });
  }
});

router.post("/", async (req, res) => {
  const { nombre_completo, usuario, password, rol } = req.body;

  if (
    typeof nombre_completo !== "string" ||
    !nombre_completo.trim() ||
    typeof usuario !== "string" ||
    !usuario.trim() ||
    typeof password !== "string" ||
    password.length < 8 ||
    !["administrador", "supervisor", "vendedor"].includes(rol)
  ) {
    return res.status(400).json({
      mensaje: "Completa los datos y usa una contraseña de al menos 8 caracteres."
    });
  }

  let connection;
  try {
    const [roles] = await db.promise().execute(
      "SELECT id_rol FROM roles WHERE nombre = ? LIMIT 1",
      [rol]
    );
    if (!roles.length) {
      return res.status(400).json({
        mensaje: "El rol seleccionado no existe."
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [result] = await connection.execute(
      `INSERT INTO usuarios (nombre_completo, usuario, password, id_rol)
       VALUES (?, ?, ?, ?)`,
      [nombre_completo.trim(), usuario.trim(), passwordHash, roles[0].id_rol]
    );

    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "usuario_creado",
      entidad: "usuario",
      entidadId: result.insertId,
      motivo: "Usuario creado",
      detalles: {
        nombre: nombre_completo.trim(),
        usuario: usuario.trim(),
        rol
      }
    });
    await connection.commit();
    return res.status(201).json({
      mensaje: "Usuario creado correctamente.",
      id_usuario: result.insertId
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo alta de usuario:", rollbackError.message);
      }
    }
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        mensaje: "Ese nombre de usuario ya está registrado."
      });
    }
    console.error("Error creando usuario:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo crear el usuario."
    });
  } finally {
    if (connection) connection.release();
  }
});

router.patch("/:id/estado", async (req, res) => {
  const userId = Number(req.params.id);
  const estado = Number(req.body.estado);
  const motivo = typeof req.body.motivo === "string" ? req.body.motivo.trim() : "";
  if (
    !Number.isInteger(userId) ||
    userId <= 0 ||
    ![0, 1].includes(estado) ||
    motivo.length < 3 ||
    motivo.length > 255
  ) {
    return res.status(400).json({
      mensaje: "El usuario, estado o motivo no son válidos."
    });
  }
  if (estado === 0 && userId === Number(req.user.id)) {
    return res.status(409).json({
      mensaje: "No puedes desactivar tu propia sesión."
    });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [users] = await connection.execute(
      `SELECT u.id_usuario, r.nombre AS rol
       FROM usuarios u
       INNER JOIN roles r ON r.id_rol = u.id_rol
       WHERE u.id_usuario = ?
       FOR UPDATE`,
      [userId]
    );
    if (!users.length) {
      await connection.rollback();
      return res.status(404).json({ mensaje: "Usuario no encontrado." });
    }

    if (estado === 0 && users[0].rol === "administrador") {
      const [admins] = await connection.query(
        `SELECT u.id_usuario
         FROM usuarios u
         INNER JOIN roles r ON r.id_rol = u.id_rol
         WHERE r.nombre = 'administrador' AND u.estado = 1
         FOR UPDATE`
      );
      if (admins.filter(admin => admin.id_usuario !== userId).length === 0) {
        await connection.rollback();
        return res.status(409).json({
          mensaje: "No se puede desactivar al último administrador activo."
        });
      }
    }

    await connection.execute(
      "UPDATE usuarios SET estado = ? WHERE id_usuario = ?",
      [estado, userId]
    );
    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: estado ? "usuario_reactivado" : "usuario_desactivado",
      entidad: "usuario",
      entidadId: userId,
      motivo,
      detalles: { rol: users[0].rol }
    });
    await connection.commit();
    return res.json({
      mensaje: estado ? "Usuario reactivado." : "Usuario desactivado."
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo cambio de usuario:", rollbackError.message);
      }
    }
    console.error("Error cambiando estado del usuario:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo actualizar el estado del usuario."
    });
  } finally {
    if (connection) connection.release();
  }
});

router.delete("/:id", async (req, res) => {
  let connection;
  try {
    const { id: userId, reason } = parsePermanentDeleteRequest(
      req.params.id,
      req.body.motivo
    );
    if (userId === Number(req.user.id)) {
      const error = new Error("No puedes eliminar definitivamente tu propia cuenta.");
      error.status = 409;
      throw error;
    }

    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [users] = await connection.execute(
      `SELECT u.nombre_completo, u.usuario, u.estado, r.nombre AS rol
       FROM usuarios u
       INNER JOIN roles r ON r.id_rol = u.id_rol
       WHERE u.id_usuario = ?
       FOR UPDATE`,
      [userId]
    );
    if (!users.length) {
      const error = new Error("Usuario no encontrado.");
      error.status = 404;
      throw error;
    }

    if (users[0].rol === "administrador") {
      const [activeAdmins] = await connection.query(
        `SELECT u.id_usuario
         FROM usuarios u
         INNER JOIN roles r ON r.id_rol = u.id_rol
         WHERE r.nombre = 'administrador' AND u.estado = 1
         FOR UPDATE`
      );
      if (activeAdmins.every(admin => Number(admin.id_usuario) === userId)) {
        const error = new Error(
          "Debe quedar al menos un administrador activo en el sistema."
        );
        error.status = 409;
        throw error;
      }
    }

    const [[references]] = await connection.execute(
      `SELECT
         (SELECT COUNT(*) FROM ventas WHERE id_usuario = ?) AS ventas,
         (SELECT COUNT(*) FROM compras WHERE id_usuario = ?) AS compras,
         (SELECT COUNT(*) FROM reembolsos WHERE id_usuario = ?) AS reembolsos,
         (SELECT COUNT(*) FROM movimientos_inventario WHERE id_usuario = ?) AS movimientos`,
      [userId, userId, userId, userId]
    );
    assertNoReferences({
      "ventas registradas": references.ventas,
      "compras registradas": references.compras,
      "reembolsos registrados": references.reembolsos,
      "movimientos de inventario": references.movimientos
    });

    await registrarAuditoria(connection, {
      idUsuario: req.user.id,
      accion: "usuario_eliminado_definitivamente",
      entidad: "usuario",
      entidadId: userId,
      motivo: reason,
      detalles: {
        nombre: users[0].nombre_completo,
        usuario: users[0].usuario,
        rol: users[0].rol
      }
    });
    await connection.execute(
      "DELETE FROM usuarios WHERE id_usuario = ?",
      [userId]
    );
    await connection.commit();
    return res.json({ mensaje: "Usuario eliminado definitivamente." });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Error revirtiendo eliminación del usuario:", rollbackError.message);
      }
    }
    if (error.status) return res.status(error.status).json({ mensaje: error.message });
    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.errno === 1451) {
      return res.status(409).json({
        mensaje: "No se puede eliminar el usuario porque tiene registros relacionados."
      });
    }
    console.error("Error eliminando usuario definitivamente:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo eliminar definitivamente el usuario."
    });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
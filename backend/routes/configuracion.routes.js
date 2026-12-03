const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");
const requireRole = require("../middleware/role.middleware");

router.use(authenticate);

router.get("/preferencias", async (req, res) => {
  try {
    const [rows] = await db.promise().execute(
      "SELECT tema FROM preferencias_usuario WHERE id_usuario = ?",
      [req.user.id]
    );
    return res.json({ tema: rows[0]?.tema || null });
  } catch (error) {
    console.error("Error consultando preferencias:", error.message);
    return res.status(500).json({
      mensaje: "No se pudieron cargar las preferencias."
    });
  }
});

router.put("/preferencias", async (req, res) => {
  const { tema } = req.body;
  if (!["claro", "oscuro"].includes(tema)) {
    return res.status(400).json({ mensaje: "El tema seleccionado no es válido." });
  }

  try {
    await db.promise().execute(
      `INSERT INTO preferencias_usuario (id_usuario, tema)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE tema = VALUES(tema)`,
      [req.user.id, tema]
    );
    return res.json({ mensaje: "Preferencia guardada.", tema });
  } catch (error) {
    console.error("Error guardando preferencias:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo guardar la preferencia."
    });
  }
});

router.get("/auditoria", requireRole("administrador", "supervisor"), async (req, res) => {
  const requestedLimit = Number(req.query.limite || 100);
  const limit = Number.isInteger(requestedLimit)
    ? Math.max(1, Math.min(requestedLimit, 500))
    : 100;

  try {
    const [events] = await db.promise().execute(
      `SELECT a.id_evento, a.fecha_evento, a.accion, a.entidad,
              a.entidad_id, a.motivo, a.detalles,
              COALESCE(u.nombre_completo, 'Usuario eliminado') AS usuario
       FROM auditoria a
       LEFT JOIN usuarios u ON u.id_usuario = a.id_usuario
       ORDER BY a.fecha_evento DESC, a.id_evento DESC
       LIMIT ?`,
      [limit]
    );
    return res.json(events);
  } catch (error) {
    console.error("Error consultando auditoría:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo consultar el historial de auditoría."
    });
  }
});

module.exports = router;
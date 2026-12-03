const jwt = require("jsonwebtoken");
const db = require("../db");

module.exports = async (req, res, next) => {
  const authorization = req.headers.authorization || "";
  const [scheme, token] = authorization.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({
      mensaje: "Inicia sesión para continuar."
    });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({
      mensaje: "Falta configurar JWT_SECRET en backend/.env."
    });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({
      mensaje: "La sesión expiró o no es válida."
    });
  }

  let users;
  try {
    [users] = await db.promise().execute(
      `SELECT u.id_usuario, u.nombre_completo, u.usuario, u.estado, r.nombre AS rol
       FROM usuarios u
       INNER JOIN roles r ON r.id_rol = u.id_rol
       WHERE u.id_usuario = ?
       LIMIT 1`,
      [payload.id]
    );
  } catch (error) {
    console.error("Error validando el estado de la sesión:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo validar la sesión."
    });
  }

  if (!users.length || !users[0].estado) {
    return res.status(401).json({
      mensaje: "La cuenta está desactivada o ya no existe."
    });
  }

  req.user = {
    id: users[0].id_usuario,
    nombre: users[0].nombre_completo,
    usuario: users[0].usuario,
    rol: users[0].rol
  };
  return next();
};

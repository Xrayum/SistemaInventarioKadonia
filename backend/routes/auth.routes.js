const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../db");

router.get("/setup-status", async (req, res) => {
  try {
    const [rows] = await db.promise().query(
      "SELECT COUNT(*) AS total FROM usuarios"
    );
    return res.json({ requiereAdministrador: Number(rows[0].total) === 0 });
  } catch (error) {
    console.error("Error comprobando la configuración inicial:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo comprobar el estado de configuración."
    });
  }
});

router.post("/setup", async (req, res) => {
  const { nombre_completo, usuario, password } = req.body;

  if (
    typeof nombre_completo !== "string" ||
    !nombre_completo.trim() ||
    typeof usuario !== "string" ||
    !usuario.trim() ||
    typeof password !== "string" ||
    password.length < 8
  ) {
    return res.status(400).json({
      mensaje: "Ingresa nombre, usuario y una contraseña de al menos 8 caracteres."
    });
  }

  let connection;
  let lockAcquired = false;

  try {
    connection = await db.promise().getConnection();
    const [lockRows] = await connection.query(
      "SELECT GET_LOCK('jeans_kadonia_initial_admin', 5) AS acquired"
    );

    lockAcquired = Number(lockRows[0].acquired) === 1;
    if (!lockAcquired) {
      return res.status(503).json({
        mensaje: "No se pudo iniciar la configuración inicial. Intenta de nuevo."
      });
    }

    const [users] = await connection.query(
      "SELECT COUNT(*) AS total FROM usuarios"
    );
    if (Number(users[0].total) !== 0) {
      return res.status(409).json({
        mensaje: "La configuración inicial ya fue completada."
      });
    }

    const [roles] = await connection.execute(
      "SELECT id_rol FROM roles WHERE nombre = 'administrador' LIMIT 1"
    );
    if (!roles.length) {
      return res.status(500).json({
        mensaje: "No existe el rol administrador. Ejecuta el esquema SQL."
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const [result] = await connection.execute(
      `INSERT INTO usuarios
        (nombre_completo, usuario, password, id_rol)
       VALUES (?, ?, ?, ?)`,
      [nombre_completo.trim(), usuario.trim(), passwordHash, roles[0].id_rol]
    );

    return res.status(201).json({
      mensaje: "Administrador creado. Ya puedes iniciar sesión.",
      id_usuario: result.insertId
    });
  } catch (error) {
    console.error("Error creando administrador inicial:", error.message);
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        mensaje: "Ese nombre de usuario ya está registrado."
      });
    }
    return res.status(500).json({
      mensaje: "No se pudo crear el administrador inicial."
    });
  } finally {
    if (connection) {
      if (lockAcquired) {
        try {
          await connection.query(
            "SELECT RELEASE_LOCK('jeans_kadonia_initial_admin')"
          );
        } catch (error) {
          console.error("Error liberando bloqueo de configuración:", error.message);
        }
      }
      connection.release();
    }
  }
});

router.post("/login", async (req, res) => {
  const { usuario, password } = req.body;

  if (!usuario || !password) {
    return res.status(400).json({
      mensaje: "Debes ingresar el usuario y la contraseña."
    });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({
      mensaje: "Falta configurar JWT_SECRET en backend/.env."
    });
  }

  try {
    const [users] = await db.promise().execute(
      `SELECT
         u.id_usuario,
         u.nombre_completo AS nombre,
         u.usuario,
         u.password,
         r.nombre AS rol,
         u.estado
       FROM usuarios u
       INNER JOIN roles r ON r.id_rol = u.id_rol
       WHERE u.usuario = ?
       LIMIT 1`,
      [usuario]
    );

    if (!users.length) {
      return res.status(401).json({
        mensaje: "Usuario o contraseña incorrectos."
      });
    }

    const user = users[0];
    if (!user.estado) {
      return res.status(403).json({
        mensaje: "El usuario está desactivado."
      });
    }

    const passwordCorrecta =
      typeof user.password === "string" &&
      user.password.startsWith("$2") &&
      await bcrypt.compare(password, user.password);

    if (!passwordCorrecta) {
      return res.status(401).json({
        mensaje: "Usuario o contraseña incorrectos."
      });
    }

    const token = jwt.sign(
      { id: user.id_usuario, usuario: user.usuario, rol: user.rol },
      process.env.JWT_SECRET,
      { expiresIn: "2h" }
    );

    return res.json({
      mensaje: "Inicio de sesión exitoso.",
      token,
      usuario: {
        id: user.id_usuario,
        nombre: user.nombre,
        usuario: user.usuario,
        rol: user.rol
      }
    });
  } catch (error) {
    console.error("Error consultando usuario:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo consultar la base de datos."
    });
  }
});

module.exports = router;

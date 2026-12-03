const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticate = require("../middleware/auth.middleware");

router.use(authenticate);

router.get("/", async (req, res) => {
  try {
    const [categories] = await db.promise().query(
      "SELECT id_categoria, nombre FROM categorias WHERE estado = 1 ORDER BY nombre"
    );
    return res.json(categories);
  } catch (error) {
    console.error("Error consultando categorías:", error.message);
    return res.status(500).json({
      mensaje: "No se pudieron consultar las categorías."
    });
  }
});

module.exports = router;


require("dotenv").config();

const validateProductionConfig = require("./utils/production-config");
validateProductionConfig(process.env);

const express = require("express");
const cors = require("cors");
const path = require("path");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;
const frontendPath = path.resolve(__dirname, "..", "frontend");

if (process.env.NODE_ENV !== "production") {
  app.use(cors());
}
app.use(express.json());

// Rutas del sistema
app.use("/api/auth", require("./routes/auth.routes"));
app.use("/api/categorias", require("./routes/categorias.routes"));
app.use("/api/productos", require("./routes/productos.routes"));
app.use("/api/inventario", require("./routes/inventario.routes"));
app.use("/api/clientes", require("./routes/clientes.routes"));
app.use("/api/proveedores", require("./routes/proveedores.routes"));
app.use("/api/usuarios", require("./routes/usuarios.routes"));
app.use("/api/ventas", require("./routes/ventas.routes"));
app.use("/api/compras", require("./routes/compras.routes"));
app.use("/api/reportes", require("./routes/reportes.routes"));
app.use("/api/configuracion", require("./routes/configuracion.routes"));

app.use(express.static(frontendPath));

// Comprobar conexión con MySQL
app.get("/api/salud", (req, res) => {
  db.query("SELECT DATABASE() AS base, 1 AS conectado", (err, results) => {
    if (err) {
      console.error("ERROR REAL DE MYSQL:", err.message);

      return res.status(500).json({
        servidor: "Activo",
        mysql: "Error de conexión"
      });
    }

    res.json({
      servidor: "Activo",
      mysql: "Conectado",
      baseDatos: results[0].base
    });
  });
});

// Manejo de rutas inexistentes: siempre al final
app.use((req, res) => {
  res.status(404).json({
    mensaje: "Ruta no encontrada",
    ruta: req.originalUrl,
    metodo: req.method
  });
});

app.listen(PORT, () => {
  console.log(`Kadonia funcionando en http://localhost:${PORT}`);
});

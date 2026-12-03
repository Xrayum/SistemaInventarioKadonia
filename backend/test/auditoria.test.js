const test = require("node:test");
const assert = require("node:assert/strict");
const registrarAuditoria = require("../utils/auditoria");

test("registra auditoría usando la conexión de la transacción", async () => {
  let query;
  let values;
  const connection = {
    async execute(statement, parameters) {
      query = statement;
      values = parameters;
    }
  };

  await registrarAuditoria(connection, {
    idUsuario: 7,
    accion: "venta_registrada",
    entidad: "venta",
    entidadId: 12,
    motivo: "Venta registrada",
    detalles: { total: 25, productos: 2 }
  });

  assert.match(query, /INSERT INTO auditoria/);
  assert.deepEqual(values, [
    7,
    "venta_registrada",
    "venta",
    12,
    "Venta registrada",
    '{"total":25,"productos":2}'
  ]);
});

test("propaga errores de almacenamiento para revertir la operación original", async () => {
  const storageError = new Error("database unavailable");
  const connection = {
    async execute() {
      throw storageError;
    }
  };

  await assert.rejects(
    registrarAuditoria(connection, {
      idUsuario: 1,
      accion: "ajuste",
      entidad: "inventario",
      motivo: "Corrección de stock"
    }),
    storageError
  );
});

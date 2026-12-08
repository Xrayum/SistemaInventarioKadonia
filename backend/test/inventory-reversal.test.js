const test = require("node:test");
const assert = require("node:assert/strict");
const {
  aggregateInventoryItems,
  planInventoryReversal
} = require("../utils/inventory-reversal");

test("combina líneas repetidas y calcula la devolución al inventario", () => {
  const items = aggregateInventoryItems([
    { id_producto: 2, cantidad: 1 },
    { id_producto: 2, cantidad: 3 },
    { id_producto: 1, cantidad: 2 }
  ]);

  assert.deepEqual(items, [
    { id_producto: 1, cantidad: 2 },
    { id_producto: 2, cantidad: 4 }
  ]);
  assert.deepEqual(
    planInventoryReversal(items, [
      { id_producto: 1, cantidad: 5 },
      { id_producto: 2, cantidad: 7 }
    ], "entrada").map(item => item.cantidadNueva),
    [7, 11]
  );
});

test("no permite retirar stock insuficiente ni exceder el límite del inventario", () => {
  assert.throws(
    () => planInventoryReversal(
      [{ id_producto: 1, cantidad: 3 }],
      [{ id_producto: 1, cantidad: 2 }],
      "salida"
    ),
    error => error.status === 409
  );
  assert.throws(
    () => planInventoryReversal(
      [{ id_producto: 1, cantidad: 1 }],
      [{ id_producto: 1, cantidad: 4294967295 }],
      "entrada"
    ),
    error => error.status === 409
  );
});

const test = require("node:test");
const assert = require("node:assert/strict");
const calculateInventoryAdjustment = require("../utils/inventory-adjustment");

test("calcula el cambio desde el conteo físico", () => {
  assert.deepEqual(calculateInventoryAdjustment(8, 3), {
    cantidadAnterior: 8,
    cantidadNueva: 3,
    diferencia: -5
  });
});

test("acepta un conteo coincidente y rechaza cantidades fuera del rango SQL", () => {
  assert.equal(calculateInventoryAdjustment(4, 4).diferencia, 0);
  assert.throws(() => calculateInventoryAdjustment(0, -1), /cantidades/i);
  assert.throws(() => calculateInventoryAdjustment(0, 4294967296), /cantidades/i);
});

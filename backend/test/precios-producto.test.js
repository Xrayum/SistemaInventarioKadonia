const test = require("node:test");
const assert = require("node:assert/strict");
const preciosProductoValidos = require("../utils/precios-producto");

test("requiere que el precio de venta sea mayor que el precio de compra", () => {
  assert.equal(preciosProductoValidos(10, 10.01), true);
  assert.equal(preciosProductoValidos(10, 10), false);
  assert.equal(preciosProductoValidos(10, 9.99), false);
});

test("rechaza precios negativos o no numéricos", () => {
  assert.equal(preciosProductoValidos(-1, 1), false);
  assert.equal(preciosProductoValidos(1, Number.NaN), false);
  assert.equal(preciosProductoValidos(Number.POSITIVE_INFINITY, 2), false);
});

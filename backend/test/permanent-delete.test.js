const test = require("node:test");
const assert = require("node:assert/strict");
const {
  assertNoReferences,
  parsePermanentDeleteRequest
} = require("../utils/permanent-delete");

test("valida identificador y motivo para una eliminación permanente", () => {
  assert.deepEqual(
    parsePermanentDeleteRequest("12", "Duplicado"),
    { id: 12, reason: "Duplicado" }
  );
  assert.throws(
    () => parsePermanentDeleteRequest("0", "Duplicado"),
    error => error.status === 400
  );
  assert.throws(
    () => parsePermanentDeleteRequest("12", "no"),
    error => error.status === 400
  );
});

test("bloquea la eliminación cuando existe una relación operativa", () => {
  assert.doesNotThrow(() => assertNoReferences({
    ventas: 0,
    movimientos: 0
  }));
  assert.throws(
    () => assertNoReferences({ ventas: 1 }),
    error => error.status === 409 && /ventas/.test(error.message)
  );
});

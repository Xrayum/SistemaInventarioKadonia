const test = require("node:test");
const assert = require("node:assert/strict");
const { isValidEmail } = require("../utils/validation");

test("accepts valid optional contact email values", () => {
  assert.equal(isValidEmail("ventas@kadonia.co"), true);
  assert.equal(isValidEmail(" ventas+tienda@kadonia.com "), true);
});

test("rejects malformed or oversized email values", () => {
  assert.equal(isValidEmail(""), false);
  assert.equal(isValidEmail("ventas.kadonia.co"), false);
  assert.equal(isValidEmail("ventas@@kadonia.co"), false);
  assert.equal(isValidEmail("ventas @kadonia.co"), false);
  assert.equal(isValidEmail(`${"a".repeat(145)}@mail.co`), false);
});

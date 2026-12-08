const test = require("node:test");
const assert = require("node:assert/strict");
const parsePagination = require("../utils/pagination");

test("usa valores predeterminados y valida la paginación", () => {
  assert.deepEqual(parsePagination({}), { page: 1, limit: 20 });
  assert.deepEqual(parsePagination({ page: "3", limite: "50" }), {
    page: 3,
    limit: 50
  });
});

test("rechaza páginas no positivas, límites excesivos y enteros fuera de rango", () => {
  assert.throws(() => parsePagination({ page: "0" }), /page/i);
  assert.throws(() => parsePagination({ limite: "101" }), /limite/i);
  assert.throws(
    () => parsePagination({ page: "9007199254740992" }),
    /rango/i
  );
});

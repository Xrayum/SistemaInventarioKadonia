const test = require("node:test");
const assert = require("node:assert/strict");
const requireRole = require("../middleware/role.middleware");

function createResponse() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

test("permite el acceso cuando el rol está autorizado", () => {
  let nextCalled = false;
  requireRole("administrador", "supervisor")(
    { user: { rol: "supervisor" } },
    createResponse(),
    () => { nextCalled = true; }
  );

  assert.equal(nextCalled, true);
});

test("rechaza vendedores en rutas de administración", () => {
  const response = createResponse();
  requireRole("administrador", "supervisor")(
    { user: { rol: "vendedor" } },
    response,
    () => assert.fail("next no debe ejecutarse")
  );

  assert.equal(response.statusCode, 403);
  assert.match(response.body.mensaje, /permisos/i);
});

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getRemainingRefundCents,
  moneyToCents,
  parseRefundRequest,
  planReturnedItems,
  validateRefundBalance
} = require("../utils/refunds");

test("convierte montos a centavos y rechaza precisión no soportada", () => {
  assert.equal(moneyToCents("125.40"), 12540);
  assert.throws(() => moneyToCents("12.345"), /máximo dos decimales/);
});

test("no permite reembolsar más que el saldo de la venta", () => {
  assert.equal(getRemainingRefundCents("100.00", "25.50"), 7450);
  assert.equal(validateRefundBalance(7450, "100.00", "25.50"), 7450);
  assert.throws(
    () => validateRefundBalance(7451, "100.00", "25.50"),
    error => error.status === 409
  );
});

test("valida datos del reembolso y combina cantidades repetidas", () => {
  const refund = parseRefundRequest({
    monto: "25000.00",
    metodo_pago: "Transferencia",
    motivo: "Producto devuelto",
    confirmado_externamente: true,
    items: [
      { id_detalle_venta: 4, cantidad: 1 },
      { id_detalle_venta: 4, cantidad: 2 }
    ]
  });
  assert.equal(refund.amountCents, 2500000);
  assert.deepEqual(refund.items, [
    { id_detalle_venta: 4, cantidad: 3 }
  ]);
});

test("rechaza métodos, motivos y montos no válidos", () => {
  assert.throws(() => parseRefundRequest({
    monto: "0",
    metodo_pago: "Efectivo",
    motivo: "Reembolso",
    confirmado_externamente: true
  }), /mayor que cero/);
  assert.throws(() => parseRefundRequest({
    monto: "10.00",
    metodo_pago: "Cripto",
    motivo: "Reembolso",
    confirmado_externamente: true
  }), /método de reembolso válido/);
  assert.throws(() => parseRefundRequest({
    monto: "10.00",
    metodo_pago: "Efectivo",
    motivo: "no",
    confirmado_externamente: true
  }), /entre 3 y 255/);
  assert.throws(() => parseRefundRequest({
    monto: "10.00",
    metodo_pago: "Efectivo",
    motivo: "Reembolso"
  }), /Confirma que el dinero ya fue devuelto/);
});

test("solo devuelve unidades pendientes de líneas de la venta", () => {
  const planned = planReturnedItems(
    [{ id_detalle_venta: 8, cantidad: 2 }],
    [{
      id_detalle_venta: 8,
      id_producto: 5,
      cantidad_vendida: 4,
      cantidad_devuelta: 1
    }]
  );
  assert.deepEqual(planned, [{
    id_detalle_venta: 8,
    id_producto: 5,
    cantidad: 2
  }]);
  assert.throws(
    () => planReturnedItems(
      [{ id_detalle_venta: 8, cantidad: 4 }],
      [{
        id_detalle_venta: 8,
        id_producto: 5,
        cantidad_vendida: 4,
        cantidad_devuelta: 1
      }]
    ),
    /supera las unidades pendientes/
  );
  assert.throws(
    () => planReturnedItems(
      [{ id_detalle_venta: 99, cantidad: 1 }],
      []
    ),
    /no pertenece a esta venta/
  );
});

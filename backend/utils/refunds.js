const MAX_DECIMAL_CENTS = 999999999999;
const MAX_UNSIGNED_INT = 4294967295;

function moneyToCents(value) {
  const raw = typeof value === "number" ? String(value) : value;
  if (
    (typeof raw !== "string" && typeof raw !== "number") ||
    !/^\d+(?:\.\d{1,2})?$/.test(String(raw))
  ) {
    throw new Error("El monto debe ser positivo y tener máximo dos decimales.");
  }
  const cents = Math.round(Number(raw) * 100);
  if (!Number.isSafeInteger(cents) || cents > MAX_DECIMAL_CENTS) {
    throw new Error("El monto supera el límite permitido.");
  }
  return cents;
}

function getRemainingRefundCents(saleTotal, refundedTotal) {
  return moneyToCents(saleTotal) - moneyToCents(refundedTotal);
}

function validateRefundBalance(amountCents, saleTotal, refundedTotal) {
  const remainingCents = getRemainingRefundCents(saleTotal, refundedTotal);
  if (amountCents > remainingCents) {
    const error = new Error(
      "El monto supera el saldo que todavía se puede reembolsar."
    );
    error.status = 409;
    throw error;
  }
  return remainingCents;
}

function parseRefundRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("Los datos del reembolso no tienen un formato válido.");
  }
  const amountCents = moneyToCents(body?.monto);
  const method = typeof body.metodo_pago === "string"
    ? body.metodo_pago.trim()
    : "";
  const reason = typeof body.motivo === "string" ? body.motivo.trim() : "";
  if (amountCents <= 0) {
    throw new Error("El monto del reembolso debe ser mayor que cero.");
  }
  if (!["Efectivo", "Tarjeta", "Transferencia"].includes(method)) {
    throw new Error("Selecciona un método de reembolso válido.");
  }
  if (reason.length < 3 || reason.length > 255) {
    throw new Error("El motivo debe tener entre 3 y 255 caracteres.");
  }
  if (body.confirmado_externamente !== true) {
    throw new Error("Confirma que el dinero ya fue devuelto por fuera del sistema.");
  }
  const requestItems = body.items === undefined ? [] : body.items;
  if (!Array.isArray(requestItems)) {
    throw new Error("Los productos devueltos no tienen un formato válido.");
  }

  const quantities = new Map();
  for (const item of requestItems) {
    const detailId = Number(item?.id_detalle_venta);
    const quantity = Number(item?.cantidad);
    if (
      !Number.isSafeInteger(detailId) ||
      detailId <= 0 ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      quantity > MAX_UNSIGNED_INT
    ) {
      throw new Error("Indica líneas de venta y cantidades devueltas válidas.");
    }
    const combined = (quantities.get(detailId) || 0) + quantity;
    if (combined > MAX_UNSIGNED_INT) {
      throw new Error("La cantidad devuelta supera el límite permitido.");
    }
    quantities.set(detailId, combined);
  }

  return {
    amountCents,
    method,
    reason,
    items: [...quantities.entries()].map(([id_detalle_venta, cantidad]) => ({
      id_detalle_venta,
      cantidad
    }))
  };
}

function planReturnedItems(requestItems, saleItems) {
  const saleItemsByDetail = new Map(saleItems.map(item => [
    Number(item.id_detalle_venta),
    item
  ]));

  return requestItems.map(item => {
    const saleItem = saleItemsByDetail.get(item.id_detalle_venta);
    if (!saleItem) {
      const error = new Error("Un producto devuelto no pertenece a esta venta.");
      error.status = 400;
      throw error;
    }
    const availableQuantity =
      Number(saleItem.cantidad_vendida) - Number(saleItem.cantidad_devuelta);
    if (item.cantidad > availableQuantity) {
      const error = new Error(
        `La cantidad devuelta supera las unidades pendientes de la línea ${item.id_detalle_venta}.`
      );
      error.status = 409;
      throw error;
    }
    return {
      id_detalle_venta: item.id_detalle_venta,
      id_producto: Number(saleItem.id_producto),
      cantidad: item.cantidad
    };
  });
}

module.exports = {
  getRemainingRefundCents,
  moneyToCents,
  parseRefundRequest,
  planReturnedItems,
  validateRefundBalance
};

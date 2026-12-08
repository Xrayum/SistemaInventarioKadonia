function aggregateInventoryItems(rows) {
  const items = new Map();
  rows.forEach(row => {
    const idProducto = Number(row.id_producto);
    const cantidad = Number(row.cantidad);
    if (
      !Number.isSafeInteger(idProducto) ||
      idProducto <= 0 ||
      !Number.isSafeInteger(cantidad) ||
      cantidad <= 0
    ) {
      throw new Error("El detalle de la transacción tiene cantidades inválidas.");
    }
    items.set(idProducto, (items.get(idProducto) || 0) + cantidad);
  });
  return [...items.entries()]
    .map(([id_producto, cantidad]) => ({ id_producto, cantidad }))
    .sort((left, right) => left.id_producto - right.id_producto);
}

function planInventoryReversal(items, stockRows, direction) {
  const maxQuantity = 4294967295;
  if (!["entrada", "salida"].includes(direction)) {
    throw new Error("La dirección del ajuste no es válida.");
  }
  if (items.length === 0) {
    const error = new Error("La transacción no tiene productos para revertir.");
    error.status = 409;
    throw error;
  }

  const stocks = new Map(stockRows.map(row => [
    Number(row.id_producto),
    Number(row.cantidad)
  ]));

  return items.map(item => {
    const currentQuantity = stocks.get(item.id_producto);
    if (
      !Number.isSafeInteger(currentQuantity) ||
      currentQuantity < 0 ||
      currentQuantity > maxQuantity
    ) {
      const error = new Error(
        `No se encontró el inventario del producto ${item.id_producto}.`
      );
      error.status = 409;
      throw error;
    }

    if (direction === "salida" && currentQuantity < item.cantidad) {
      const error = new Error(
        `No se puede anular: el stock del producto ${item.id_producto} ` +
        `es ${currentQuantity} y se necesitan ${item.cantidad} unidades.`
      );
      error.status = 409;
      throw error;
    }

    const cantidadNueva = direction === "entrada"
      ? currentQuantity + item.cantidad
      : currentQuantity - item.cantidad;
    if (cantidadNueva > maxQuantity) {
      const error = new Error(
        `La reversión supera la capacidad de inventario del producto ${item.id_producto}.`
      );
      error.status = 409;
      throw error;
    }

    return {
      id_producto: item.id_producto,
      cantidad: item.cantidad,
      cantidadAnterior: currentQuantity,
      cantidadNueva
    };
  });
}

module.exports = {
  aggregateInventoryItems,
  planInventoryReversal
};

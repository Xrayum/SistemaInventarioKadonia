const MAX_INVENTORY_QUANTITY = 4294967295;

function calculateInventoryAdjustment(currentQuantity, countedQuantity) {
  if (
    !Number.isSafeInteger(currentQuantity) ||
    currentQuantity < 0 ||
    currentQuantity > MAX_INVENTORY_QUANTITY ||
    !Number.isSafeInteger(countedQuantity) ||
    countedQuantity < 0 ||
    countedQuantity > MAX_INVENTORY_QUANTITY
  ) {
    throw new Error("Las cantidades de inventario no son válidas.");
  }

  return {
    cantidadAnterior: currentQuantity,
    cantidadNueva: countedQuantity,
    diferencia: countedQuantity - currentQuantity
  };
}

module.exports = calculateInventoryAdjustment;

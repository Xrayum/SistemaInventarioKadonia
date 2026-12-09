function preciosProductoValidos(precioCompra, precioVenta) {
  return Number.isFinite(precioCompra) &&
    Number.isFinite(precioVenta) &&
    precioCompra >= 0 &&
    precioVenta > precioCompra;
}

module.exports = preciosProductoValidos;

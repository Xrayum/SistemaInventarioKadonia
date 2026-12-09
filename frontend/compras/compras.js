let productosCompra = [];
let carritoCompra = [];
let paginaCompras = 1;
const comprasPorPagina = 20;

async function iniciarCompras() {
  carritoCompra = [];
  paginaCompras = 1;
  document.getElementById("comprasAnterior").onclick = async () => {
    if (paginaCompras > 1) {
      paginaCompras -= 1;
      await cargarCompras();
    }
  };
  document.getElementById("comprasSiguiente").onclick = async () => {
    paginaCompras += 1;
    await cargarCompras();
  };
  renderCarritoCompra();
  await Promise.all([
    cargarProductosCompra(),
    cargarProveedoresCompra(),
    cargarCompras()
  ]);
}

async function cargarProveedoresCompra() {
  const selector = document.getElementById("c_proveedor");
  const status = document.getElementById("estadoProveedorCompra");
  if (!selector) return;

  try {
    const suppliers = await apiFetch("/proveedores");
    selector.replaceChildren(new Option("Sin proveedor", ""));
    suppliers.forEach(supplier => {
      selector.add(new Option(supplier.nombre, supplier.id_proveedor));
    });
    if (status) status.textContent = "";
  } catch (error) {
    console.error("Error cargando proveedores:", error);
    selector.replaceChildren(new Option("Sin proveedor", ""));
    if (status) {
      status.textContent =
        `No se pudieron cargar los proveedores. Puedes registrar la compra sin proveedor. ${error.message}`;
    }
  }
}

async function cargarProductosCompra() {
  const selector = document.getElementById("c_producto");
  if (!selector) return;

  try {
    const products = await apiFetch("/productos");
    if (!Array.isArray(products)) {
      throw new Error("La API no devolvió una lista de productos.");
    }
    productosCompra = products;
    selector.replaceChildren(new Option("Selecciona un producto", ""));
    products.forEach(product => {
      selector.add(new Option(
        `${product.nombre} - Color: ${product.color} - Talla: ${product.talla} (${product.codigo})`,
        product.id_producto
      ));
    });
  } catch (error) {
    console.error("Error cargando productos para compra:", error);
    selector.replaceChildren(new Option(error.message, ""));
    productosCompra = [];
  }
}

async function cargarCompras() {
  const table = document.getElementById("tablaCompras");
  if (!table) return;

  try {
    const pageData = await apiFetch(
      `/compras?page=${paginaCompras}&limite=${comprasPorPagina}`
    );
    if (!Array.isArray(pageData.items)) {
      throw new Error("La API devolvió un historial de compras inválido.");
    }
    paginaCompras = pageData.pagina;
    table.replaceChildren();

    pageData.items.forEach(purchase => {
      const row = table.insertRow();
      [
        purchase.id_compra,
        new Date(purchase.fecha_compra).toLocaleString("es-CO"),
        purchase.proveedor,
        purchase.productos || "",
        formatearMonedaCompra(purchase.total),
        purchase.estado === "anulada" ? "Anulada" : "Recibida"
      ].forEach(value => {
        row.insertCell().textContent = value;
      });

      const actionCell = row.insertCell();
      if (purchase.estado !== "anulada") {
        const cancelButton = document.createElement("button");
        cancelButton.type = "button";
        cancelButton.textContent = "Anular";
        cancelButton.addEventListener("click", () => anularCompra(purchase));
        actionCell.appendChild(cancelButton);
      } else {
        actionCell.textContent = "—";
      }
    });

    if (pageData.items.length === 0) {
      table.innerHTML = '<tr><td colspan="7">No hay compras en esta página.</td></tr>';
    }
    document.getElementById("comprasPagina").textContent =
      `Página ${pageData.pagina} de ${pageData.totalPaginas}`;
    document.getElementById("comprasAnterior").disabled = pageData.pagina <= 1;
    document.getElementById("comprasSiguiente").disabled =
      pageData.pagina >= pageData.totalPaginas;
  } catch (error) {
    console.error("Error cargando compras:", error);
    table.innerHTML = `<tr><td colspan="7">${error.message}</td></tr>`;
  }
}

function agregarProductoCompra() {
  const idProducto = Number(document.getElementById("c_producto").value);
  const cantidadRaw = document.getElementById("c_cantidad").value;
  const cantidad = Number(cantidadRaw);
  const product = productosCompra.find(item => item.id_producto === idProducto);

  if (
    !product ||
    !cantidadRaw.trim() ||
    !Number.isSafeInteger(cantidad) ||
    cantidad <= 0
  ) {
    alert("Selecciona un producto e ingresa una cantidad válida.");
    return;
  }

  const itemActual = carritoCompra.find(item => item.id_producto === idProducto);
  if (cantidad + (itemActual?.cantidad || 0) > 4294967295) {
    alert("La cantidad supera el límite permitido para el inventario.");
    return;
  }
  if (itemActual) {
    itemActual.cantidad += cantidad;
  } else {
    carritoCompra.push({
      id_producto: idProducto,
      nombre: `${product.nombre} - Color: ${product.color} - Talla: ${product.talla}`,
      precio: Number(product.precio_compra),
      cantidad
    });
  }
  document.getElementById("c_cantidad").value = "";
  renderCarritoCompra();
}

function quitarProductoCompra(idProducto) {
  carritoCompra = carritoCompra.filter(item => item.id_producto !== idProducto);
  renderCarritoCompra();
}

function renderCarritoCompra() {
  const table = document.getElementById("carritoCompras");
  if (!table) return;
  table.replaceChildren();

  if (carritoCompra.length === 0) {
    table.innerHTML = '<tr><td colspan="5">Agrega productos para iniciar la compra.</td></tr>';
  } else {
    carritoCompra.forEach(item => {
      const row = table.insertRow();
      [
        item.nombre,
        item.cantidad,
        formatearMonedaCompra(item.precio),
        formatearMonedaCompra(item.precio * item.cantidad)
      ].forEach(value => {
        row.insertCell().textContent = value;
      });
      const action = row.insertCell();
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.textContent = "Quitar";
      removeButton.addEventListener("click", () =>
        quitarProductoCompra(item.id_producto)
      );
      action.appendChild(removeButton);
    });
  }

  const total = carritoCompra.reduce(
    (sum, item) => sum + item.precio * item.cantidad,
    0
  );
  document.getElementById("totalCompra").textContent =
    formatearMonedaCompra(total);
  document.getElementById("registrarCompra").disabled =
    carritoCompra.length === 0;
}

async function agregarCompra() {
  const supplierValue = document.getElementById("c_proveedor").value;
  const id_proveedor = supplierValue ? Number(supplierValue) : null;
  if (carritoCompra.length === 0) {
    alert("Agrega al menos un producto a la compra.");
    return;
  }

  const submitButton = document.getElementById("registrarCompra");
  submitButton.disabled = true;
  try {
    const result = await apiFetch("/compras", {
      method: "POST",
      body: JSON.stringify({
        id_proveedor,
        items: carritoCompra.map(({ id_producto, cantidad }) => ({
          id_producto,
          cantidad
        }))
      })
    });
    alert(`${result.mensaje} Total: ${formatearMonedaCompra(result.total)}`);
    carritoCompra = [];
    document.getElementById("c_proveedor").value = "";
    document.getElementById("c_producto").value = "";
    document.getElementById("c_cantidad").value = "";
    renderCarritoCompra();
    await Promise.all([
      cargarProductosCompra(),
      cargarCompras(),
      actualizarAlertaStockTrasVenta()
    ]);
  } catch (error) {
    alert(error.message);
  } finally {
    submitButton.disabled = carritoCompra.length === 0;
  }
}

async function anularCompra(purchase) {
  const motivo = prompt(
    `Motivo para anular la compra #${purchase.id_compra}:`
  );
  if (motivo === null) return;
  if (motivo.trim().length < 3) {
    alert("Escribe un motivo de al menos 3 caracteres.");
    return;
  }
  if (!confirm(
    "La anulación retirará las unidades de esa compra del inventario. " +
    "No se permitirá si el stock actual es insuficiente. ¿Continuar?"
  )) return;

  try {
    const result = await apiFetch(`/compras/${purchase.id_compra}/anular`, {
      method: "PATCH",
      body: JSON.stringify({ motivo: motivo.trim() })
    });
    alert(result.mensaje);
    await Promise.all([
      cargarCompras(),
      cargarProductosCompra(),
      actualizarAlertaStockTrasVenta()
    ]);
  } catch (error) {
    alert(error.message);
  }
}

function formatearMonedaCompra(value) {
  return Number(value).toLocaleString("es-CO", {
    style: "currency",
    currency: "COP"
  });
}

let productosVenta = [];
let carritoVenta = [];
let paginaVentas = 1;
const ventasPorPagina = 20;

async function iniciarVentas() {
  carritoVenta = [];
  paginaVentas = 1;
  document.getElementById("ventasAnterior").onclick = async () => {
    if (paginaVentas > 1) {
      paginaVentas -= 1;
      await cargarVentas();
    }
  };
  document.getElementById("ventasSiguiente").onclick = async () => {
    paginaVentas += 1;
    await cargarVentas();
  };
  renderCarritoVenta();
  await Promise.all([
    cargarProductosVenta(),
    cargarClientesVenta(),
    cargarVentas()
  ]);
}

async function cargarProductosVenta() {
  const selector = document.getElementById("v_producto");
  if (!selector) return;

  try {
    const products = await apiFetch("/productos");
    if (!Array.isArray(products)) {
      throw new Error("La API no devolvió una lista de productos.");
    }
    productosVenta = products;
    selector.replaceChildren(new Option("Selecciona un producto", ""));
    products.forEach(product => {
      selector.add(new Option(
        `${product.nombre} - ${product.talla} (stock: ${product.cantidad})`,
        product.id_producto
      ));
    });
  } catch (error) {
    console.error("Error cargando productos para venta:", error);
    selector.replaceChildren(new Option(error.message, ""));
    productosVenta = [];
  }
}

async function cargarClientesVenta() {
  const selector = document.getElementById("v_cliente");
  if (!selector) return;

  try {
    const clients = await apiFetch("/clientes");
    selector.replaceChildren(new Option("Venta sin cliente", ""));
    clients.forEach(client => {
      selector.add(new Option(client.nombre, client.id_cliente));
    });
  } catch (error) {
    console.error("Error cargando clientes para venta:", error);
    selector.replaceChildren(new Option(error.message, ""));
  }
}

async function cargarVentas() {
  const table = document.getElementById("tablaVentas");
  if (!table) return;

  try {
    const pageData = await apiFetch(
      `/ventas?page=${paginaVentas}&limite=${ventasPorPagina}`
    );
    if (!Array.isArray(pageData.items)) {
      throw new Error("La API devolvió un historial de ventas inválido.");
    }
    paginaVentas = pageData.pagina;
    table.replaceChildren();

    pageData.items.forEach(sale => {
      const row = table.insertRow();
      [
        sale.id_venta,
        new Date(sale.fecha_venta).toLocaleString("es-CO"),
        sale.cliente,
        sale.productos || "",
        formatearMonedaVenta(sale.total),
        sale.estado === "anulada" ? "Anulada" : "Completada"
      ].forEach(value => {
        row.insertCell().textContent = value;
      });

      const actionCell = row.insertCell();
      if (sale.estado === "completada") {
        const receiptButton = document.createElement("button");
        receiptButton.type = "button";
        receiptButton.textContent = "Comprobante PDF";
        receiptButton.addEventListener("click", () =>
          descargarComprobanteVenta(sale.id_venta)
        );
        actionCell.appendChild(receiptButton);
      }
      if (puedeAnularVentas() && sale.estado !== "anulada") {
        const cancelButton = document.createElement("button");
        cancelButton.type = "button";
        cancelButton.textContent = "Anular";
        cancelButton.addEventListener("click", () => anularVenta(sale));
        actionCell.appendChild(cancelButton);
      }
      if (!actionCell.hasChildNodes()) {
        actionCell.textContent = "—";
      }
    });

    if (pageData.items.length === 0) {
      table.innerHTML = '<tr><td colspan="7">No hay ventas en esta página.</td></tr>';
    }
    document.getElementById("ventasPagina").textContent =
      `Página ${pageData.pagina} de ${pageData.totalPaginas}`;
    document.getElementById("ventasAnterior").disabled = pageData.pagina <= 1;
    document.getElementById("ventasSiguiente").disabled =
      pageData.pagina >= pageData.totalPaginas;
  } catch (error) {
    console.error("Error cargando ventas:", error);
    table.innerHTML = `<tr><td colspan="7">${error.message}</td></tr>`;
  }
}

function agregarProductoVenta() {
  const idProducto = Number(document.getElementById("v_producto").value);
  const cantidadRaw = document.getElementById("v_cantidad").value;
  const cantidad = Number(cantidadRaw);
  const product = productosVenta.find(item => item.id_producto === idProducto);

  if (
    !product ||
    !cantidadRaw.trim() ||
    !Number.isSafeInteger(cantidad) ||
    cantidad <= 0
  ) {
    alert("Selecciona un producto e ingresa una cantidad válida.");
    return;
  }

  const itemActual = carritoVenta.find(item => item.id_producto === idProducto);
  const cantidadTotal = cantidad + (itemActual?.cantidad || 0);
  if (cantidadTotal > Number(product.cantidad)) {
    alert(`Stock insuficiente. Disponible: ${product.cantidad} unidades.`);
    return;
  }

  if (itemActual) {
    itemActual.cantidad = cantidadTotal;
  } else {
    carritoVenta.push({
      id_producto: idProducto,
      nombre: `${product.nombre} - ${product.talla}`,
      precio: Number(product.precio_venta),
      cantidad,
      disponible: Number(product.cantidad)
    });
  }
  document.getElementById("v_cantidad").value = "";
  renderCarritoVenta();
}

function quitarProductoVenta(idProducto) {
  carritoVenta = carritoVenta.filter(item => item.id_producto !== idProducto);
  renderCarritoVenta();
}

function renderCarritoVenta() {
  const table = document.getElementById("carritoVentas");
  if (!table) return;
  table.replaceChildren();

  if (carritoVenta.length === 0) {
    table.innerHTML = '<tr><td colspan="5">Agrega productos para iniciar la venta.</td></tr>';
  } else {
    carritoVenta.forEach(item => {
      const row = table.insertRow();
      [
        item.nombre,
        item.cantidad,
        formatearMonedaVenta(item.precio),
        formatearMonedaVenta(item.precio * item.cantidad)
      ].forEach(value => {
        row.insertCell().textContent = value;
      });
      const action = row.insertCell();
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.textContent = "Quitar";
      removeButton.addEventListener("click", () =>
        quitarProductoVenta(item.id_producto)
      );
      action.appendChild(removeButton);
    });
  }

  const total = carritoVenta.reduce(
    (sum, item) => sum + item.precio * item.cantidad,
    0
  );
  document.getElementById("totalVenta").textContent =
    formatearMonedaVenta(total);
  document.getElementById("registrarVenta").disabled =
    carritoVenta.length === 0;
}

async function agregarVenta() {
  if (carritoVenta.length === 0) {
    alert("Agrega al menos un producto a la venta.");
    return;
  }

  const id_cliente = document.getElementById("v_cliente").value;
  const modo_pago = document.getElementById("v_modo_pago").value;
  const submitButton = document.getElementById("registrarVenta");
  submitButton.disabled = true;

  try {
    const result = await apiFetch("/ventas", {
      method: "POST",
      body: JSON.stringify({
        id_cliente: id_cliente || null,
        modo_pago,
        items: carritoVenta.map(({ id_producto, cantidad }) => ({
          id_producto,
          cantidad
        }))
      })
    });
    alert(`${result.mensaje} Total: ${formatearMonedaVenta(result.total)}`);
    if (confirm("¿Deseas descargar el comprobante interno de esta venta?")) {
      await descargarComprobanteVenta(result.id_venta);
    }
    carritoVenta = [];
    document.getElementById("v_producto").value = "";
    document.getElementById("v_cantidad").value = "";
    document.getElementById("v_cliente").value = "";
    renderCarritoVenta();
    await Promise.all([cargarProductosVenta(), cargarVentas()]);
    await actualizarAlertaStockTrasVenta();
  } catch (error) {
    alert(error.message);
  } finally {
    submitButton.disabled = carritoVenta.length === 0;
  }
}

function puedeAnularVentas() {
  return ["administrador", "supervisor"].includes(window.usuarioActual?.rol);
}

async function descargarComprobanteVenta(idVenta) {
  try {
    await apiDownload(
      `/ventas/${idVenta}/comprobante.pdf`,
      `comprobante-venta-${idVenta}.pdf`
    );
  } catch (error) {
    alert(error.message);
  }
}

async function anularVenta(sale) {
  const motivo = prompt(
    `Motivo para anular la venta #${sale.id_venta}:`
  );
  if (motivo === null) return;
  if (motivo.trim().length < 3) {
    alert("Escribe un motivo de al menos 3 caracteres.");
    return;
  }
  if (!confirm(
    "La anulación devolverá los productos al inventario. " +
    "El sistema no procesa reembolsos de dinero. ¿Continuar?"
  )) return;

  try {
    const result = await apiFetch(`/ventas/${sale.id_venta}/anular`, {
      method: "PATCH",
      body: JSON.stringify({ motivo: motivo.trim() })
    });
    alert(result.mensaje);
    await Promise.all([
      cargarVentas(),
      cargarProductosVenta(),
      actualizarAlertaStockTrasVenta()
    ]);
  } catch (error) {
    alert(error.message);
  }
}

function formatearMonedaVenta(value) {
  return Number(value).toLocaleString("es-CO", {
    style: "currency",
    currency: "COP"
  });
}

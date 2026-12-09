let productosVenta = [];
let carritoVenta = [];
let paginaVentas = 1;
let ventaActivaReembolso = null;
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
        `${product.nombre} - Color: ${product.color} - Talla: ${product.talla} (stock: ${product.cantidad})`,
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
      const totalReembolsado = Number(sale.monto_reembolsado || 0);
      const totalVenta = Number(sale.total);
      const estado = sale.estado === "anulada"
        ? "Anulada"
        : totalReembolsado >= totalVenta
          ? "Reembolsada"
          : totalReembolsado > 0
            ? "Reembolso parcial"
            : "Completada";
      [
        sale.id_venta,
        new Date(sale.fecha_venta).toLocaleString("es-CO"),
        sale.cliente,
        sale.productos || "",
        formatearMonedaVenta(sale.total),
        formatearMonedaVenta(totalReembolsado),
        estado
      ].forEach(value => {
        row.insertCell().textContent = value;
      });

      const actionCell = row.insertCell();
      if (sale.estado === "completada" && puedeAnularVentas() &&
          totalReembolsado < totalVenta) {
        const refundButton = document.createElement("button");
        refundButton.type = "button";
        refundButton.textContent = "Registrar reembolso";
        refundButton.addEventListener("click", () =>
          abrirDialogoReembolso(sale)
        );
        actionCell.appendChild(refundButton);
      }
      if (sale.estado === "completada") {
        const receiptButton = document.createElement("button");
        receiptButton.type = "button";
        receiptButton.textContent = "Comprobante PDF";
        receiptButton.addEventListener("click", () =>
          descargarComprobanteVenta(sale.id_venta)
        );
        actionCell.appendChild(receiptButton);
      }
      if (puedeAnularVentas() && totalReembolsado > 0) {
        const historyButton = document.createElement("button");
        historyButton.type = "button";
        historyButton.textContent = "Ver reembolsos";
        historyButton.addEventListener("click", () =>
          verHistorialReembolsos(sale.id_venta)
        );
        actionCell.appendChild(historyButton);
      }
      if (
        puedeAnularVentas() &&
        sale.estado === "completada" &&
        totalReembolsado === 0
      ) {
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
      table.innerHTML = '<tr><td colspan="8">No hay ventas en esta página.</td></tr>';
    }
    document.getElementById("ventasPagina").textContent =
      `Página ${pageData.pagina} de ${pageData.totalPaginas}`;
    document.getElementById("ventasAnterior").disabled = pageData.pagina <= 1;
    document.getElementById("ventasSiguiente").disabled =
      pageData.pagina >= pageData.totalPaginas;
  } catch (error) {
    console.error("Error cargando ventas:", error);
    table.innerHTML = `<tr><td colspan="8">${error.message}</td></tr>`;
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
      nombre: `${product.nombre} - Color: ${product.color} - Talla: ${product.talla}`,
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

async function abrirDialogoReembolso(sale) {
  try {
    const data = await apiFetch(
      `/ventas/${sale.id_venta}/reembolsos/disponibles`
    );
    if (Number(data.venta.monto_disponible) <= 0) {
      throw new Error("Esta venta ya no tiene saldo disponible para reembolsar.");
    }

    ventaActivaReembolso = sale.id_venta;
    document.getElementById("reembolsoVentaInfo").textContent =
      `Venta #${sale.id_venta}. Saldo máximo: ` +
      formatearMonedaVenta(data.venta.monto_disponible);
    const amountInput = document.getElementById("reembolsoMonto");
    amountInput.max = data.venta.monto_disponible;
    amountInput.value = data.venta.monto_disponible;
    document.getElementById("reembolsoMetodo").value =
      ["Efectivo", "Tarjeta", "Transferencia"].includes(sale.modo_pago)
        ? sale.modo_pago
        : "Efectivo";
    document.getElementById("reembolsoMotivo").value = "";
    document.getElementById("confirmarPagoReembolso").checked = false;

    const itemsTable = document.getElementById("reembolsoItems");
    itemsTable.replaceChildren();
    data.items.forEach(item => {
      const row = itemsTable.insertRow();
      row.insertCell().textContent =
        `${item.nombre} - Color: ${item.color} - Talla: ${item.talla}`;
      row.insertCell().textContent = item.cantidad_vendida;
      row.insertCell().textContent = item.cantidad_devuelta;
      const quantityCell = row.insertCell();
      const quantityInput = document.createElement("input");
      quantityInput.type = "number";
      quantityInput.min = "0";
      quantityInput.max = String(item.cantidad_disponible);
      quantityInput.step = "1";
      quantityInput.value = "0";
      quantityInput.dataset.detalleVenta = String(item.id_detalle_venta);
      quantityInput.setAttribute(
        "aria-label",
        `Unidades devueltas de ${item.nombre}`
      );
      quantityCell.appendChild(quantityInput);
    });

    document.getElementById("reembolsoDialog").showModal();
  } catch (error) {
    alert(error.message);
  }
}

function cerrarDialogoReembolso() {
  document.getElementById("reembolsoDialog").close();
  ventaActivaReembolso = null;
}

async function guardarReembolso() {
  if (!ventaActivaReembolso) return;
  const amountInput = document.getElementById("reembolsoMonto");
  const reasonInput = document.getElementById("reembolsoMotivo");
  const amount = amountInput.value;
  const reason = reasonInput.value.trim();
  if (!amountInput.reportValidity() || !reasonInput.reportValidity()) return;
  const paymentConfirmed =
    document.getElementById("confirmarPagoReembolso").checked;
  if (!paymentConfirmed) {
    alert("Confirma que el dinero ya fue devuelto por fuera del sistema.");
    return;
  }

  const returnedItems = Array.from(
    document.querySelectorAll("#reembolsoItems input[data-detalle-venta]")
  ).map(input => ({
    id_detalle_venta: Number(input.dataset.detalleVenta),
    cantidad: Number(input.value)
  })).filter(item => item.cantidad > 0);
  const button = document.getElementById("btnGuardarReembolso");
  button.disabled = true;

  try {
    const result = await apiFetch(
      `/ventas/${ventaActivaReembolso}/reembolsos`,
      {
        method: "POST",
        body: JSON.stringify({
          monto: amount,
          metodo_pago: document.getElementById("reembolsoMetodo").value,
          motivo: reason,
          confirmado_externamente: paymentConfirmed,
          items: returnedItems
        })
      }
    );
    alert(result.mensaje);
    cerrarDialogoReembolso();
    await Promise.all([
      cargarVentas(),
      cargarProductosVenta(),
      actualizarAlertaStockTrasVenta()
    ]);
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
}

async function verHistorialReembolsos(saleId) {
  try {
    const data = await apiFetch(`/ventas/${saleId}/reembolsos`);
    const table = document.getElementById("historialReembolsos");
    const title = document.getElementById("historialReembolsosTitulo");
    title.textContent = `Reembolsos de la venta #${saleId}`;
    table.replaceChildren();
    data.items.forEach(refund => {
      const row = table.insertRow();
      [
        new Date(refund.fecha_reembolso).toLocaleString("es-CO"),
        formatearMonedaVenta(refund.monto),
        refund.metodo_pago,
        refund.motivo,
        refund.productos_devuelto || "Sin productos devueltos"
      ].forEach(value => {
        row.insertCell().textContent = value;
      });
    });
    document.getElementById("historialReembolsosDialog").showModal();
  } catch (error) {
    alert(error.message);
  }
}

function cerrarHistorialReembolsos() {
  document.getElementById("historialReembolsosDialog").close();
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
    "La anulación devuelve todos los productos al inventario, pero no registra " +
    "un reembolso de dinero. ¿Continuar?"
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

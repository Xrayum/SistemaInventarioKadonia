async function iniciarVentas() {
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
    const sales = await apiFetch("/ventas");
    table.replaceChildren();
    sales.forEach(sale => {
      const row = table.insertRow();
      [
        sale.id_venta,
        new Date(sale.fecha_venta).toLocaleString("es-CO"),
        sale.cliente,
        sale.productos || "",
        Number(sale.total).toLocaleString("es-CO", {
          style: "currency",
          currency: "COP"
        })
      ].forEach(value => {
        row.insertCell().textContent = value;
      });
    });
    if (sales.length === 0) {
      table.innerHTML = '<tr><td colspan="5">No hay ventas registradas.</td></tr>';
    }
  } catch (error) {
    console.error("Error cargando ventas:", error);
    table.innerHTML = `<tr><td colspan="5">${error.message}</td></tr>`;
  }
}

async function agregarVenta() {
  const id_producto = Number(document.getElementById("v_producto").value);
  const cantidad = Number(document.getElementById("v_cantidad").value);
  const id_cliente = document.getElementById("v_cliente").value;
  const modo_pago = document.getElementById("v_modo_pago").value;

  if (!id_producto || !Number.isInteger(cantidad) || cantidad <= 0) {
    alert("Selecciona un producto e ingresa una cantidad válida.");
    return;
  }

  try {
    const result = await apiFetch("/ventas", {
      method: "POST",
      body: JSON.stringify({
        id_cliente: id_cliente || null,
        modo_pago,
        items: [{ id_producto, cantidad }]
      })
    });
    alert(`${result.mensaje} Total: ${Number(result.total).toLocaleString("es-CO", {
      style: "currency",
      currency: "COP"
    })}`);
    document.getElementById("v_producto").value = "";
    document.getElementById("v_cantidad").value = "";
    await Promise.all([cargarProductosVenta(), cargarVentas()]);
    await actualizarAlertaStockTrasVenta();
  } catch (error) {
    alert(error.message);
  }
}

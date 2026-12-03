async function iniciarCompras() {
  await Promise.all([
    cargarProductosCompra(),
    cargarProveedoresCompra(),
    cargarCompras()
  ]);
}

async function cargarProveedoresCompra() {
  const selector = document.getElementById("c_proveedor");
  if (!selector) return;

  try {
    const suppliers = await apiFetch("/proveedores");
    selector.replaceChildren(new Option("Selecciona un proveedor", ""));
    suppliers.forEach(supplier => {
      selector.add(new Option(supplier.nombre, supplier.id_proveedor));
    });
    if (suppliers.length === 0) {
      selector.add(new Option("Primero registra un proveedor", ""));
    }
  } catch (error) {
    console.error("Error cargando proveedores:", error);
    selector.replaceChildren(new Option(error.message, ""));
  }
}

async function cargarProductosCompra() {
  const selector = document.getElementById("c_producto");
  if (!selector) return;

  try {
    const products = await apiFetch("/productos");
    selector.replaceChildren(new Option("Selecciona un producto", ""));
    products.forEach(product => {
      selector.add(new Option(
        `${product.nombre} - ${product.talla} (${product.codigo})`,
        product.id_producto
      ));
    });
  } catch (error) {
    console.error("Error cargando productos para compra:", error);
    selector.replaceChildren(new Option(error.message, ""));
  }
}

async function cargarCompras() {
  const table = document.getElementById("tablaCompras");
  if (!table) return;

  try {
    const purchases = await apiFetch("/compras");
    table.replaceChildren();
    purchases.forEach(purchase => {
      const row = table.insertRow();
      [
        purchase.id_compra,
        new Date(purchase.fecha_compra).toLocaleString("es-CO"),
        purchase.proveedor,
        purchase.productos || "",
        Number(purchase.total).toLocaleString("es-CO", {
          style: "currency",
          currency: "COP"
        })
      ].forEach(value => {
        row.insertCell().textContent = value;
      });
    });
    if (purchases.length === 0) {
      table.innerHTML = '<tr><td colspan="5">No hay compras registradas.</td></tr>';
    }
  } catch (error) {
    console.error("Error cargando compras:", error);
    table.innerHTML = `<tr><td colspan="5">${error.message}</td></tr>`;
  }
}

async function agregarCompra() {
  const id_producto = Number(document.getElementById("c_producto").value);
  const id_proveedor = Number(document.getElementById("c_proveedor").value);
  const cantidad = Number(document.getElementById("c_cantidad").value);

  if (!id_proveedor || !id_producto || !Number.isInteger(cantidad) || cantidad <= 0) {
    alert("Selecciona un proveedor, un producto e ingresa una cantidad válida.");
    return;
  }

  try {
    const result = await apiFetch("/compras", {
      method: "POST",
      body: JSON.stringify({
        id_proveedor,
        items: [{ id_producto, cantidad }]
      })
    });
    alert(`${result.mensaje} Total: ${Number(result.total).toLocaleString("es-CO", {
      style: "currency",
      currency: "COP"
    })}`);
    document.getElementById("c_producto").value = "";
    document.getElementById("c_proveedor").value = "";
    document.getElementById("c_cantidad").value = "";
    await cargarCompras();
  } catch (error) {
    alert(error.message);
  }
}


let inventario = [];

async function iniciarInventario() {
  const tabla = document.getElementById("tablaInventario");
  const mensaje = document.getElementById("mensajeInventario");
  const ajuste = document.getElementById("ajusteInventario");

  if (!tabla) return;
  if (ajuste) {
    ajuste.hidden = !["administrador", "supervisor"].includes(
      window.usuarioActual?.rol
    );
  }

  tabla.innerHTML =
    '<tr><td colspan="9">Cargando inventario...</td></tr>';

  if (mensaje) mensaje.textContent = "";

  try {
    const datos = await apiFetch("/inventario");

    if (!Array.isArray(datos)) {
      throw new Error("La API no devolvió una lista de productos.");
    }

    inventario = datos;
    renderInventario();

  } catch (error) {
    console.error("Error al cargar inventario:", error);

    tabla.innerHTML =
      '<tr><td colspan="9">No se pudo cargar el inventario. Verifica el backend.</td></tr>';

    if (mensaje) mensaje.textContent = error.message;
  }
}

function renderInventario() {
  const tabla = document.getElementById("tablaInventario");
  const mensaje = document.getElementById("mensajeInventario");
  const selectorAjuste = document.getElementById("ajusteProducto");

  if (!tabla) return;
  if (selectorAjuste) {
    const seleccionActual = selectorAjuste.value;
    selectorAjuste.replaceChildren(new Option("Selecciona un producto", ""));
    inventario.forEach(producto => {
      selectorAjuste.add(new Option(
        `${producto.nombre} - Color: ${producto.color} - Talla: ${producto.talla} (${producto.codigo})`,
        producto.id_producto
      ));
    });
    if (inventario.some(producto =>
      String(producto.id_producto) === seleccionActual
    )) {
      selectorAjuste.value = seleccionActual;
    }
  }

  const totalProductos = inventario.length;

  const totalUnidades = inventario.reduce(
    (total, producto) =>
      total + Number(producto.cantidad || 0),
    0
  );

  const productosStockBajo = inventario.filter(producto =>
    Number(producto.cantidad || 0) <=
    Number(producto.stock_minimo ?? 5)
  );
  mostrarAlertaStock(productosStockBajo);

  const totalProductosElemento =
    document.getElementById("totalProductos");

  const totalUnidadesElemento =
    document.getElementById("totalUnidades");

  const totalStockBajoElemento =
    document.getElementById("totalStockBajo");

  if (totalProductosElemento) {
    totalProductosElemento.textContent = totalProductos;
  }

  if (totalUnidadesElemento) {
    totalUnidadesElemento.textContent = totalUnidades;
  }

  if (totalStockBajoElemento) {
    totalStockBajoElemento.textContent =
      productosStockBajo.length;
  }

  if (inventario.length === 0) {
    tabla.innerHTML =
      '<tr><td colspan="9">No hay productos registrados.</td></tr>';
    return;
  }

  tabla.innerHTML = "";

  inventario.forEach(producto => {
    const cantidad = Number(producto.cantidad || 0);
    const minimo = Number(producto.stock_minimo ?? 5);
    const stockBajo = cantidad <= minimo;

    const fila = document.createElement("tr");

    if (stockBajo) fila.classList.add("stock-bajo");

    const valores = [
      producto.id_producto,
      producto.codigo,
      producto.nombre,
      producto.talla,
      producto.color,
      cantidad,
      minimo,
      `$${Number(producto.precio_venta || 0).toLocaleString("es-CO")}`,
      stockBajo ? "STOCK BAJO" : "Disponible"
    ];

    valores.forEach(valor => {
      const celda = document.createElement("td");
      celda.textContent = valor ?? "";
      fila.appendChild(celda);
    });

    tabla.appendChild(fila);
  });

  if (mensaje) {
    mensaje.textContent = productosStockBajo.length
      ? `Atención: ${productosStockBajo.length} producto(s) tienen stock bajo.`
      : "Inventario actualizado. No hay productos con stock bajo.";
  }
}

async function ajustarInventario() {
  const productoSeleccionado = document.getElementById("ajusteProducto").value;
  const cantidadIngresada = document.getElementById("ajusteCantidad").value;
  const id_producto = Number(productoSeleccionado);
  const cantidad = Number(cantidadIngresada);
  const motivo = document.getElementById("ajusteMotivo").value.trim();

  if (
    !productoSeleccionado ||
    !Number.isInteger(id_producto) ||
    id_producto <= 0 ||
    cantidadIngresada.trim() === "" ||
    !Number.isInteger(cantidad) ||
    cantidad < 0 ||
    motivo.length < 3
  ) {
    alert("Selecciona un producto, ingresa el conteo físico y explica el motivo.");
    return;
  }

  try {
    const result = await apiFetch("/inventario/ajustes", {
      method: "POST",
      body: JSON.stringify({ id_producto, cantidad, motivo })
    });
    alert(result.mensaje);
    document.getElementById("ajusteCantidad").value = "";
    document.getElementById("ajusteMotivo").value = "";
    await iniciarInventario();
  } catch (error) {
    alert(error.message);
  }
}

window.iniciarInventario = iniciarInventario;

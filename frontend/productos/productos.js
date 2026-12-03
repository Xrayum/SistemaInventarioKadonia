let productos = [];

function puedeAdministrarCatalogo() {
  return ["administrador", "supervisor"].includes(window.usuarioActual?.rol);
}

async function iniciarProductos() {
  const tabla = document.getElementById("tablaProductos");
  if (!tabla) return;

  const formulario = document.querySelector(".form");
  if (formulario) formulario.hidden = !puedeAdministrarCatalogo();
  tabla.innerHTML = '<tr><td colspan="8">Cargando productos...</td></tr>';

  try {
    const query = puedeAdministrarCatalogo() ? "?incluirInactivos=1" : "";
    const [datos, categorias] = await Promise.all([
      apiFetch(`/productos${query}`),
      apiFetch("/categorias")
    ]);
    productos = datos;
    renderCategorias(categorias);
    renderProductos();
  } catch (error) {
    console.error("Error al cargar productos:", error);
    tabla.innerHTML = `<tr><td colspan="8">${error.message}</td></tr>`;
  }
}

function renderCategorias(categorias) {
  const selector = document.getElementById("p_categoria");
  if (!selector) return;

  selector.replaceChildren(new Option("Selecciona una categoría", ""));
  categorias.forEach(categoria => {
    selector.add(new Option(categoria.nombre, categoria.id_categoria));
  });
}

function renderProductos(lista = productos) {
  const tabla = document.getElementById("tablaProductos");
  if (!tabla) return;

  if (lista.length === 0) {
    tabla.innerHTML = '<tr><td colspan="8">No hay productos registrados.</td></tr>';
    return;
  }

  tabla.replaceChildren();
  lista.forEach(producto => {
    const fila = tabla.insertRow();
    [
      producto.id_producto,
      producto.codigo,
      producto.nombre,
      producto.precio_venta,
      producto.cantidad,
      producto.talla,
      producto.estado ? "Activo" : "Inactivo"
    ].forEach(valor => {
      fila.insertCell().textContent = valor ?? "";
    });

    const accion = fila.insertCell();
    if (puedeAdministrarCatalogo()) {
      const boton = document.createElement("button");
      boton.type = "button";
      boton.textContent = producto.estado ? "Desactivar" : "Reactivar";
      boton.addEventListener("click", () => cambiarEstadoProducto(producto));
      accion.appendChild(boton);
    } else {
      accion.textContent = "—";
    }
  });
}

async function cambiarEstadoProducto(producto) {
  const nuevoEstado = producto.estado ? 0 : 1;
  const accion = nuevoEstado ? "reactivar" : "desactivar";
  const motivo = prompt(`Motivo para ${accion} el producto «${producto.nombre}»:`);
  if (motivo === null) return;
  if (motivo.trim().length < 3) {
    alert("Escribe un motivo de al menos 3 caracteres.");
    return;
  }
  if (!confirm(`¿Quieres ${accion} el producto «${producto.nombre}»?`)) return;

  try {
    const result = await apiFetch(`/productos/${producto.id_producto}/estado`, {
      method: "PATCH",
      body: JSON.stringify({ estado: nuevoEstado, motivo: motivo.trim() })
    });
    alert(result.mensaje);
    await iniciarProductos();
  } catch (error) {
    alert(error.message);
  }
}

function buscarProducto() {
  const campo = document.getElementById("buscarProducto");
  if (!campo) return;

  const texto = campo.value.trim().toLowerCase();
  const filtrados = productos.filter(producto =>
    [
      producto.codigo,
      producto.referencia,
      producto.nombre,
      producto.color,
      producto.talla
    ].some(valor => String(valor ?? "").toLowerCase().includes(texto))
  );
  renderProductos(filtrados);
}

async function guardarProducto() {
  const obtener = id =>
    document.getElementById(id)?.value.trim() ?? "";

  const datos = {
    codigo: obtener("p_codigo"),
    referencia: obtener("p_referencia"),
    nombre: obtener("p_nombre"),
    id_categoria: obtener("p_categoria"),
    talla: obtener("p_talla"),
    color: obtener("p_color"),
    precio_compra: obtener("p_compra"),
    precio_venta: obtener("p_precio"),
    cantidad: obtener("p_cantidad"),
    stock_minimo: obtener("p_stock_minimo") || "5"
  };

  if (
    !datos.codigo || !datos.referencia || !datos.nombre || !datos.id_categoria ||
    !datos.talla || !datos.color || datos.precio_compra === "" ||
    datos.precio_venta === "" || datos.cantidad === ""
  ) {
    alert("Completa todos los campos obligatorios.");
    return;
  }

  const button = document.querySelector(
    '.form button[onclick="guardarProducto()"]'
  );
  try {
    if (button) {
      button.disabled = true;
      button.textContent = "Guardando...";
    }
    const result = await apiFetch("/productos", {
      method: "POST",
      body: JSON.stringify(datos)
    });
    alert(result.mensaje);
    [
      "p_codigo", "p_referencia", "p_nombre", "p_categoria",
      "p_talla", "p_color", "p_compra", "p_precio", "p_cantidad"
    ].forEach(id => {
      const field = document.getElementById(id);
      if (field) field.value = "";
    });
    document.getElementById("p_stock_minimo").value = "5";
    document.getElementById("buscarProducto").value = "";
    await iniciarProductos();
  } catch (error) {
    alert(error.message);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Guardar";
    }
  }
}

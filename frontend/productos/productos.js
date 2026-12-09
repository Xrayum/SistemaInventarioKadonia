let productos = [];
let categorias = [];
let productoEnEdicion = null;
let categoriaEnEdicion = null;

function puedeAdministrarCatalogo() {
  return ["administrador", "supervisor"].includes(window.usuarioActual?.rol);
}

function restablecerControles(formulario) {
  if (!formulario) return;

  formulario.querySelectorAll("input, select, textarea").forEach(control => {
    if (control instanceof HTMLSelectElement) {
      let hasDefaultSelection = false;
      Array.from(control.options).forEach(option => {
        option.selected = option.defaultSelected;
        if (option.defaultSelected) hasDefaultSelection = true;
      });
      if (!hasDefaultSelection && !control.multiple) control.selectedIndex = 0;
    } else if (control.type === "checkbox" || control.type === "radio") {
      control.checked = control.defaultChecked;
    } else {
      control.value = control.defaultValue;
    }
  });
}

async function iniciarProductos() {
  const tabla = document.getElementById("tablaProductos");
  if (!tabla) return;

  productoEnEdicion = null;
  categoriaEnEdicion = null;
  const formulario = document.querySelector(".form");
  const panelCategorias = document.getElementById("administrarCategorias");
  if (formulario) formulario.hidden = !puedeAdministrarCatalogo();
  if (panelCategorias) panelCategorias.hidden = !puedeAdministrarCatalogo();
  tabla.innerHTML = '<tr><td colspan="9">Cargando productos...</td></tr>';

  try {
    const query = puedeAdministrarCatalogo() ? "?incluirInactivos=1" : "";
    const categoryQuery = puedeAdministrarCatalogo()
      ? "?incluirInactivos=1"
      : "";
    const [datos, categoriasCargadas] = await Promise.all([
      apiFetch(`/productos${query}`),
      apiFetch(`/categorias${categoryQuery}`)
    ]);
    if (!Array.isArray(datos) || !Array.isArray(categoriasCargadas)) {
      throw new Error("La API devolvió datos de catálogo inválidos.");
    }
    productos = datos;
    categorias = categoriasCargadas;
    renderCategorias(categorias);
    renderProductos();
  } catch (error) {
    console.error("Error al cargar productos:", error);
    tabla.innerHTML = `<tr><td colspan="9">${error.message}</td></tr>`;
  }
}

function renderCategorias(listaCategorias) {
  const selector = document.getElementById("p_categoria");
  if (selector) {
    selector.replaceChildren(new Option("Selecciona una categoría", ""));
    listaCategorias
      .filter(categoria => Number(categoria.estado) === 1)
      .forEach(categoria => {
        selector.add(new Option(categoria.nombre, categoria.id_categoria));
      });
  }
  renderTablaCategorias();
}

function renderTablaCategorias() {
  const table = document.getElementById("tablaCategorias");
  if (!table) return;
  table.replaceChildren();

  if (categorias.length === 0) {
    table.innerHTML = '<tr><td colspan="4">No hay categorías registradas.</td></tr>';
    return;
  }

  categorias.forEach(category => {
    const row = table.insertRow();
    [
      category.nombre,
      category.descripcion || "",
      Number(category.estado) ? "Activa" : "Inactiva"
    ].forEach(value => {
      row.insertCell().textContent = value;
    });

    const actions = row.insertCell();
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "Editar";
    editButton.addEventListener("click", () => editarCategoria(category));
    actions.appendChild(editButton);

    const stateButton = document.createElement("button");
    stateButton.type = "button";
    stateButton.textContent = Number(category.estado) ? "Desactivar" : "Reactivar";
    stateButton.addEventListener("click", () => cambiarEstadoCategoria(category));
    actions.appendChild(stateButton);

    if (window.esAdministrador?.()) {
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.textContent = "Eliminar definitivamente";
      deleteButton.addEventListener("click", () =>
        eliminarCategoriaDefinitivamente(category)
      );
      actions.appendChild(deleteButton);
    }
  });
}

function renderProductos(lista = productos) {
  const tabla = document.getElementById("tablaProductos");
  if (!tabla) return;

  if (lista.length === 0) {
    tabla.innerHTML = '<tr><td colspan="9">No hay productos registrados.</td></tr>';
    return;
  }

  tabla.replaceChildren();
  lista.forEach(producto => {
    const fila = tabla.insertRow();
    [
      producto.id_producto,
      producto.codigo,
      producto.nombre,
      Number(producto.precio_venta).toLocaleString("es-CO", {
        style: "currency",
        currency: "COP"
      }),
      producto.cantidad,
      producto.talla,
      producto.color,
      Number(producto.estado) ? "Activo" : "Inactivo"
    ].forEach(valor => {
      fila.insertCell().textContent = valor ?? "";
    });

    const accion = fila.insertCell();
    if (puedeAdministrarCatalogo()) {
      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.textContent = "Editar";
      editButton.addEventListener("click", () => editarProducto(producto));
      accion.appendChild(editButton);

      const stateButton = document.createElement("button");
      stateButton.type = "button";
      stateButton.textContent = Number(producto.estado) ? "Desactivar" : "Reactivar";
      stateButton.addEventListener("click", () => cambiarEstadoProducto(producto));
      accion.appendChild(stateButton);

      if (window.esAdministrador?.()) {
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "Eliminar definitivamente";
        deleteButton.addEventListener("click", () =>
          eliminarProductoDefinitivamente(producto)
        );
        accion.appendChild(deleteButton);
      }
    } else {
      accion.textContent = "—";
    }
  });
}

function editarProducto(producto) {
  productoEnEdicion = producto;
  document.getElementById("p_codigo").value = producto.codigo;
  document.getElementById("p_referencia").value = producto.referencia;
  document.getElementById("p_nombre").value = producto.nombre;
  document.getElementById("p_talla").value = producto.talla;
  document.getElementById("p_color").value = producto.color;
  document.getElementById("p_compra").value = producto.precio_compra;
  document.getElementById("p_precio").value = producto.precio_venta;
  document.getElementById("p_stock_minimo").value = producto.stock_minimo;

  const selectorCategoria = document.getElementById("p_categoria");
  selectorCategoria
    .querySelectorAll("[data-inactive-category]")
    .forEach(option => option.remove());
  const categoria = categorias.find(item =>
    Number(item.id_categoria) === Number(producto.id_categoria)
  );
  if (categoria && Number(categoria.estado) !== 1) {
    const option = new Option(
      `${categoria.nombre} (inactiva)`,
      categoria.id_categoria
    );
    option.dataset.inactiveCategory = "true";
    selectorCategoria.add(option);
  }
  selectorCategoria.value = producto.id_categoria;

  const cantidad = document.getElementById("p_cantidad");
  cantidad.value = "";
  cantidad.disabled = true;
  cantidad.required = false;
  cantidad.placeholder = "El stock se ajusta en Inventario";

  const motivo = document.getElementById("p_motivo");
  document.getElementById("p_motivoField").hidden = false;
  motivo.required = true;
  document.querySelector('.form button[onclick="guardarProducto()"]').textContent =
    "Actualizar producto";
  document.getElementById("cancelarEdicionProducto").hidden = false;
}

function cancelarEdicionProducto() {
  productoEnEdicion = null;
  const form = document.querySelector(".form");
  restablecerControles(form);
  const cantidad = document.getElementById("p_cantidad");
  if (cantidad) {
    cantidad.disabled = false;
    cantidad.required = true;
    cantidad.placeholder = "Cantidad";
  }
  const motivo = document.getElementById("p_motivo");
  if (motivo) {
    document.getElementById("p_motivoField").hidden = true;
    motivo.required = false;
  }
  const saveButton = document.querySelector(
    '.form button[onclick="guardarProducto()"]'
  );
  if (saveButton) saveButton.textContent = "Guardar";
  const selectorCategoria = document.getElementById("p_categoria");
  if (selectorCategoria) {
    selectorCategoria
      .querySelectorAll("[data-inactive-category]")
      .forEach(option => option.remove());
  }
  const cancelButton = document.getElementById("cancelarEdicionProducto");
  if (cancelButton) cancelButton.hidden = true;
}

async function cambiarEstadoProducto(producto) {
  const nuevoEstado = Number(producto.estado) ? 0 : 1;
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

async function eliminarProductoDefinitivamente(producto) {
  try {
    const result = await window.confirmarEliminacionDefinitiva(
      `/productos/${producto.id_producto}`,
      `el producto «${producto.nombre}»`
    );
    if (!result) return;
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
    stock_minimo: obtener("p_stock_minimo") || "5",
    motivo: obtener("p_motivo")
  };
  const camposInvalidos =
    !datos.codigo || !datos.referencia || !datos.nombre || !datos.id_categoria ||
    !datos.talla || !datos.color || datos.precio_compra === "" ||
    datos.precio_venta === "" ||
    (!productoEnEdicion && datos.cantidad === "") ||
    (productoEnEdicion && datos.motivo.length < 3);

  if (camposInvalidos) {
    alert("Completa los campos obligatorios y el motivo de actualización.");
    return;
  }

  const precioCompra = Number(datos.precio_compra);
  const precioVenta = Number(datos.precio_venta);
  if (
    Number.isFinite(precioCompra) &&
    Number.isFinite(precioVenta) &&
    precioVenta <= precioCompra
  ) {
    alert("El precio de venta debe ser mayor que el precio de compra.");
    document.getElementById("p_precio").focus();
    return;
  }

  const button = document.querySelector(
    '.form button[onclick="guardarProducto()"]'
  );
  if (button) {
    button.disabled = true;
    button.textContent = productoEnEdicion ? "Actualizando..." : "Guardando...";
  }
  try {
    const result = await apiFetch(
      productoEnEdicion
        ? `/productos/${productoEnEdicion.id_producto}`
        : "/productos",
      {
        method: productoEnEdicion ? "PUT" : "POST",
        body: JSON.stringify(productoEnEdicion
          ? {
            codigo: datos.codigo,
            referencia: datos.referencia,
            nombre: datos.nombre,
            id_categoria: datos.id_categoria,
            talla: datos.talla,
            color: datos.color,
            precio_compra: datos.precio_compra,
            precio_venta: datos.precio_venta,
            stock_minimo: datos.stock_minimo,
            motivo: datos.motivo
          }
          : datos)
      }
    );
    alert(result.mensaje);
    cancelarEdicionProducto();
    document.getElementById("buscarProducto").value = "";
    await iniciarProductos();
  } catch (error) {
    alert(error.message);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = productoEnEdicion ? "Actualizar producto" : "Guardar";
    }
  }
}

function editarCategoria(category) {
  categoriaEnEdicion = category;
  document.getElementById("nombreCategoria").value = category.nombre;
  document.getElementById("descripcionCategoria").value =
    category.descripcion || "";
  document.getElementById("motivoCategoriaField").hidden = false;
  document.getElementById("guardarCategoria").textContent =
    "Actualizar categoría";
  document.getElementById("cancelarEdicionCategoria").hidden = false;
}

function cancelarEdicionCategoria() {
  categoriaEnEdicion = null;
  const form = document.querySelector(".category-form");
  restablecerControles(form);
  const reason = document.getElementById("motivoCategoria");
  if (reason) document.getElementById("motivoCategoriaField").hidden = true;
  const saveButton = document.getElementById("guardarCategoria");
  if (saveButton) saveButton.textContent = "Crear categoría";
  const cancelButton = document.getElementById("cancelarEdicionCategoria");
  if (cancelButton) cancelButton.hidden = true;
}

async function guardarCategoria() {
  const nombre = document.getElementById("nombreCategoria").value.trim();
  const descripcion =
    document.getElementById("descripcionCategoria").value.trim();
  const motivo = document.getElementById("motivoCategoria").value.trim();
  if (
    !nombre ||
    nombre.length > 100 ||
    descripcion.length > 255 ||
    (categoriaEnEdicion && motivo.length < 3)
  ) {
    alert("Completa un nombre válido y el motivo para actualizar la categoría.");
    return;
  }

  const button = document.getElementById("guardarCategoria");
  button.disabled = true;
  try {
    const result = await apiFetch(
      categoriaEnEdicion
        ? `/categorias/${categoriaEnEdicion.id_categoria}`
        : "/categorias",
      {
        method: categoriaEnEdicion ? "PUT" : "POST",
        body: JSON.stringify(categoriaEnEdicion
          ? { nombre, descripcion, motivo }
          : { nombre, descripcion })
      }
    );
    alert(result.mensaje);
    cancelarEdicionCategoria();
    await iniciarProductos();
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
}

async function cambiarEstadoCategoria(category) {
  const nuevoEstado = Number(category.estado) ? 0 : 1;
  const accion = nuevoEstado ? "reactivar" : "desactivar";
  const motivo = prompt(`Motivo para ${accion} la categoría «${category.nombre}»:`);
  if (motivo === null) return;
  if (motivo.trim().length < 3) {
    alert("Escribe un motivo de al menos 3 caracteres.");
    return;
  }
  if (!confirm(`¿Quieres ${accion} la categoría «${category.nombre}»?`)) return;

  try {
    const result = await apiFetch(
      `/categorias/${category.id_categoria}/estado`,
      {
        method: "PATCH",
        body: JSON.stringify({ estado: nuevoEstado, motivo: motivo.trim() })
      }
    );
    alert(result.mensaje);
    await iniciarProductos();
  } catch (error) {
    alert(error.message);
  }
}

async function eliminarCategoriaDefinitivamente(category) {
  try {
    const result = await window.confirmarEliminacionDefinitiva(
      `/categorias/${category.id_categoria}`,
      `la categoría «${category.nombre}»`
    );
    if (!result) return;
    alert(result.mensaje);
    await iniciarProductos();
  } catch (error) {
    alert(error.message);
  }
}

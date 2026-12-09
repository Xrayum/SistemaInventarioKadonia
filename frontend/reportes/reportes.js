function iniciarReportes() {
  const typeSelector = document.getElementById("tipoReporte");
  if (!typeSelector) return;

  typeSelector.addEventListener("change", actualizarFiltrosReporte);
  actualizarFiltrosReporte();
  cargarAuditoria();
  const container = document.getElementById("reporte");
  if (container) {
    container.textContent = "Selecciona un tipo y genera el reporte.";
  }
}

async function actualizarFiltrosReporte() {
  const typeSelector = document.getElementById("tipoReporte");
  const period = document.getElementById("periodoReporte");
  const supplierFilter = document.getElementById("filtroProveedorReporte");
  const supplierSelector = document.getElementById("proveedorReporte");
  if (!typeSelector || !period || !supplierFilter || !supplierSelector) return;

  const isInventory = typeSelector.value === "inventario";
  const isPurchases = typeSelector.value === "compras";
  period.hidden = isInventory;
  supplierFilter.hidden = !isPurchases;
  if (isInventory) {
    document.getElementById("desdeReporte").value = "";
    document.getElementById("hastaReporte").value = "";
  }
  if (isPurchases) {
    await cargarProveedoresReporte();
  } else {
    supplierSelector.value = "";
  }
}

async function cargarProveedoresReporte() {
  const selector = document.getElementById("proveedorReporte");
  const status = document.getElementById("estadoProveedoresReporte");
  if (!selector || !status) return;

  selector.disabled = true;
  status.textContent = "Cargando proveedores...";
  let loaded = false;
  try {
    const suppliers = await apiFetch("/proveedores?incluirInactivos=1");
    if (!Array.isArray(suppliers)) {
      throw new Error("La API no devolvió una lista de proveedores válida.");
    }
    selector.replaceChildren(
      new Option("Todos los proveedores", ""),
      new Option("Sin proveedor", "sin_proveedor")
    );
    suppliers.forEach(supplier => {
      selector.add(new Option(supplier.nombre, supplier.id_proveedor));
    });
    loaded = true;
    status.textContent = "";
  } catch (error) {
    console.error("Error cargando proveedores para reportes:", error);
    status.textContent = `No se pudieron cargar los proveedores: ${error.message}`;
  } finally {
    selector.disabled = !loaded;
  }
}

function obtenerConsultaReporte() {
  const params = new URLSearchParams();
  const type = document.getElementById("tipoReporte").value;
  params.set("tipo", type);
  const supplier = document.getElementById("proveedorReporte").value;
  if (type === "compras" && supplier) params.set("proveedor", supplier);
  const from = document.getElementById("desdeReporte").value;
  const to = document.getElementById("hastaReporte").value;
  if (from) params.set("desde", from);
  if (to) params.set("hasta", to);
  return params.toString();
}

function agregarCelda(row, value, heading = false) {
  const cell = document.createElement(heading ? "th" : "td");
  cell.textContent = value ?? "";
  row.appendChild(cell);
}

function agregarTabla(container, headings, rows) {
  const table = document.createElement("table");
  const head = table.createTHead().insertRow();
  headings.forEach(heading => agregarCelda(head, heading, true));

  const body = table.createTBody();
  if (!rows.length) {
    const row = body.insertRow();
    agregarCelda(row, "No hay registros para mostrar.");
    const emptyCell = row.firstElementChild;
    emptyCell.colSpan = headings.length;
  } else {
    rows.forEach(values => {
      const row = body.insertRow();
      values.forEach(value => agregarCelda(row, value));
    });
  }
  container.appendChild(table);
}

function formatReportMoney(value) {
  return Number(value).toLocaleString("es-CO", {
    style: "currency",
    currency: "COP"
  });
}

function renderReport(report) {
  const container = document.getElementById("reporte");
  if (!container) return;
  container.replaceChildren();

  const heading = document.createElement("h3");
  heading.textContent = report.titulo;
  container.appendChild(heading);

  const metadata = document.createElement("p");
  const generatedAt = new Date(report.generadoEn).toLocaleString("es-CO");
  const period = report.desde && report.hasta
    ? `Periodo: ${report.desde} a ${report.hasta}`
    : report.desde
      ? `Desde: ${report.desde}`
      : report.hasta
        ? `Hasta: ${report.hasta}`
        : "Periodo: todo el historial disponible";
  const supplierFilter = report.tipo === "compras"
    ? ` Proveedor: ${report.filtroProveedor}.`
    : "";
  metadata.textContent =
    `Generado por ${report.generadoPor} el ${generatedAt}. ${period}.${supplierFilter}`;
  container.appendChild(metadata);

  if (report.tipo === "resumen") {
    const summary = report.resumen;
    const list = document.createElement("ul");
    [
      `Ventas: ${summary.ventas.cantidad}`,
      `Ventas brutas: ${formatReportMoney(summary.ventas.total)}`,
      `Reembolsos: ${formatReportMoney(summary.ventas.reembolsos)}`,
      `Ventas netas: ${formatReportMoney(summary.ventas.neto)}`,
      `Compras: ${summary.compras.cantidad} (${formatReportMoney(summary.compras.total)})`,
      `Productos activos: ${summary.productos.cantidad}`,
      `Unidades en inventario: ${summary.productos.unidades}`
    ].forEach(text => {
      const item = document.createElement("li");
      item.textContent = text;
      list.appendChild(item);
    });
    container.appendChild(list);

    const lowStockHeading = document.createElement("h4");
    lowStockHeading.textContent = "Productos con stock bajo";
    container.appendChild(lowStockHeading);
    agregarTabla(container,
      ["Producto", "Referencia", "Color", "Talla", "Unidades", "Mínimo"],
      report.productosStockBajo.map(product => [
        product.nombre,
        product.referencia,
        product.color,
        product.talla,
        product.cantidad,
        product.stock_minimo
      ])
    );
    const purchasesHeading = document.createElement("h4");
    purchasesHeading.textContent = "Compras recientes (máx. 20)";
    container.appendChild(purchasesHeading);
    agregarTabla(container,
      ["Compra", "Fecha", "Proveedor", "Responsable", "Productos", "Total"],
      report.ultimasCompras.map(purchase => [
        purchase.id_compra,
        new Date(purchase.fecha_compra).toLocaleString("es-CO"),
        purchase.proveedor,
        purchase.responsable,
        purchase.productos,
        formatReportMoney(purchase.total)
      ])
    );
    const salesHeading = document.createElement("h4");
    salesHeading.textContent = "Últimas ventas";
    container.appendChild(salesHeading);
    renderSalesTable(container, report.registros);
  } else if (report.tipo === "ventas") {
    renderSalesTable(container, report.registros);
  } else if (report.tipo === "compras") {
    agregarTabla(container,
      ["Compra", "Fecha", "Responsable", "Proveedor", "Productos", "Total"],
      report.registros.map(purchase => [
        purchase.id_compra,
        new Date(purchase.fecha_compra).toLocaleString("es-CO"),
        purchase.responsable,
        purchase.proveedor,
        purchase.productos,
        formatReportMoney(purchase.total)
      ])
    );
  } else {
    agregarTabla(container,
      ["Producto", "Referencia", "Color", "Talla", "Categoría", "Unidades", "Mínimo", "Estado"],
      report.registros.map(product => [
        product.nombre,
        product.referencia,
        product.color,
        product.talla,
        product.categoria,
        product.cantidad,
        product.stock_minimo,
        Number(product.cantidad) <= Number(product.stock_minimo)
          ? "Stock bajo"
          : "Disponible"
      ])
    );
  }
}

function renderSalesTable(container, sales) {
  agregarTabla(container,
    ["Venta", "Fecha", "Vendedor", "Cliente", "Productos", "Pago", "Bruto", "Reembolsado", "Neto"],
    sales.map(sale => [
      sale.id_venta,
      new Date(sale.fecha_venta).toLocaleString("es-CO"),
      sale.vendedor,
      sale.cliente,
      sale.productos,
      sale.modo_pago,
      formatReportMoney(sale.total),
      formatReportMoney(sale.monto_reembolsado),
      formatReportMoney(sale.total_neto)
    ])
  );
}

async function generar() {
  const container = document.getElementById("reporte");
  const button = document.getElementById("generarReporte");
  if (!container) return;

  container.textContent = "Generando reporte...";
  if (button) button.disabled = true;
  try {
    const report = await apiFetch(`/reportes?${obtenerConsultaReporte()}`);
    renderReport(report);
  } catch (error) {
    console.error("Error generando reporte:", error);
    container.textContent = error.message;
  } finally {
    if (button) button.disabled = false;
  }
}

async function descargarReportePDF() {
  const button = document.getElementById("descargarReportePdf");
  if (button) button.disabled = true;

  try {
    await apiDownload(
      `/reportes/pdf?${obtenerConsultaReporte()}`,
      `reporte-${document.getElementById("tipoReporte").value}.pdf`
    );
  } catch (error) {
    alert(error.message);
  } finally {
    if (button) button.disabled = false;
  }
}

function formatearDetallesAuditoria(detalles) {
  if (!detalles) return "Sin detalles";

  let valores = detalles;
  if (typeof detalles === "string") {
    try {
      valores = JSON.parse(detalles);
    } catch (error) {
      return detalles;
    }
  }
  if (!valores || typeof valores !== "object" || Array.isArray(valores)) {
    return String(valores);
  }

  const etiquetas = {
    total: "Total",
    productos: "Productos en la operación",
    cantidad: "Cantidad",
    idVenta: "Venta",
    idCompra: "Compra",
    codigo: "Código",
    nombre: "Nombre",
    inventarioInicial: "Inventario inicial",
    rol: "Rol"
  };
  return Object.entries(valores).map(([clave, valor]) => {
    const etiqueta = etiquetas[clave] ||
      clave.replace(/([A-Z])/g, " $1").replace(/^./, letra => letra.toUpperCase());
    if (clave === "total") {
      return `${etiqueta}: ${formatReportMoney(valor)}`;
    }
    if (clave === "cantidad" || clave === "inventarioInicial") {
      return `${etiqueta}: ${valor} unidades`;
    }
    if (clave === "idVenta" || clave === "idCompra") {
      return `${etiqueta} #${valor}`;
    }
    return `${etiqueta}: ${String(valor)}`;
  }).join(" · ");
}

async function cargarAuditoria() {
  const container = document.getElementById("historialAuditoria");
  if (!container) return;
  container.textContent = "Cargando historial...";
  try {
    const events = await apiFetch("/configuracion/auditoria?limite=100");
    container.replaceChildren();
    agregarTabla(container,
      ["Fecha", "Usuario", "Acción", "Entidad", "ID", "Motivo", "Detalles"],
      events.map(event => [
        new Date(event.fecha_evento).toLocaleString("es-CO"),
        event.usuario,
        event.accion,
        event.entidad,
        event.entidad_id,
        event.motivo,
        formatearDetallesAuditoria(event.detalles)
      ])
    );
  } catch (error) {
    container.textContent = `No se pudo cargar el historial: ${error.message}`;
  }
}

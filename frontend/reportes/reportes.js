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

function actualizarFiltrosReporte() {
  const typeSelector = document.getElementById("tipoReporte");
  const period = document.getElementById("periodoReporte");
  if (!typeSelector || !period) return;

  const isInventory = typeSelector.value === "inventario";
  period.hidden = isInventory;
  if (isInventory) {
    document.getElementById("desdeReporte").value = "";
    document.getElementById("hastaReporte").value = "";
  }
}

function obtenerConsultaReporte() {
  const params = new URLSearchParams();
  params.set("tipo", document.getElementById("tipoReporte").value);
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
  metadata.textContent = `Generado por ${report.generadoPor} el ${generatedAt}. ${period}`;
  container.appendChild(metadata);

  if (report.tipo === "resumen") {
    const summary = report.resumen;
    const list = document.createElement("ul");
    [
      `Ventas: ${summary.ventas.cantidad} (${formatReportMoney(summary.ventas.total)})`,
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
      ["Producto", "Referencia", "Unidades", "Mínimo"],
      report.productosStockBajo.map(product => [
        product.nombre,
        product.referencia,
        product.cantidad,
        product.stock_minimo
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
      ["Producto", "Referencia", "Categoría", "Unidades", "Mínimo", "Estado"],
      report.registros.map(product => [
        product.nombre,
        product.referencia,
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
    ["Venta", "Fecha", "Vendedor", "Cliente", "Productos", "Pago", "Total"],
    sales.map(sale => [
      sale.id_venta,
      new Date(sale.fecha_venta).toLocaleString("es-CO"),
      sale.vendedor,
      sale.cliente,
      sale.productos,
      sale.modo_pago,
      formatReportMoney(sale.total)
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

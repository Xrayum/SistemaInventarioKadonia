let paginaComprobantes = 1;
const comprobantesPorPagina = 20;

async function iniciarFacturacion() {
  paginaComprobantes = 1;
  document.getElementById("comprobantesAnterior").onclick = async () => {
    if (paginaComprobantes > 1) {
      paginaComprobantes -= 1;
      await cargarComprobantes();
    }
  };
  document.getElementById("comprobantesSiguiente").onclick = async () => {
    paginaComprobantes += 1;
    await cargarComprobantes();
  };
  await cargarComprobantes();
}

function formatComprobanteMoney(value) {
  return Number(value).toLocaleString("es-CO", {
    style: "currency",
    currency: "COP"
  });
}

async function cargarComprobantes() {
  const table = document.getElementById("tablaComprobantes");
  const status = document.getElementById("estadoComprobantes");
  if (!table || !status) return;

  table.replaceChildren();
  const loadingRow = table.insertRow();
  const loadingCell = loadingRow.insertCell();
  loadingCell.colSpan = 7;
  loadingCell.textContent = "Cargando comprobantes...";
  status.textContent = "Consultando ventas completadas...";

  try {
    const pageData = await apiFetch(
      `/ventas/comprobantes?page=${paginaComprobantes}&limite=${comprobantesPorPagina}`
    );
    if (!Array.isArray(pageData.items)) {
      throw new Error("La API devolvió una lista de comprobantes inválida.");
    }
    paginaComprobantes = pageData.pagina;
    table.replaceChildren();

    pageData.items.forEach(sale => {
      const row = table.insertRow();
      [
        `#${sale.id_venta}`,
        new Date(sale.fecha_venta).toLocaleString("es-CO"),
        sale.cliente,
        sale.productos || "Sin detalle",
        sale.modo_pago || "—",
        formatComprobanteMoney(sale.total)
      ].forEach(value => {
        row.insertCell().textContent = value;
      });

      const actionCell = row.insertCell();
      const downloadButton = document.createElement("button");
      downloadButton.type = "button";
      downloadButton.textContent = "Descargar PDF";
      downloadButton.addEventListener("click", () =>
        descargarComprobante(sale.id_venta, downloadButton)
      );
      actionCell.appendChild(downloadButton);
    });

    if (pageData.items.length === 0) {
      const row = table.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 7;
      cell.textContent = "Aún no hay ventas completadas para emitir comprobantes.";
    }
    status.textContent = `${pageData.total} comprobantes internos`;
    document.getElementById("comprobantesPagina").textContent =
      `Página ${pageData.pagina} de ${pageData.totalPaginas}`;
    document.getElementById("comprobantesAnterior").disabled =
      pageData.pagina <= 1;
    document.getElementById("comprobantesSiguiente").disabled =
      pageData.pagina >= pageData.totalPaginas;
  } catch (error) {
    console.error("Error cargando comprobantes:", error);
    table.replaceChildren();
    const row = table.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 7;
    cell.textContent = `No se pudieron cargar los comprobantes: ${error.message}`;
    status.textContent = "Error al consultar los comprobantes.";
    document.getElementById("comprobantesAnterior").disabled = true;
    document.getElementById("comprobantesSiguiente").disabled = true;
  }
}

async function descargarComprobante(idVenta, button) {
  button.disabled = true;
  try {
    await apiDownload(
      `/ventas/${idVenta}/comprobante.pdf`,
      `comprobante-venta-${idVenta}.pdf`
    );
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
}

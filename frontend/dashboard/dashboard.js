let ventasChart;
let categoriasChart;

async function iniciarDashboard() {
  try {
    const data = await apiFetch("/reportes/dashboard");
    const purchasesCard = document.getElementById("comprasHoyCard");
    if (purchasesCard && data.comprasHoy === null) {
      purchasesCard.hidden = true;
    }
    document.getElementById("total-productos").textContent = data.productos;
    document.getElementById("ventas-hoy").textContent = data.ventasHoy;
    const purchasesToday = document.getElementById("compras-hoy");
    if (purchasesToday && data.comprasHoy !== null) {
      purchasesToday.textContent = data.comprasHoy;
    }
    document.getElementById("stock-bajo").textContent = data.stockBajo;

    const stockList = document.getElementById("lista-stock");
    if (stockList) {
      stockList.replaceChildren();
      data.productosStockBajo.forEach(product => {
        const item = document.createElement("li");
        item.textContent = `${product.referencia} (${product.cantidad})`;
        stockList.appendChild(item);
      });
    }
    mostrarAlertaStock(data.productosStockBajo, data.stockBajo);

    const salesTable = document.getElementById("tabla-ventas");
    if (salesTable) {
      salesTable.replaceChildren();
      data.ultimasVentas.forEach(sale => {
        const row = salesTable.insertRow();
        [
          sale.id_venta,
          sale.cliente,
          sale.productos || "",
          formatearMoneda(sale.total)
        ].forEach(value => {
          row.insertCell().textContent = value;
        });
      });
    }

    renderDashboardCharts(data);
  } catch (error) {
    console.error("Error cargando dashboard:", error);
    const stockList = document.getElementById("lista-stock");
    if (stockList) stockList.textContent = error.message;
  }
}

function renderDashboardCharts(data) {
  const salesCanvas = document.getElementById("lineChart");
  const categoriesCanvas = document.getElementById("pieChart");
  if (!salesCanvas || !categoriesCanvas || typeof Chart === "undefined") return;

  Chart.defaults.color = document.documentElement.dataset.tema === "oscuro"
    ? "#e2e8f0"
    : "#666666";

  if (ventasChart) ventasChart.destroy();
  if (categoriasChart) categoriasChart.destroy();

  ventasChart = new Chart(salesCanvas, {
    type: "line",
    data: {
      labels: data.ventasSemana.map(row =>
        new Date(row.fecha).toLocaleDateString("es-CO", {
          weekday: "short",
          timeZone: "UTC"
        })
      ),
      datasets: [{
        label: "Ventas",
        data: data.ventasSemana.map(row => Number(row.total)),
        borderWidth: 2
      }]
    }
  });

  categoriasChart = new Chart(categoriesCanvas, {
    type: "doughnut",
    data: {
      labels: data.productosPorCategoria.map(row => row.nombre),
      datasets: [{
        data: data.productosPorCategoria.map(row => Number(row.total))
      }]
    }
  });
}

function formatearMoneda(value) {
  return Number(value).toLocaleString("es-CO", {
    style: "currency",
    currency: "COP"
  });
}

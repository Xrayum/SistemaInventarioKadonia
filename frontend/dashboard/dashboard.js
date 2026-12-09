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
    const lowStockSection = document.getElementById("stock-bajo-section");
    if (lowStockSection) {
      lowStockSection.hidden = data.productosStockBajo.length === 0;
    }
    if (stockList) {
      stockList.replaceChildren();
      data.productosStockBajo.forEach(product => {
        const item = document.createElement("li");
        item.textContent = [
          product.nombre || product.referencia,
          product.color ? `Color: ${product.color}` : "",
          product.talla ? `Talla: ${product.talla}` : "",
          `Stock: ${product.cantidad}`
        ].filter(Boolean).join(" - ");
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
          formatearMoneda(sale.total),
          formatearMoneda(sale.monto_reembolsado),
          formatearMoneda(sale.total_neto)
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

  const isDark = document.documentElement.dataset.tema === "oscuro";
  Chart.defaults.color = isDark
    ? "#edf2f7"
    : "#666666";
  Chart.defaults.borderColor = isDark ? "#30465d" : "#e2e8f0";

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
        borderColor: isDark ? "#d3aa55" : "#173f70",
        pointBackgroundColor: isDark ? "#e3bd6c" : "#c79a3b",
        pointBorderColor: isDark ? "#10243a" : "#ffffff",
        borderWidth: 2,
        tension: 0.25
      }]
    }
  });

  categoriasChart = new Chart(categoriesCanvas, {
    type: "doughnut",
    data: {
      labels: data.productosPorCategoria.map(row => row.nombre),
      datasets: [{
        data: data.productosPorCategoria.map(row => Number(row.total)),
        backgroundColor: isDark
          ? ["#d3aa55", "#416a8b", "#7a9bba", "#51637a", "#b7c4d1", "#8e6b25"]
          : ["#173f70", "#c79a3b", "#416a8b", "#7a9bba", "#9aa9b8", "#8e6b25"],
        borderColor: isDark ? "#10243a" : "#ffffff",
        borderWidth: 2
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

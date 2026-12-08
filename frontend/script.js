const menuItems = document.querySelectorAll(".sidebar [data-page]");
const contenido = document.getElementById("contenido-principal");
const titulo = document.getElementById("titulo-pagina");
const dashboardLogo = document.getElementById("dashboardLogo");

const pageInitializers = {
  "dashboard/dashboard.html": () => iniciarDashboard(),
  "productos/productos.html": () => iniciarProductos(),
  "inventario/inventario.html": () => iniciarInventario(),
  "ventas/ventas.html": () => iniciarVentas(),
  "facturacion/facturacion.html": () => iniciarFacturacion(),
  "compras/compras.html": () => iniciarCompras(),
  "reportes/reportes.html": () => iniciarReportes(),
  "clientes/clientes.html": () => iniciarClientes(),
  "proveedores/proveedores.html": () => iniciarProveedores(),
  "usuarios/usuarios.html": () => iniciarUsuarios(),
  "configuracion/configuracion.html": () => iniciarConfiguracion()
};

async function cargarPagina(page, nombrePagina) {
  try {
    const ruta = new URL(page, window.location.href);
    const response = await fetch(ruta);

    if (!response.ok) {
      throw new Error(`No se pudo cargar la pantalla (${response.status}).`);
    }

    const html = await response.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    contenido.innerHTML = doc.body.innerHTML;
    titulo.textContent = nombrePagina;
    dashboardLogo.hidden = page !== "dashboard/dashboard.html";

    const initialize = pageInitializers[page];
    if (initialize) await initialize();
  } catch (error) {
    console.error("Error cargando pantalla:", error);
    contenido.innerHTML = `<p>${error.message}</p>`;
  }
}

menuItems.forEach(item => {
  item.addEventListener("click", event => {
    event.stopPropagation();
    const page = item.getAttribute("data-page");
    if (!page) return;
    cargarPagina(page, item.textContent.trim());
  });
});

const productsButton = document.getElementById("productos-btn");
const productsMenu = document.getElementById("menuProductos");

if (productsButton && productsMenu) {
  productsButton.addEventListener("click", event => {
    if (event.target.closest("[data-page]")) return;
    productsMenu.style.display =
      productsMenu.style.display === "block" ? "none" : "block";
  });
}

function iniciarConfiguracion() {
  const toggle = document.getElementById("modoOscuro");
  if (!toggle) return;

  toggle.checked = document.documentElement.dataset.tema === "oscuro";
  toggle.addEventListener("change", async () => {
    const tema = toggle.checked ? "oscuro" : "claro";
    aplicarTema(tema);
    try {
      await apiFetch("/configuracion/preferencias", {
        method: "PUT",
        body: JSON.stringify({ tema })
      });
    } catch (error) {
      alert(`El tema se aplicó en este navegador, pero no se pudo sincronizar: ${error.message}`);
    }
  });
}

function aplicarTema(tema) {
  if (tema === "oscuro") {
    document.documentElement.dataset.tema = "oscuro";
  } else {
    delete document.documentElement.dataset.tema;
  }
  localStorage.setItem("kadonia.tema", tema);
}

async function cargarPreferenciaTema() {
  try {
    const preferencias = await apiFetch("/configuracion/preferencias");
    if (preferencias.tema) {
      aplicarTema(preferencias.tema);
    } else {
      const temaGuardado = localStorage.getItem("kadonia.tema") === "oscuro"
        ? "oscuro"
        : "claro";
      aplicarTema(temaGuardado);
      await apiFetch("/configuracion/preferencias", {
        method: "PUT",
        body: JSON.stringify({ tema: temaGuardado })
      });
    }
  } catch (error) {
    console.error("No se pudo sincronizar el tema del usuario:", error.message);
  }
}

function cerrarSesion() {
  localStorage.removeItem("token");
  localStorage.removeItem("usuario");
  window.location.replace("index.html");
}

window.addEventListener("DOMContentLoaded", () => {
  cargarPreferenciaTema().finally(() => {
    cargarPagina("dashboard/dashboard.html", "Dashboard");
  });
});

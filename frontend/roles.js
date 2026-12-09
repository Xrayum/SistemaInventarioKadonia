const usuarioSesion = (() => {
  try {
    return JSON.parse(localStorage.getItem("usuario") || "null");
  } catch (error) {
    return null;
  }
})();

const paginaPorRol = {
  administrador: "admin.html",
  supervisor: "supervisor.html",
  vendedor: "vendedor.html"
};
const paginaActual = window.location.pathname.split("/").pop();
const paginaEsperada = usuarioSesion && paginaPorRol[usuarioSesion.rol];

if (!localStorage.getItem("token") || !paginaEsperada) {
  localStorage.removeItem("token");
  localStorage.removeItem("usuario");
  window.location.replace("index.html");
} else if (paginaActual !== paginaEsperada) {
  window.location.replace(paginaEsperada);
} else {
  window.usuarioActual = usuarioSesion;
  window.esAdministrador = () =>
    window.usuarioActual?.rol === "administrador";
  const label = document.getElementById("usuarioSesion");
  if (label) {
    label.textContent = `${usuarioSesion.nombre} · ${usuarioSesion.rol}`;
  }
}

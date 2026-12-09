const API_BASE_URL = window.KADONIA_CONFIG.apiBaseUrl.replace(/\/$/, "");

window.apiFetch = async (path, options = {}) => {
  const headers = {
    Accept: "application/json",
    ...options.headers
  };
  const token = localStorage.getItem("token");

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers
  });
  const responseText = await response.text();
  let data = {};

  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch (error) {
      throw new Error("El servidor devolvió una respuesta inválida.");
    }
  }

  if (!response.ok) {
    if (response.status === 401 && !window.location.pathname.endsWith("/index.html")) {
      localStorage.removeItem("token");
      localStorage.removeItem("usuario");
      window.location.href = "index.html";
    }
    throw new Error(data.mensaje || `Error HTTP ${response.status}`);
  }

  return data;
};

window.confirmarEliminacionDefinitiva = async (path, label) => {
  const reason = prompt(`Motivo para eliminar definitivamente ${label}:`);
  if (reason === null) return null;
  if (reason.trim().length < 3) {
    alert("Escribe un motivo de al menos 3 caracteres.");
    return null;
  }
  if (!confirm(`Esta acción no se puede deshacer. ¿Eliminar definitivamente ${label}?`)) {
    return null;
  }
  return window.apiFetch(path, {
    method: "DELETE",
    body: JSON.stringify({ motivo: reason.trim() })
  });
};

window.apiDownload = async (path, filename) => {
  const headers = {};
  const token = localStorage.getItem("token");
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE_URL}${path}`, { headers });
  if (!response.ok) {
    let message = `Error HTTP ${response.status}`;
    try {
      const data = await response.json();
      message = data.mensaje || message;
    } catch (error) {
      console.error("No se pudo leer el error de descarga:", error.message);
    }
    if (response.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("usuario");
      window.location.href = "index.html";
    }
    throw new Error(message);
  }

  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

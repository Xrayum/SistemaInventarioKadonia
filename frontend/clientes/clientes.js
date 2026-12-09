function puedeAdministrarRegistros() {
  return ["administrador", "supervisor"].includes(window.usuarioActual?.rol);
}

async function iniciarClientes() {
  await cargarClientes();
}

async function cargarClientes() {
  const table = document.getElementById("tablaClientes");
  if (!table) return;

  try {
    const query = puedeAdministrarRegistros() ? "?incluirInactivos=1" : "";
    const clients = await apiFetch(`/clientes${query}`);
    table.replaceChildren();

    clients.forEach(client => {
      const row = table.insertRow();
      [client.nombre, client.documento, client.telefono, client.correo]
        .forEach(value => {
          row.insertCell().textContent = value || "";
        });
      row.insertCell().textContent = client.estado ? "Activo" : "Inactivo";

      const action = row.insertCell();
      if (puedeAdministrarRegistros()) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = client.estado ? "Desactivar" : "Reactivar";
        button.addEventListener("click", () => cambiarEstadoCliente(client));
        action.appendChild(button);
        if (window.esAdministrador?.()) {
          const deleteButton = document.createElement("button");
          deleteButton.type = "button";
          deleteButton.textContent = "Eliminar definitivamente";
          deleteButton.addEventListener("click", () =>
            eliminarClienteDefinitivamente(client)
          );
          action.appendChild(deleteButton);
        }
      } else {
        action.textContent = "—";
      }
    });

    if (clients.length === 0) {
      table.innerHTML = '<tr><td colspan="6">No hay clientes registrados.</td></tr>';
    }
  } catch (error) {
    console.error("Error cargando clientes:", error);
    table.innerHTML = `<tr><td colspan="6">${error.message}</td></tr>`;
  }
}

async function guardarCliente() {
  const nombre = document.getElementById("cli_empresa").value.trim();
  const documento = document.getElementById("cli_nit").value.trim();
  const telefono = document.getElementById("cli_tel").value.trim();
  const correoInput = document.getElementById("cli_correo");
  if (!correoInput.reportValidity()) return;
  const correo = correoInput.value.trim();

  try {
    const result = await apiFetch("/clientes", {
      method: "POST",
      body: JSON.stringify({ nombre, documento, telefono, correo })
    });
    alert(result.mensaje);
    ["cli_empresa", "cli_nit", "cli_tel", "cli_correo"].forEach(id => {
      document.getElementById(id).value = "";
    });
    await cargarClientes();
  } catch (error) {
    alert(error.message);
  }
}

async function cambiarEstadoCliente(client) {
  const nuevoEstado = client.estado ? 0 : 1;
  const accion = nuevoEstado ? "reactivar" : "desactivar";
  const motivo = prompt(`Motivo para ${accion} al cliente «${client.nombre}»:`);
  if (motivo === null) return;
  if (motivo.trim().length < 3) {
    alert("Escribe un motivo de al menos 3 caracteres.");
    return;
  }
  if (!confirm(`¿Quieres ${accion} al cliente «${client.nombre}»?`)) return;

  try {
    const result = await apiFetch(`/clientes/${client.id_cliente}/estado`, {
      method: "PATCH",
      body: JSON.stringify({ estado: nuevoEstado, motivo: motivo.trim() })
    });
    alert(result.mensaje);
    await cargarClientes();
  } catch (error) {
    alert(error.message);
  }
}

async function eliminarClienteDefinitivamente(client) {
  try {
    const result = await window.confirmarEliminacionDefinitiva(
      `/clientes/${client.id_cliente}`,
      `al cliente «${client.nombre}»`
    );
    if (!result) return;
    alert(result.mensaje);
    await cargarClientes();
  } catch (error) {
    alert(error.message);
  }
}

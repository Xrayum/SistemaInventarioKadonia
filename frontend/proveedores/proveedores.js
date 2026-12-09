async function iniciarProveedores() {
  await cargarProveedores();
}

async function cargarProveedores() {
  const table = document.getElementById("tablaProveedores");
  if (!table) return;

  try {
    const suppliers = await apiFetch("/proveedores?incluirInactivos=1");
    table.replaceChildren();

    suppliers.forEach(supplier => {
      const row = table.insertRow();
      [
        supplier.nombre,
        supplier.documento,
        supplier.telefono,
        supplier.correo,
        supplier.direccion
      ].forEach(value => {
        row.insertCell().textContent = value || "";
      });
      row.insertCell().textContent = supplier.estado ? "Activo" : "Inactivo";

      const action = row.insertCell();
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = supplier.estado ? "Desactivar" : "Reactivar";
      button.addEventListener("click", () => cambiarEstadoProveedor(supplier));
      action.appendChild(button);
      if (window.esAdministrador?.()) {
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "Eliminar definitivamente";
        deleteButton.addEventListener("click", () =>
          eliminarProveedorDefinitivamente(supplier)
        );
        action.appendChild(deleteButton);
      }
    });

    if (suppliers.length === 0) {
      table.innerHTML = '<tr><td colspan="7">No hay proveedores registrados.</td></tr>';
    }
  } catch (error) {
    console.error("Error cargando proveedores:", error);
    table.innerHTML = `<tr><td colspan="7">${error.message}</td></tr>`;
  }
}

async function guardarProveedor() {
  const correoInput = document.getElementById("pr_correo");
  if (!correoInput.reportValidity()) return;

  const supplier = {
    nombre: document.getElementById("pr_nombre").value.trim(),
    documento: document.getElementById("pr_documento").value.trim(),
    telefono: document.getElementById("pr_telefono").value.trim(),
    correo: correoInput.value.trim(),
    direccion: document.getElementById("pr_direccion").value.trim()
  };

  if (!supplier.nombre) {
    alert("Ingresa el nombre del proveedor.");
    return;
  }

  try {
    const result = await apiFetch("/proveedores", {
      method: "POST",
      body: JSON.stringify(supplier)
    });
    alert(result.mensaje);
    ["pr_nombre", "pr_documento", "pr_telefono", "pr_correo", "pr_direccion"]
      .forEach(id => {
        document.getElementById(id).value = "";
      });
    await cargarProveedores();
  } catch (error) {
    alert(error.message);
  }
}

async function cambiarEstadoProveedor(supplier) {
  const nuevoEstado = supplier.estado ? 0 : 1;
  const accion = nuevoEstado ? "reactivar" : "desactivar";
  const motivo = prompt(`Motivo para ${accion} al proveedor «${supplier.nombre}»:`);
  if (motivo === null) return;
  if (motivo.trim().length < 3) {
    alert("Escribe un motivo de al menos 3 caracteres.");
    return;
  }
  if (!confirm(`¿Quieres ${accion} al proveedor «${supplier.nombre}»?`)) return;

  try {
    const result = await apiFetch(`/proveedores/${supplier.id_proveedor}/estado`, {
      method: "PATCH",
      body: JSON.stringify({ estado: nuevoEstado, motivo: motivo.trim() })
    });
    alert(result.mensaje);
    await cargarProveedores();
  } catch (error) {
    alert(error.message);
  }
}

async function eliminarProveedorDefinitivamente(supplier) {
  try {
    const result = await window.confirmarEliminacionDefinitiva(
      `/proveedores/${supplier.id_proveedor}`,
      `al proveedor «${supplier.nombre}»`
    );
    if (!result) return;
    alert(result.mensaje);
    await cargarProveedores();
  } catch (error) {
    alert(error.message);
  }
}

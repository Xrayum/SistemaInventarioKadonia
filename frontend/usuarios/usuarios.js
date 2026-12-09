async function iniciarUsuarios() {
  await cargarUsuarios();
}

async function cargarUsuarios() {
  const table = document.getElementById("tablaUsuarios");
  if (!table) return;

  try {
    const users = await apiFetch("/usuarios");
    table.replaceChildren();
    users.forEach(user => {
      const row = table.insertRow();
      [
        user.nombre_completo,
        user.usuario,
        user.rol,
        user.estado ? "Activo" : "Inactivo"
      ].forEach(value => {
        row.insertCell().textContent = value;
      });

      const action = row.insertCell();
      if (user.id_usuario === Number(window.usuarioActual?.id)) {
        action.textContent = "Sesión actual";
      } else {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = user.estado ? "Desactivar" : "Reactivar";
        button.addEventListener("click", () => cambiarEstadoUsuario(user));
        action.appendChild(button);
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "Eliminar definitivamente";
        deleteButton.addEventListener("click", () =>
          eliminarUsuarioDefinitivamente(user)
        );
        action.appendChild(deleteButton);
      }
    });
    if (users.length === 0) {
      table.innerHTML = '<tr><td colspan="5">No hay usuarios registrados.</td></tr>';
    }
  } catch (error) {
    console.error("Error cargando usuarios:", error);
    table.innerHTML = `<tr><td colspan="5">${error.message}</td></tr>`;
  }
}

async function guardarUsuario() {
  const nombre_completo = document.getElementById("u_nombre").value.trim();
  const usuario = document.getElementById("u_usuario").value.trim();
  const password = document.getElementById("u_password").value;
  const rol = document.getElementById("u_rol").value;

  try {
    const result = await apiFetch("/usuarios", {
      method: "POST",
      body: JSON.stringify({ nombre_completo, usuario, password, rol })
    });
    alert(result.mensaje);
    ["u_nombre", "u_usuario", "u_password"].forEach(id => {
      document.getElementById(id).value = "";
    });
    await cargarUsuarios();
  } catch (error) {
    alert(error.message);
  }
}

async function cambiarEstadoUsuario(user) {
  const nuevoEstado = user.estado ? 0 : 1;
  const accion = nuevoEstado ? "reactivar" : "desactivar";
  const motivo = prompt(`Motivo para ${accion} al usuario «${user.nombre_completo}»:`);
  if (motivo === null) return;
  if (motivo.trim().length < 3) {
    alert("Escribe un motivo de al menos 3 caracteres.");
    return;
  }
  if (!confirm(`¿Quieres ${accion} al usuario «${user.nombre_completo}»?`)) return;

  try {
    const result = await apiFetch(`/usuarios/${user.id_usuario}/estado`, {
      method: "PATCH",
      body: JSON.stringify({ estado: nuevoEstado, motivo: motivo.trim() })
    });
    alert(result.mensaje);
    await cargarUsuarios();
  } catch (error) {
    alert(error.message);
  }
}

async function eliminarUsuarioDefinitivamente(user) {
  try {
    const result = await window.confirmarEliminacionDefinitiva(
      `/usuarios/${user.id_usuario}`,
      `al usuario «${user.nombre_completo}»`
    );
    if (!result) return;
    alert(result.mensaje);
    await cargarUsuarios();
  } catch (error) {
    alert(error.message);
  }
}

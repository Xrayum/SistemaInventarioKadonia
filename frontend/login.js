const loginForm = document.getElementById("loginForm");
const setupNameContainer = document.getElementById("setupNameContainer");
const fullNameInput = document.getElementById("nombre_completo");
const submitButton = document.getElementById("submitButton");
const messageElement = document.getElementById("mensaje");
let setupRequired = false;

async function checkSetupStatus() {
  try {
    const status = await apiFetch("/auth/setup-status");
    setupRequired = status.requiereAdministrador;

    if (setupRequired) {
      setupNameContainer.hidden = false;
      fullNameInput.required = true;
      submitButton.textContent = "Crear administrador";
      messageElement.textContent =
        "Configura el primer usuario administrador para comenzar.";
    }
  } catch (error) {
    messageElement.textContent =
      `${error.message} Verifica que el backend y MySQL estén iniciados.`;
  }
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  submitButton.disabled = true;
  messageElement.textContent = "";

  const usuario = document.getElementById("usuario").value.trim();
  const password = document.getElementById("password").value;

  try {
    if (setupRequired) {
      await apiFetch("/auth/setup", {
        method: "POST",
        body: JSON.stringify({
          nombre_completo: fullNameInput.value.trim(),
          usuario,
          password
        })
      });

      setupRequired = false;
      setupNameContainer.hidden = true;
      fullNameInput.required = false;
      fullNameInput.value = "";
      document.getElementById("password").value = "";
      submitButton.textContent = "Ingresar";
      messageElement.textContent =
        "Administrador creado. Inicia sesión con tus datos.";
      return;
    }

    const result = await apiFetch("/auth/login", {
      method: "POST",
      body: JSON.stringify({ usuario, password })
    });

    localStorage.setItem("token", result.token);
    localStorage.setItem("usuario", JSON.stringify(result.usuario));
    const destinations = {
      administrador: "admin.html",
      supervisor: "supervisor.html",
      vendedor: "vendedor.html"
    };
    window.location.href = destinations[result.usuario.rol] || "index.html";
  } catch (error) {
    messageElement.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
});

checkSetupStatus();

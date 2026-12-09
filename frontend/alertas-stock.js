const STOCK_SOUND_REPEAT_MS = 5 * 60 * 1000;
const STOCK_SOUND_MUTE_MS = 10 * 60 * 1000;
let stockAudioContext;
let stockAudioReady = false;
let stockSoundPending = false;
let stockMuteUntil = 0;
let stockLastSoundAt = 0;
let stockRepeatTimer;
let stockLowProducts = [];
let stockLowCount = 0;
let previousLowStockIds;

function mostrarAlertaStock(productos, cantidadTotal = productos.length) {
  stockLowProducts = Array.isArray(productos) ? productos : [];
  stockLowCount = Number(cantidadTotal) || 0;
  const currentIds = new Set(
    stockLowProducts.map(producto => producto.id_producto)
  );
  const newLowStock = previousLowStockIds &&
    [...currentIds].some(id => !previousLowStockIds.has(id));
  const alertBecameActive = stockLowCount > 0 &&
    (!previousLowStockIds || previousLowStockIds.size === 0);

  previousLowStockIds = currentIds;

  const container = document.getElementById("alertaStockGlobal");
  if (!container) return;
  container.replaceChildren();
  container.hidden = stockLowCount === 0;

  if (container.hidden) {
    stockSoundPending = false;
    clearTimeout(stockRepeatTimer);
    return;
  }

  const heading = document.createElement("h2");
  heading.textContent = "¡ALERTA DE INVENTARIO!";

  const message = document.createElement("p");
  message.textContent =
    `${stockLowCount} producto(s) están en el stock mínimo o por debajo. Revisa y repón existencias.`;

  const list = document.createElement("ul");
  stockLowProducts.slice(0, 5).forEach(producto => {
    const item = document.createElement("li");
    const description = [
      producto.nombre || producto.referencia,
      producto.color ? `Color: ${producto.color}` : "",
      producto.talla ? `Talla: ${producto.talla}` : ""
    ].filter(Boolean).join(" - ");
    item.textContent =
      `${description}: ${producto.cantidad} unidades (mínimo ${producto.stock_minimo})`;
    list.appendChild(item);
  });

  if (stockMuteUntil > Date.now()) {
    const mutedMessage = document.createElement("p");
    mutedMessage.textContent =
      `Sonido silenciado hasta ${new Date(stockMuteUntil).toLocaleTimeString("es-CO")}.`;
    container.appendChild(mutedMessage);
  }

  const reminderMessage = document.createElement("p");
  reminderMessage.textContent =
    "La alerta sonora se repetirá cada 5 minutos mientras el stock siga bajo.";

  const button = document.createElement("button");
  button.type = "button";
  button.id = "stockSoundToggle";
  button.setAttribute("aria-pressed", String(stockMuteUntil > Date.now()));
  button.textContent = stockMuteUntil > Date.now()
    ? "Reactivar sonido"
    : stockAudioReady
      ? "Silenciar por 10 minutos"
      : "Activar sonido automático";
  button.addEventListener("click", async () => {
    if (stockMuteUntil > Date.now()) {
      stockMuteUntil = 0;
      stockSoundPending = true;
      solicitarSonidoStock();
    } else if (stockAudioReady) {
      stockMuteUntil = Date.now() + STOCK_SOUND_MUTE_MS;
      stockSoundPending = false;
      programarRecordatorioStock();
      mostrarAlertaStock(stockLowProducts, stockLowCount);
    } else {
      stockSoundPending = true;
      solicitarSonidoStock();
    }
  });

  container.append(heading, message, list, reminderMessage, button);

  if (stockLowCount > 0 && (alertBecameActive || newLowStock)) {
    stockSoundPending = true;
    solicitarSonidoStock();
  }
  if (stockAudioReady) programarRecordatorioStock();
}

function solicitarSonidoStock() {
  const AudioContextConstructor =
    window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return;

  try {
    stockAudioContext = stockAudioContext ||
      new AudioContextConstructor();
    if (stockAudioContext.state === "running") {
      stockAudioReady = true;
      if (stockSoundPending && stockMuteUntil <= Date.now()) {
        reproducirTonosStock();
      }
      return;
    }

    stockAudioContext.resume().then(() => {
      if (stockAudioContext.state !== "running") return;
      stockAudioReady = true;
      if (stockSoundPending && stockMuteUntil <= Date.now()) {
        reproducirTonosStock();
      }
      if (stockLowCount > 0) mostrarAlertaStock(stockLowProducts, stockLowCount);
    }).catch(error => {
      console.warn("El navegador aún no permite reproducir la alerta sonora.", error);
    });
  } catch (error) {
    console.warn("No se pudo inicializar el sonido de alerta.", error);
  }
}

function reproducirTonosStock() {
  if (!stockAudioContext || stockMuteUntil > Date.now()) return;

  stockSoundPending = false;
  stockLastSoundAt = Date.now();
  [880, 660, 880].forEach((frequency, index) => {
    const start = stockAudioContext.currentTime + index * 0.28;
    const oscillator = stockAudioContext.createOscillator();
    const volume = stockAudioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, start);
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(0.24, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
    oscillator.connect(volume);
    volume.connect(stockAudioContext.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.21);
  });

  programarRecordatorioStock();
}

function programarRecordatorioStock() {
  clearTimeout(stockRepeatTimer);
  if (stockLowCount === 0) return;

  const nextSoundAt = Math.max(
    stockLastSoundAt + STOCK_SOUND_REPEAT_MS,
    stockMuteUntil
  );
  stockRepeatTimer = setTimeout(() => {
    if (stockLowCount === 0) return;
    if (stockMuteUntil > Date.now()) {
      programarRecordatorioStock();
      return;
    }
    stockSoundPending = true;
    solicitarSonidoStock();
  }, Math.max(1000, nextSoundAt - Date.now()));
}

async function actualizarAlertaStockTrasVenta() {
  try {
    const inventory = await apiFetch("/inventario");
    const lowStock = inventory.filter(producto =>
      Number(producto.cantidad || 0) <= Number(producto.stock_minimo ?? 5)
    );

    if (lowStock.length > 0) {
      stockMuteUntil = 0;
      stockSoundPending = true;
    }
    mostrarAlertaStock(lowStock);
    if (lowStock.length > 0) solicitarSonidoStock();
  } catch (error) {
    console.error("No se pudo actualizar la alerta después de la venta:", error);
  }
}

document.addEventListener("pointerdown", event => {
  if (event.target.closest("#stockSoundToggle")) return;
  if (!stockAudioReady) solicitarSonidoStock();
}, { once: true });

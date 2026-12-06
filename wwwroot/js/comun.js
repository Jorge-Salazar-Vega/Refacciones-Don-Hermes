// Utilidades compartidas entre la tienda y el panel de administración.

const formatoMoneda = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const dinero = (n) => formatoMoneda.format(n);

function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = texto ?? "";
  return div.innerHTML;
}

async function api(url, opciones = {}) {
  const resp = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...opciones,
  });
  if (!resp.ok) {
    let mensaje = `Error ${resp.status}`;
    try {
      const data = await resp.json();
      if (data.error) mensaje = data.error;
    } catch { /* sin cuerpo */ }
    throw new Error(mensaje);
  }
  return resp.status === 204 ? null : resp.json();
}

let temporizadorToast;
function mostrarToast(mensaje, tipo = "ok") {
  const toast = document.getElementById("toast");
  toast.textContent = mensaje;
  toast.className = `toast visible ${tipo}`;
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => (toast.className = "toast"), 3000);
}

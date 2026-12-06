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

// Menú lateral compartido: se activa con el botón #btnMenu de cada página.
(function iniciarMenuLateral() {
  const boton = document.getElementById("btnMenu");
  if (!boton) return;

  const ruta = location.pathname;
  const enlaces = [
    { href: "/", texto: "Tienda", actual: ruta === "/" || ruta.endsWith("/index.html") },
    { href: "/admin.html", texto: "Administración", actual: ruta.endsWith("/admin.html") },
  ];

  const menu = document.createElement("aside");
  menu.id = "menuLateral";
  menu.className = "menu-lateral";
  menu.setAttribute("aria-hidden", "true");
  menu.innerHTML = `
    <nav class="menu-enlaces">
      ${enlaces
        .map((e) => `<a href="${e.href}"${e.actual ? ' class="activo" aria-current="page"' : ""}>${escapar(e.texto)}</a>`)
        .join("")}
    </nav>
    <div class="menu-opciones"></div>`;
  document.body.appendChild(menu);

  function abrirMenu(abrir) {
    // El panel empieza debajo de la barra superior para que el botón ☰ siga visible.
    const barra = boton.closest("header");
    if (abrir && barra) menu.style.top = `${barra.getBoundingClientRect().bottom}px`;
    menu.classList.toggle("abierto", abrir);
    menu.setAttribute("aria-hidden", String(!abrir));
    boton.setAttribute("aria-expanded", String(abrir));
  }

  boton.addEventListener("click", () => abrirMenu(!menu.classList.contains("abierto")));

  // Cerrar al hacer clic fuera del panel o al presionar Escape.
  document.addEventListener("click", (ev) => {
    if (menu.classList.contains("abierto") && !menu.contains(ev.target) && !boton.contains(ev.target)) {
      abrirMenu(false);
    }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") abrirMenu(false);
  });
})();

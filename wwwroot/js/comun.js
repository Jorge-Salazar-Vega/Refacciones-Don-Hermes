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

// ---------- Tema (claro / oscuro) ----------
// El script en línea del <head> aplica el tema antes de pintar; aquí se gestiona el cambio.
const CLAVE_TEMA = "tema";
const consultaTemaOscuro = window.matchMedia("(prefers-color-scheme: dark)");

function temaGuardado() {
  try {
    const tema = localStorage.getItem(CLAVE_TEMA);
    return tema === "oscuro" || tema === "claro" ? tema : null;
  } catch {
    return null;
  }
}

function temaActual() {
  return document.documentElement.getAttribute("data-tema") === "oscuro" ? "oscuro" : "claro";
}

function aplicarTema(tema, guardar = false) {
  document.documentElement.setAttribute("data-tema", tema);
  if (guardar) {
    try { localStorage.setItem(CLAVE_TEMA, tema); } catch { /* almacenamiento no disponible */ }
  }
  document.dispatchEvent(new CustomEvent("temacambiado", { detail: tema }));
}

// Por si la página no trae el script del <head>.
if (!document.documentElement.hasAttribute("data-tema")) {
  aplicarTema(temaGuardado() ?? (consultaTemaOscuro.matches ? "oscuro" : "claro"));
}

// Si el usuario nunca eligió, seguir los cambios del tema del sistema.
consultaTemaOscuro.addEventListener("change", (ev) => {
  if (!temaGuardado()) aplicarTema(ev.matches ? "oscuro" : "claro");
});

// Si se cambia el tema en otra pestaña (tienda o administración), reflejarlo aquí.
window.addEventListener("storage", (ev) => {
  if (ev.key === CLAVE_TEMA) {
    aplicarTema(temaGuardado() ?? (consultaTemaOscuro.matches ? "oscuro" : "claro"));
  }
});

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
    <div class="menu-opciones">
      <label class="interruptor">
        <span>Modo oscuro</span>
        <input type="checkbox" id="chkModoOscuro" role="switch">
      </label>
    </div>`;
  document.body.appendChild(menu);

  const chkModoOscuro = menu.querySelector("#chkModoOscuro");
  chkModoOscuro.checked = temaActual() === "oscuro";
  chkModoOscuro.addEventListener("change", () => {
    aplicarTema(chkModoOscuro.checked ? "oscuro" : "claro", true);
  });
  // Mantener el interruptor sincronizado si el tema cambia por otra vía.
  document.addEventListener("temacambiado", (ev) => {
    chkModoOscuro.checked = ev.detail === "oscuro";
  });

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

// Lógica de la tienda: catálogo, filtros y carrito (guardado en localStorage).

const estado = {
  productos: [],
  categoria: "",
  buscar: "", // texto de la barra (búsqueda por nombre, la hace el servidor)
  etiquetas: [], // todas las etiquetas existentes, ordenadas y sin duplicados
  seleccionadas: [], // etiquetas activas en el menú Filtros
  buscarEtiqueta: "", // texto del campo "Buscar etiqueta..." dentro del panel
  carrito: JSON.parse(localStorage.getItem("carrito") || "[]"), // [{ id, cantidad }]
};

const $ = (id) => document.getElementById(id);

async function cargarCategorias() {
  const categorias = await api("/api/categorias");
  const cont = $("categorias");
  cont.innerHTML = ["", ...categorias]
    .map((c) => `<button class="chip ${c === estado.categoria ? "activo" : ""}" data-cat="${escapar(c)}">${c ? escapar(c) : "Todas"}</button>`)
    .join("");
}

// Cada carga recibe un número; solo la más reciente puede pintar el catálogo.
// Así una respuesta lenta de una búsqueda anterior no sobrescribe la actual.
let ultimaCargaProductos = 0;

async function cargarProductos() {
  const solicitud = ++ultimaCargaProductos;
  const params = new URLSearchParams();
  if (estado.buscar) params.set("buscar", estado.buscar);
  if (estado.categoria) params.set("categoria", estado.categoria);
  const productos = await api(`/api/productos?${params}`);
  if (solicitud !== ultimaCargaProductos) return; // respuesta obsoleta
  estado.productos = productos;
  actualizarVista();
}

// Repinta todo lo que depende de los productos cargados y de las etiquetas activas.
function actualizarVista() {
  pintarProductos();
  pintarFiltros();
}

// ---------- Filtros por etiquetas ----------
async function cargarEtiquetas() {
  const todos = await api("/api/productos");
  const unicas = new Set(todos.flatMap((p) => p.etiquetas ?? []));
  estado.etiquetas = [...unicas].sort((a, b) => a.localeCompare(b, "es"));
  pintarFiltros();
}

const tieneTodas = (producto, etiquetas) => etiquetas.every((e) => (producto.etiquetas ?? []).includes(e));

// Productos que coinciden con la búsqueda (ya filtrados por el servidor) y tienen TODAS las etiquetas activas
function productosFiltrados() {
  return estado.productos.filter((p) => tieneTodas(p, estado.seleccionadas));
}

// Cuántos productos quedarían al marcar (o mantener marcada) cada etiqueta
function cantidadesPorEtiqueta() {
  const visibles = productosFiltrados();
  const cantidades = new Map();
  for (const p of visibles) {
    for (const e of new Set(p.etiquetas ?? [])) cantidades.set(e, (cantidades.get(e) ?? 0) + 1);
  }
  return cantidades;
}

// Los atributos data-* guardan el índice de la etiqueta en estado.etiquetas
// (escapar() no escapa comillas, así que el texto no va dentro de atributos).
const indiceEtiqueta = (e) => estado.etiquetas.indexOf(e);

function pintarFiltros() {
  const activas = estado.seleccionadas;

  // Botón "Filtros (n)"
  $("contadorFiltros").textContent = activas.length ? ` (${activas.length})` : "";
  $("btnFiltros").classList.toggle("activo", activas.length > 0);

  // Chips de etiquetas activas debajo de la barra
  $("filtrosActivos").hidden = activas.length === 0;
  const chips = $("chipsActivos");
  // Conserva el foco del teclado en el chip aunque se vuelvan a generar (p. ej. al llegar una búsqueda)
  const chipEnfocado = chips.contains(document.activeElement) ? document.activeElement.dataset.quitar : undefined;
  chips.innerHTML = activas
    .map(
      (e) => `<li><button type="button" class="chip-activo" data-quitar="${indiceEtiqueta(e)}">
        ${escapar(e)} <span aria-hidden="true">✕</span><span class="solo-lector">(quitar filtro)</span>
      </button></li>`
    )
    .join("");
  // Si el chip ya no existe (se quitó la etiqueta), quitarEtiqueta() decide a dónde va el foco
  if (chipEnfocado !== undefined) chips.querySelector(`[data-quitar="${chipEnfocado}"]`)?.focus();

  pintarListaEtiquetas();
}

function pintarListaEtiquetas() {
  const lista = $("listaEtiquetas");
  // Conserva el foco del teclado aunque la lista se vuelva a generar
  const enfocada = lista.contains(document.activeElement) ? document.activeElement.dataset.etiqueta : null;

  const filtro = estado.buscarEtiqueta.toLowerCase();
  const cantidades = cantidadesPorEtiqueta();
  const visibles = estado.etiquetas
    .filter((e) => estado.seleccionadas.includes(e) || e.toLowerCase().includes(filtro))
    // Seleccionadas siempre arriba, aunque no coincidan con la búsqueda; resto en orden alfabético
    .sort((a, b) => Number(estado.seleccionadas.includes(b)) - Number(estado.seleccionadas.includes(a)));

  lista.innerHTML = visibles.length
    ? visibles
        .map((e) => {
          const marcada = estado.seleccionadas.includes(e);
          const cantidad = cantidades.get(e) ?? 0;
          // Una etiqueta marcada nunca se deshabilita, para poder desmarcarla
          const deshabilitada = !marcada && cantidad === 0;
          return `<li>
            <label class="opcion-etiqueta${deshabilitada ? " deshabilitada" : ""}">
              <input type="checkbox" data-etiqueta="${indiceEtiqueta(e)}" ${marcada ? "checked" : ""} ${deshabilitada ? "disabled" : ""}>
              <span class="opcion-nombre">${escapar(e)}</span>
              <span class="opcion-cantidad">${cantidad}</span>
            </label>
          </li>`;
        })
        .join("")
    : `<li class="sin-etiquetas">Ninguna etiqueta coincide.</li>`;

  if (enfocada !== null && enfocada !== undefined) {
    const casilla = lista.querySelector(`[data-etiqueta="${enfocada}"]`);
    if (casilla && !casilla.disabled) casilla.focus();
    else $("buscarEtiqueta").focus();
  }
}

function alternarEtiqueta(casilla) {
  const etiqueta = estado.etiquetas[Number(casilla.dataset.etiqueta)];
  estado.seleccionadas = casilla.checked
    ? [...estado.seleccionadas, etiqueta]
    : estado.seleccionadas.filter((e) => e !== etiqueta);
  actualizarVista(); // filtra de inmediato, sin esperar a "Aplicar"
}

function quitarEtiqueta(boton) {
  const etiqueta = estado.etiquetas[Number(boton.dataset.quitar)];
  // Al desaparecer el chip, el foco pasa al siguiente chip o, si no hay, a "Limpiar filtros"/la barra
  const posicion = estado.seleccionadas.indexOf(etiqueta);
  estado.seleccionadas = estado.seleccionadas.filter((e) => e !== etiqueta);
  actualizarVista();
  const chips = $("chipsActivos").querySelectorAll("[data-quitar]");
  (chips[Math.min(posicion, chips.length - 1)] ?? $("buscar")).focus();
}

function limpiarFiltros() {
  estado.seleccionadas = [];
  actualizarVista();
  $("buscar").focus(); // "Limpiar filtros" se oculta, se devuelve el foco a la barra
}

function panelFiltrosAbierto() {
  return !$("panelFiltros").hidden;
}

function abrirFiltros(abrir, devolverFoco = false) {
  $("panelFiltros").hidden = !abrir;
  $("btnFiltros").setAttribute("aria-expanded", String(abrir));
  document.body.classList.toggle("filtros-abiertos", abrir);
  if (abrir) {
    pintarListaEtiquetas();
    $("buscarEtiqueta").focus();
  } else if (devolverFoco) {
    $("btnFiltros").focus();
  }
}

function pintarProductos() {
  const cont = $("productos");
  const lista = productosFiltrados();

  $("resumen").textContent = `${lista.length} ${lista.length === 1 ? "refacción" : "refacciones"}`;

  if (lista.length === 0) {
    cont.innerHTML = `<p class="vacio">Ninguna refacción coincide con tu búsqueda y filtros.</p>`;
    return;
  }

  cont.innerHTML = lista
    .map((p) => {
      const agotado = p.stock <= 0;
      return `
      <article class="producto">
        <div class="producto-img">${escapar(p.imagen) || "🔧"}</div>
        <span class="etiqueta">${escapar(p.categoria)}</span>
        <h3>${escapar(p.nombre)}</h3>
        <p class="marca">${escapar(p.marca)}</p>
        <p class="compat">🚗 ${escapar(p.compatibilidad)}</p>
        <p class="desc">${escapar(p.descripcion)}</p>
        <div class="producto-pie">
          <span class="precio">${dinero(p.precio)}</span>
          <span class="stock ${agotado ? "agotado" : p.stock < 5 ? "bajo" : ""}">
            ${agotado ? "Agotado" : `${p.stock} disponibles`}
          </span>
        </div>
        <button class="btn btn-primario" data-agregar="${p.id}" ${agotado ? "disabled" : ""}>
          ${agotado ? "Sin existencia" : "Agregar al carrito"}
        </button>
      </article>`;
    })
    .join("");
}

// ---------- Carrito ----------
function guardarCarrito() {
  localStorage.setItem("carrito", JSON.stringify(estado.carrito));
  pintarCarrito();
}

function agregarAlCarrito(id) {
  const producto = estado.productos.find((p) => p.id === id);
  const item = estado.carrito.find((i) => i.id === id);
  const actual = item ? item.cantidad : 0;
  if (producto && actual + 1 > producto.stock) {
    mostrarToast("No hay más existencias de este producto", "error");
    return;
  }
  if (item) item.cantidad++;
  else estado.carrito.push({ id, nombre: producto.nombre, precio: producto.precio, imagen: producto.imagen, cantidad: 1 });
  guardarCarrito();
  mostrarToast(`"${producto.nombre}" agregado al carrito`);
}

function cambiarCantidad(id, delta) {
  const item = estado.carrito.find((i) => i.id === id);
  if (!item) return;
  item.cantidad += delta;
  if (item.cantidad <= 0) estado.carrito = estado.carrito.filter((i) => i.id !== id);
  guardarCarrito();
}

function pintarCarrito() {
  const totalPiezas = estado.carrito.reduce((s, i) => s + i.cantidad, 0);
  const total = estado.carrito.reduce((s, i) => s + i.cantidad * i.precio, 0);
  $("contadorCarrito").textContent = totalPiezas;
  $("totalCarrito").textContent = dinero(total);

  $("itemsCarrito").innerHTML = estado.carrito.length
    ? estado.carrito
        .map(
          (i) => `
        <div class="item-carrito">
          <span class="item-icono">${escapar(i.imagen) || "🔧"}</span>
          <div class="item-info">
            <strong>${escapar(i.nombre)}</strong>
            <small>${dinero(i.precio)} c/u</small>
          </div>
          <div class="item-cant">
            <button class="btn-icono" data-menos="${i.id}">−</button>
            <span>${i.cantidad}</span>
            <button class="btn-icono" data-mas="${i.id}">+</button>
          </div>
        </div>`
        )
        .join("")
    : `<p class="vacio">Tu carrito está vacío.</p>`;
}

function abrirCarrito(abrir) {
  $("panelCarrito").classList.toggle("abierto", abrir);
  $("fondo").classList.toggle("visible", abrir);
  $("panelCarrito").setAttribute("aria-hidden", String(!abrir));
}

async function realizarPedido(e) {
  e.preventDefault();
  if (estado.carrito.length === 0) {
    mostrarToast("Agrega productos al carrito primero", "error");
    return;
  }
  try {
    const pedido = await api("/api/pedidos", {
      method: "POST",
      body: JSON.stringify({
        cliente: $("cliente").value,
        telefono: $("telefono").value,
        items: estado.carrito.map((i) => ({ productoId: i.id, cantidad: i.cantidad })),
      }),
    });
    estado.carrito = [];
    guardarCarrito();
    $("formPedido").reset();
    abrirCarrito(false);
    mostrarToast(`¡Pedido #${pedido.id} registrado! Total: ${dinero(pedido.total)}`);
    cargarProductos();
  } catch (err) {
    mostrarToast(err.message, "error");
  }
}

// ---------- Eventos ----------
let temporizadorBusqueda;
$("buscar").addEventListener("input", (e) => {
  clearTimeout(temporizadorBusqueda);
  temporizadorBusqueda = setTimeout(() => {
    estado.buscar = e.target.value.trim();
    cargarProductos();
  }, 250);
});

$("categorias").addEventListener("click", (e) => {
  const boton = e.target.closest("[data-cat]");
  if (!boton) return;
  estado.categoria = boton.dataset.cat;
  document.querySelectorAll(".chip").forEach((c) => c.classList.toggle("activo", c === boton));
  cargarProductos();
});

// Menú Filtros
$("btnFiltros").addEventListener("click", () => abrirFiltros(!panelFiltrosAbierto()));
$("cerrarFiltros").addEventListener("click", () => abrirFiltros(false, true));
$("aplicarFiltros").addEventListener("click", () => abrirFiltros(false, true));

$("buscarEtiqueta").addEventListener("input", (e) => {
  estado.buscarEtiqueta = e.target.value.trim();
  pintarListaEtiquetas();
});

$("listaEtiquetas").addEventListener("change", (e) => {
  if (e.target.matches("[data-etiqueta]")) alternarEtiqueta(e.target);
});

$("chipsActivos").addEventListener("click", (e) => {
  const boton = e.target.closest("[data-quitar]");
  if (boton) quitarEtiqueta(boton);
});

$("limpiarFiltros").addEventListener("click", limpiarFiltros);

// Cerrar el panel al hacer clic fuera de él (composedPath sigue siendo válido
// aunque el elemento pulsado se haya quitado del DOM al repintar).
document.addEventListener("click", (e) => {
  if (panelFiltrosAbierto() && !e.composedPath().includes($("filtros"))) abrirFiltros(false);
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && panelFiltrosAbierto()) abrirFiltros(false, true);
});

// Cerrar el panel cuando el foco del teclado (Tab) sale del menú Filtros.
// Si relatedTarget es null (p. ej. al repintar la lista) no se cierra.
$("filtros").addEventListener("focusout", (e) => {
  if (panelFiltrosAbierto() && e.relatedTarget && !$("filtros").contains(e.relatedTarget)) abrirFiltros(false);
});

$("productos").addEventListener("click", (e) => {
  const boton = e.target.closest("[data-agregar]");
  if (boton) agregarAlCarrito(Number(boton.dataset.agregar));
});

$("itemsCarrito").addEventListener("click", (e) => {
  const mas = e.target.closest("[data-mas]");
  const menos = e.target.closest("[data-menos]");
  if (mas) {
    const id = Number(mas.dataset.mas);
    const producto = estado.productos.find((p) => p.id === id);
    const item = estado.carrito.find((i) => i.id === id);
    if (producto && item && item.cantidad >= producto.stock) {
      mostrarToast("No hay más existencias de este producto", "error");
      return;
    }
    cambiarCantidad(id, 1);
  }
  if (menos) cambiarCantidad(Number(menos.dataset.menos), -1);
});

$("btnCarrito").addEventListener("click", () => abrirCarrito(true));
$("cerrarCarrito").addEventListener("click", () => abrirCarrito(false));
$("fondo").addEventListener("click", () => abrirCarrito(false));
$("formPedido").addEventListener("submit", realizarPedido);

// ---------- Inicio ----------
pintarCarrito();
cargarCategorias().catch((err) => mostrarToast(err.message, "error"));
cargarEtiquetas().catch((err) => mostrarToast(err.message, "error"));
cargarProductos().catch((err) => mostrarToast(err.message, "error"));

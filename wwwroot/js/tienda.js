// Lógica de la tienda: catálogo, filtros y carrito (guardado en localStorage).

const estado = {
  productos: [],
  categoria: "",
  buscar: "",
  modo: "nombre", // "nombre" o "etiquetas"
  etiquetas: [], // todas las etiquetas existentes, ordenadas y sin duplicados
  seleccionadas: [], // etiquetas elegidas en modo Etiquetas
  filtroEtiquetas: "", // texto de la barra en modo Etiquetas (filtra los chips)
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
// Así una respuesta lenta de un modo anterior no sobrescribe la del modo actual.
let ultimaCargaProductos = 0;

async function cargarProductos() {
  const solicitud = ++ultimaCargaProductos;
  const params = new URLSearchParams();
  // En modo Etiquetas el texto de la barra solo filtra los chips, no los productos
  if (estado.modo === "nombre" && estado.buscar) params.set("buscar", estado.buscar);
  if (estado.categoria) params.set("categoria", estado.categoria);
  const productos = await api(`/api/productos?${params}`);
  if (solicitud !== ultimaCargaProductos) return; // respuesta obsoleta
  estado.productos = productos;
  pintarProductos();
}

// ---------- Etiquetas ----------
async function cargarEtiquetas() {
  const todos = await api("/api/productos");
  const unicas = new Set(todos.flatMap((p) => p.etiquetas ?? []));
  estado.etiquetas = [...unicas].sort((a, b) => a.localeCompare(b, "es"));
  pintarEtiquetas();
}

function pintarEtiquetas() {
  const filtro = estado.filtroEtiquetas.toLowerCase();
  // Las seleccionadas se muestran siempre, aunque no coincidan con el texto
  const visibles = estado.etiquetas.filter(
    (e) => estado.seleccionadas.includes(e) || e.toLowerCase().includes(filtro)
  );
  $("chipsEtiquetas").innerHTML = visibles.length
    ? visibles
        .map((e) => {
          const activa = estado.seleccionadas.includes(e);
          // El atributo guarda el índice (escapar() no escapa comillas dentro de atributos)
          return `<button type="button" class="chip-etiqueta ${activa ? "activo" : ""}" data-etiqueta="${estado.etiquetas.indexOf(e)}" aria-pressed="${activa}">${escapar(e)}</button>`;
        })
        .join("")
    : `<span class="sin-etiquetas">Ninguna etiqueta coincide.</span>`;
  $("limpiarEtiquetas").hidden = estado.seleccionadas.length === 0;
}

function alternarEtiqueta(boton) {
  const etiqueta = estado.etiquetas[Number(boton.dataset.etiqueta)];
  const activa = !estado.seleccionadas.includes(etiqueta);
  estado.seleccionadas = activa
    ? [...estado.seleccionadas, etiqueta]
    : estado.seleccionadas.filter((e) => e !== etiqueta);
  // Se actualiza el botón en su lugar para no perder el foco del teclado
  boton.classList.toggle("activo", activa);
  boton.setAttribute("aria-pressed", String(activa));
  $("limpiarEtiquetas").hidden = estado.seleccionadas.length === 0;
  pintarProductos();
}

function cambiarModo(modo) {
  if (modo === estado.modo) return;
  // Aplica de inmediato una búsqueda por nombre pendiente antes de cambiar el texto de la barra
  if (estado.modo === "nombre") {
    clearTimeout(temporizadorBusqueda);
    estado.buscar = $("buscar").value.trim();
  }
  estado.modo = modo;
  document.querySelectorAll("[data-modo]").forEach((b) => {
    const activo = b.dataset.modo === modo;
    b.classList.toggle("activo", activo);
    b.setAttribute("aria-pressed", String(activo));
  });
  const enEtiquetas = modo === "etiquetas";
  $("panelEtiquetas").hidden = !enEtiquetas;
  // Cada modo conserva su propio texto en la barra
  $("buscar").value = enEtiquetas ? estado.filtroEtiquetas : estado.buscar;
  $("buscar").placeholder = enEtiquetas ? "Filtrar etiquetas, ej. frenos" : "Ej. balatas Versa, NGK, Corolla...";
  if (enEtiquetas) pintarEtiquetas();
  cargarProductos().catch((err) => mostrarToast(err.message, "error"));
}

function pintarProductos() {
  const cont = $("productos");
  const porEtiquetas = estado.modo === "etiquetas" && estado.seleccionadas.length > 0;
  // Solo productos que tengan TODAS las etiquetas seleccionadas
  const lista = porEtiquetas
    ? estado.productos.filter((p) => estado.seleccionadas.every((e) => (p.etiquetas ?? []).includes(e)))
    : estado.productos;

  $("resumen").textContent = porEtiquetas
    ? `${lista.length} coincidencia(s) con ${estado.seleccionadas.length} etiqueta(s) activa(s): ${estado.seleccionadas.join(", ")}`
    : `${lista.length} producto(s) encontrado(s)`;

  if (lista.length === 0) {
    cont.innerHTML = porEtiquetas
      ? `<p class="vacio">Ninguna refacción tiene todas esas etiquetas</p>`
      : `<p class="vacio">No encontramos refacciones con ese criterio.</p>`;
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
  if (estado.modo === "etiquetas") {
    estado.filtroEtiquetas = e.target.value.trim();
    pintarEtiquetas();
    return;
  }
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

$("chipsEtiquetas").addEventListener("click", (e) => {
  const boton = e.target.closest("[data-etiqueta]");
  if (boton) alternarEtiqueta(boton);
});

$("limpiarEtiquetas").addEventListener("click", () => {
  estado.seleccionadas = [];
  pintarEtiquetas();
  pintarProductos();
  $("buscar").focus(); // el botón Limpiar se oculta, se devuelve el foco a la barra
});

document.querySelectorAll("[data-modo]").forEach((b) =>
  b.addEventListener("click", () => cambiarModo(b.dataset.modo))
);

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

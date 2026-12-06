// Lógica de la tienda: catálogo, filtros y carrito (guardado en localStorage).

const estado = {
  productos: [],
  categoria: "",
  buscar: "",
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

async function cargarProductos() {
  const params = new URLSearchParams();
  if (estado.buscar) params.set("buscar", estado.buscar);
  if (estado.categoria) params.set("categoria", estado.categoria);
  estado.productos = await api(`/api/productos?${params}`);
  pintarProductos();
}

function pintarProductos() {
  const cont = $("productos");
  $("resumen").textContent = `${estado.productos.length} producto(s) encontrado(s)`;

  if (estado.productos.length === 0) {
    cont.innerHTML = `<p class="vacio">No encontramos refacciones con ese criterio.</p>`;
    return;
  }

  cont.innerHTML = estado.productos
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
cargarProductos().catch((err) => mostrarToast(err.message, "error"));

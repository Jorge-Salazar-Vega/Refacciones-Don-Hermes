// Panel de administración: CRUD de productos y consulta de pedidos.

const $ = (id) => document.getElementById(id);
let productos = [];

async function cargarInventario() {
  productos = await api("/api/productos");
  $("tablaProductos").innerHTML = productos
    .map(
      (p) => `
      <tr>
        <td>${p.id}</td>
        <td>${escapar(p.imagen)} ${escapar(p.nombre)}</td>
        <td>${escapar(p.categoria)}</td>
        <td>${escapar(p.marca)}</td>
        <td>${escapar((p.etiquetas ?? []).join(", "))}</td>
        <td class="precio-celda">${dinero(p.precio)}</td>
        <td class="${p.stock <= 0 ? "agotado" : p.stock < 5 ? "bajo" : ""}">${p.stock}</td>
        <td class="acciones-fila">
          <button class="btn btn-chico" data-editar="${p.id}">Editar</button>
          <button class="btn btn-chico btn-peligro" data-borrar="${p.id}">Eliminar</button>
        </td>
      </tr>`
    )
    .join("");

  const categorias = [...new Set(productos.map((p) => p.categoria))].sort();
  $("listaCategorias").innerHTML = categorias.map((c) => `<option value="${escapar(c)}">`).join("");
}

async function cargarPedidos() {
  const pedidos = await api("/api/pedidos");
  $("listaPedidos").innerHTML = pedidos.length
    ? pedidos
        .map(
          (p) => `
        <div class="pedido">
          <div class="pedido-cab">
            <strong>Pedido #${p.id}</strong>
            <span>${new Date(p.fecha).toLocaleString("es-MX")}</span>
          </div>
          <p>Cliente: ${escapar(p.cliente)} ${p.telefono ? `· Tel. ${escapar(p.telefono)}` : ""}</p>
          <ul>${p.items.map((i) => `<li>${i.cantidad} × ${escapar(i.nombre)} — ${dinero(i.precioUnitario * i.cantidad)}</li>`).join("")}</ul>
          <p class="pedido-total">Total: ${dinero(p.total)}</p>
        </div>`
        )
        .join("")
    : `<p class="vacio">Aún no hay pedidos.</p>`;
}

function limpiarFormulario() {
  $("formProducto").reset();
  $("prodId").value = "";
  $("tituloForm").textContent = "Agregar producto";
}

function editar(id) {
  const p = productos.find((x) => x.id === id);
  if (!p) return;
  $("prodId").value = p.id;
  $("prodNombre").value = p.nombre;
  $("prodCategoria").value = p.categoria;
  $("prodMarca").value = p.marca;
  $("prodCompat").value = p.compatibilidad;
  $("prodPrecio").value = p.precio;
  $("prodStock").value = p.stock;
  $("prodImagen").value = p.imagen;
  $("prodDescripcion").value = p.descripcion;
  $("prodEtiquetas").value = (p.etiquetas ?? []).join(", ");
  $("tituloForm").textContent = `Editar producto #${p.id}`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function guardar(e) {
  e.preventDefault();
  const id = $("prodId").value;
  const datos = {
    nombre: $("prodNombre").value.trim(),
    categoria: $("prodCategoria").value.trim(),
    marca: $("prodMarca").value.trim(),
    compatibilidad: $("prodCompat").value.trim(),
    precio: Number($("prodPrecio").value),
    stock: Number($("prodStock").value),
    imagen: $("prodImagen").value.trim(),
    descripcion: $("prodDescripcion").value.trim(),
    // El servidor normaliza (minúsculas, sin repetidas); aquí solo se separa por comas.
    etiquetas: $("prodEtiquetas").value.split(",").map((e) => e.trim()).filter(Boolean),
  };
  try {
    if (id) await api(`/api/productos/${id}`, { method: "PUT", body: JSON.stringify(datos) });
    else await api("/api/productos", { method: "POST", body: JSON.stringify(datos) });
    mostrarToast(id ? "Producto actualizado" : "Producto agregado");
    limpiarFormulario();
    cargarInventario();
  } catch (err) {
    mostrarToast(err.message, "error");
  }
}

async function borrar(id) {
  const p = productos.find((x) => x.id === id);
  if (!confirm(`¿Eliminar "${p?.nombre}"?`)) return;
  try {
    await api(`/api/productos/${id}`, { method: "DELETE" });
    mostrarToast("Producto eliminado");
    cargarInventario();
  } catch (err) {
    mostrarToast(err.message, "error");
  }
}

$("formProducto").addEventListener("submit", guardar);
$("btnCancelar").addEventListener("click", limpiarFormulario);
$("tablaProductos").addEventListener("click", (e) => {
  const ed = e.target.closest("[data-editar]");
  const bo = e.target.closest("[data-borrar]");
  if (ed) editar(Number(ed.dataset.editar));
  if (bo) borrar(Number(bo.dataset.borrar));
});

cargarInventario().catch((err) => mostrarToast(err.message, "error"));
cargarPedidos().catch((err) => mostrarToast(err.message, "error"));

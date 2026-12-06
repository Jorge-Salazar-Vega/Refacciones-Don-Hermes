# Refacciones El Pistón

Tienda de refacciones de autos. Backend en ASP.NET (.NET 10, Minimal API); frontend en HTML, CSS y JavaScript sin frameworks. La "base de datos" son archivos `.json`.

## Ejecutar

```powershell
dotnet run --urls http://localhost:5080
```

Abrir http://localhost:5080 (tienda) y http://localhost:5080/admin.html (administración).

## Estructura

| Ruta | Contenido |
|---|---|
| `Program.cs` | Endpoints de la API |
| `Models/Producto.cs` | Modelos `Producto`, `Pedido`, `PedidoItem` |
| `Data/JsonStore.cs` | Lectura/escritura del archivo JSON (con bloqueo) |
| `Data/productos.json` | Catálogo de productos |
| `Data/pedidos.json` | Pedidos realizados |
| `wwwroot/index.html` + `js/tienda.js` | Tienda: catálogo, búsqueda, filtros, carrito |
| `wwwroot/admin.html` + `js/admin.js` | Alta, edición y baja de productos; lista de pedidos |
| `wwwroot/js/comun.js` | Utilidades compartidas (fetch, moneda, avisos) |
| `wwwroot/css/styles.css` | Estilos |

## API

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/productos?buscar=&categoria=` | Lista productos (filtros opcionales) |
| GET | `/api/productos/{id}` | Un producto |
| POST | `/api/productos` | Crea producto |
| PUT | `/api/productos/{id}` | Actualiza producto |
| DELETE | `/api/productos/{id}` | Elimina producto |
| GET | `/api/categorias` | Categorías existentes |
| GET | `/api/pedidos` | Lista pedidos |
| POST | `/api/pedidos` | Crea pedido y descuenta stock |

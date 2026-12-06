# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Propósito

Es un proyecto simple que se usará en pruebas de una automatización para que Hermes reciba instrucciones desde Plane y él solo haga cambios en el proyecto. Es una tienda de refacciones de autos ("Refacciones El Pistón"); la interfaz, los datos y los comentarios del código están en español.

## Comandos

```powershell
dotnet build
dotnet run --urls http://localhost:5080
```

- Tienda: http://localhost:5080 — Administración: http://localhost:5080/admin.html
- Si el puerto está ocupado (por ejemplo, por otro `dotnet run` o el servidor de vista previa de `.claude/launch.json`), `dotnet run` falla con "address already in use": detén el otro proceso o usa otro puerto.
- No hay pruebas automatizadas ni linter configurados.
- Remoto: `origin` → github.com/Jorge-Salazar-Vega/Refacciones-Don-Hermes (público), rama `main`.

## Arquitectura

- **Backend:** ASP.NET Minimal API en .NET 10. Todos los endpoints están en `Program.cs` (`/api/productos` con CRUD, `/api/categorias`, `/api/pedidos`). No hay controladores, Entity Framework ni base de datos real.
- **"Base de datos" en JSON:** `Data/productos.json` y `Data/pedidos.json`, accedidos mediante `JsonStore<T>` (`Data/JsonStore.cs`), registrado como singleton por tipo. Cada escritura lee el archivo completo, aplica el cambio en memoria y lo reescribe bajo un `SemaphoreSlim`. Los archivos se leen desde `ContentRootPath/Data` (la carpeta del proyecto con `dotnet run`), no desde `bin/`; el `.csproj` evita que se copien a la salida.
  - `ModificarAsync` siempre guarda al terminar la función. Para abortar sin escribir, lanza una excepción dentro de la función (así lo hace `POST /api/pedidos` cuando falta stock).
  - El JSON usa camelCase y `UnsafeRelaxedJsonEscaping`: los acentos quedan legibles, pero los emojis del campo `imagen` se guardan como `\uD83D...` después de cualquier escritura desde la API.
  - Los IDs nuevos son `max(id) + 1`.
- **Crear un pedido** valida el stock de todos los artículos, lo descuenta en `productos.json` y luego agrega el pedido a `pedidos.json`, con el precio tomado del servidor (no del cliente).
- **Frontend:** HTML, CSS y JavaScript sin frameworks ni proceso de build, servidos desde `wwwroot/` con `UseDefaultFiles` y `UseStaticFiles`. `js/comun.js` (con `api()`, `dinero()`, `escapar()` y `mostrarToast()`) se carga antes del script de cada página: `tienda.js` en `index.html` y `admin.js` en `admin.html`. Cada uno define su propio `$`. El carrito vive en `localStorage` (clave `carrito`). El HTML se genera con template strings, así que todo texto que venga de datos debe pasar por `escapar()`.
- Los modelos (`Producto`, `Pedido`, `PedidoItem` y los records de entrada `NuevoPedido` y `NuevoPedidoItem`) están todos en `Models/Producto.cs`.

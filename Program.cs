using RefaccionesApp.Data;
using RefaccionesApp.Models;

var builder = WebApplication.CreateBuilder(args);

var carpetaDatos = Path.Combine(builder.Environment.ContentRootPath, "Data");
builder.Services.AddSingleton(new JsonStore<Producto>(Path.Combine(carpetaDatos, "productos.json")));
builder.Services.AddSingleton(new JsonStore<Pedido>(Path.Combine(carpetaDatos, "pedidos.json")));

var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();

// ---------------- Productos ----------------
var productos = app.MapGroup("/api/productos");

productos.MapGet("/", async (JsonStore<Producto> db, string? buscar, string? categoria) =>
{
    IEnumerable<Producto> lista = await db.LeerAsync();

    if (!string.IsNullOrWhiteSpace(categoria))
        lista = lista.Where(p => p.Categoria.Equals(categoria, StringComparison.OrdinalIgnoreCase));

    if (!string.IsNullOrWhiteSpace(buscar))
    {
        var q = buscar.Trim();
        lista = lista.Where(p =>
            p.Nombre.Contains(q, StringComparison.OrdinalIgnoreCase) ||
            p.Marca.Contains(q, StringComparison.OrdinalIgnoreCase) ||
            p.Compatibilidad.Contains(q, StringComparison.OrdinalIgnoreCase) ||
            p.Descripcion.Contains(q, StringComparison.OrdinalIgnoreCase));
    }

    return Results.Ok(lista);
});

productos.MapGet("/{id:int}", async (int id, JsonStore<Producto> db) =>
{
    var p = (await db.LeerAsync()).FirstOrDefault(x => x.Id == id);
    return p is null ? Results.NotFound() : Results.Ok(p);
});

productos.MapPost("/", async (Producto nuevo, JsonStore<Producto> db) =>
{
    var error = Validar(nuevo);
    if (error is not null) return Results.BadRequest(new { error });
    nuevo.Etiquetas = NormalizarEtiquetas(nuevo.Etiquetas);

    var creado = await db.ModificarAsync(lista =>
    {
        nuevo.Id = lista.Count == 0 ? 1 : lista.Max(x => x.Id) + 1;
        lista.Add(nuevo);
        return nuevo;
    });
    return Results.Created($"/api/productos/{creado.Id}", creado);
});

productos.MapPut("/{id:int}", async (int id, Producto datos, JsonStore<Producto> db) =>
{
    var error = Validar(datos);
    if (error is not null) return Results.BadRequest(new { error });
    datos.Etiquetas = NormalizarEtiquetas(datos.Etiquetas);

    var actualizado = await db.ModificarAsync(lista =>
    {
        var i = lista.FindIndex(x => x.Id == id);
        if (i < 0) return null;
        datos.Id = id;
        lista[i] = datos;
        return datos;
    });
    return actualizado is null ? Results.NotFound() : Results.Ok(actualizado);
});

productos.MapDelete("/{id:int}", async (int id, JsonStore<Producto> db) =>
{
    var borrados = await db.ModificarAsync(lista => lista.RemoveAll(x => x.Id == id));
    return borrados == 0 ? Results.NotFound() : Results.NoContent();
});

app.MapGet("/api/categorias", async (JsonStore<Producto> db) =>
    Results.Ok((await db.LeerAsync()).Select(p => p.Categoria).Distinct().OrderBy(c => c)));

// ---------------- Pedidos ----------------
app.MapGet("/api/pedidos", async (JsonStore<Pedido> db) =>
    Results.Ok((await db.LeerAsync()).OrderByDescending(p => p.Fecha)));

app.MapPost("/api/pedidos", async (NuevoPedido solicitud, JsonStore<Producto> dbProductos, JsonStore<Pedido> dbPedidos) =>
{
    if (string.IsNullOrWhiteSpace(solicitud.Cliente))
        return Results.BadRequest(new { error = "El nombre del cliente es obligatorio." });
    if (solicitud.Items is null || solicitud.Items.Count == 0 || solicitud.Items.Any(i => i.Cantidad <= 0))
        return Results.BadRequest(new { error = "El carrito está vacío o tiene cantidades inválidas." });

    List<PedidoItem> items;
    try
    {
        // Descuenta el stock; si algo falla se lanza excepción y el archivo no se modifica.
        items = await dbProductos.ModificarAsync(lista =>
        {
            var resultado = new List<PedidoItem>();
            foreach (var item in solicitud.Items)
            {
                var p = lista.FirstOrDefault(x => x.Id == item.ProductoId)
                        ?? throw new InvalidOperationException($"El producto {item.ProductoId} no existe.");
                if (p.Stock < item.Cantidad)
                    throw new InvalidOperationException($"Stock insuficiente para \"{p.Nombre}\" (disponible: {p.Stock}).");
                resultado.Add(new PedidoItem
                {
                    ProductoId = p.Id,
                    Nombre = p.Nombre,
                    Cantidad = item.Cantidad,
                    PrecioUnitario = p.Precio
                });
            }
            foreach (var r in resultado)
                lista.First(x => x.Id == r.ProductoId).Stock -= r.Cantidad;
            return resultado;
        });
    }
    catch (InvalidOperationException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }

    var pedido = await dbPedidos.ModificarAsync(lista =>
    {
        var p = new Pedido
        {
            Id = lista.Count == 0 ? 1 : lista.Max(x => x.Id) + 1,
            Fecha = DateTime.Now,
            Cliente = solicitud.Cliente.Trim(),
            Telefono = solicitud.Telefono?.Trim() ?? "",
            Items = items,
            Total = items.Sum(i => i.PrecioUnitario * i.Cantidad)
        };
        lista.Add(p);
        return p;
    });

    return Results.Created($"/api/pedidos/{pedido.Id}", pedido);
});

app.Run();

static string? Validar(Producto p)
{
    if (string.IsNullOrWhiteSpace(p.Nombre)) return "El nombre es obligatorio.";
    if (string.IsNullOrWhiteSpace(p.Categoria)) return "La categoría es obligatoria.";
    if (p.Precio < 0) return "El precio no puede ser negativo.";
    if (p.Stock < 0) return "El stock no puede ser negativo.";
    return null;
}

// Etiquetas en minúsculas, sin espacios sobrantes, sin vacías ni repetidas.
// La coma es el separador de etiquetas (así se editan en la administración),
// por eso una etiqueta nunca la contiene: "motor, gasolina" se guarda como dos.
// Si no vienen (o vienen en null), se guarda una lista vacía.
static List<string> NormalizarEtiquetas(List<string>? etiquetas) =>
    (etiquetas ?? new List<string>())
        .Where(e => e is not null)
        .SelectMany(e => e.Split(','))
        .Where(e => !string.IsNullOrWhiteSpace(e))
        .Select(e => e.Trim().ToLowerInvariant())
        .Distinct()
        .ToList();

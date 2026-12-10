using System.Security.Cryptography;
using System.Text.RegularExpressions;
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

    var erroresPago = ValidarPago(solicitud.Pago);
    if (erroresPago.Count > 0)
        return Results.BadRequest(new { error = "Los datos de pago no son válidos.", errores = erroresPago });

    // A partir de aquí la tarjeta ya es válida. Solo se conservan los últimos 4 dígitos.
    var numeroTarjeta = SoloDigitos(solicitud.Pago!.NumeroTarjeta);
    var ultimos4 = numeroTarjeta[^4..];
    var marca = MarcaTarjeta(numeroTarjeta)!;

    List<PedidoItem> items;
    decimal total;
    try
    {
        // Valida stock, cobra (simulado) y descuenta el stock. Si algo falla (stock o pago
        // rechazado) se lanza excepción dentro de ModificarAsync y el archivo no se modifica.
        (items, total) = await dbProductos.ModificarAsync(lista =>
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

            // El monto a cobrar sale de los precios del servidor y es el mismo que se guarda.
            var monto = resultado.Sum(i => i.PrecioUnitario * i.Cantidad);
            var motivoRechazo = SimularCobro(numeroTarjeta, monto);
            if (motivoRechazo is not null)
                throw new PagoRechazadoException(motivoRechazo);

            foreach (var r in resultado)
                lista.First(x => x.Id == r.ProductoId).Stock -= r.Cantidad;
            return (resultado, monto);
        });
    }
    catch (PagoRechazadoException ex)
    {
        return Results.Json(new { error = ex.Message }, statusCode: StatusCodes.Status402PaymentRequired);
    }
    catch (InvalidOperationException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }

    var pago = new PagoPedido
    {
        Estado = "aprobado",
        Marca = marca,
        Ultimos4 = ultimos4,
        Referencia = "SIM-" + RandomNumberGenerator.GetString("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", 8),
        Fecha = DateTimeOffset.Now.ToString("o")
    };

    var pedido = await dbPedidos.ModificarAsync(lista =>
    {
        var p = new Pedido
        {
            Id = lista.Count == 0 ? 1 : lista.Max(x => x.Id) + 1,
            Fecha = DateTime.Now,
            Cliente = solicitud.Cliente.Trim(),
            Telefono = solicitud.Telefono?.Trim() ?? "",
            Items = items,
            Total = total,
            Pago = pago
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

// ---------------- Pago simulado ----------------

// Valida los datos de la tarjeta. Devuelve un mensaje por cada campo inválido (vacío si todo está bien).
// Los mensajes nunca incluyen el número ni el CVV recibidos.
static Dictionary<string, string> ValidarPago(NuevoPago? pago)
{
    var errores = new Dictionary<string, string>();
    if (pago is null)
    {
        errores["pago"] = "Los datos de pago son obligatorios.";
        return errores;
    }

    if (string.IsNullOrWhiteSpace(pago.Titular))
        errores["titular"] = "El titular de la tarjeta es obligatorio.";

    // Se aceptan espacios y guiones como separadores visuales.
    var numero = (pago.NumeroTarjeta ?? "").Replace(" ", "").Replace("-", "");
    if (numero.Length < 13 || numero.Length > 19 || !numero.All(char.IsAsciiDigit))
        errores["numeroTarjeta"] = "El número de tarjeta debe tener de 13 a 19 dígitos.";
    else if (!PasaLuhn(numero))
        errores["numeroTarjeta"] = "El número de tarjeta no es válido.";
    else if (MarcaTarjeta(numero) is null)
        errores["numeroTarjeta"] = "Solo se aceptan tarjetas Visa, Mastercard o American Express.";

    var vencimiento = (pago.Vencimiento ?? "").Trim();
    var partes = Regex.Match(vencimiento, @"^(0[1-9]|1[0-2])/([0-9]{2})$");
    if (!partes.Success)
        errores["vencimiento"] = "El vencimiento debe tener el formato MM/AA.";
    else
    {
        // La tarjeta es válida hasta el último día de su mes de vencimiento.
        var mes = int.Parse(partes.Groups[1].Value);
        var anio = 2000 + int.Parse(partes.Groups[2].Value);
        var hoy = DateTime.Today;
        if (anio < hoy.Year || (anio == hoy.Year && mes < hoy.Month))
            errores["vencimiento"] = "La tarjeta está vencida.";
    }

    var cvv = (pago.Cvv ?? "").Trim();
    if (cvv.Length is < 3 or > 4 || !cvv.All(char.IsAsciiDigit))
        errores["cvv"] = "El CVV debe tener 3 o 4 dígitos.";

    return errores;
}

static string SoloDigitos(string? texto) => new((texto ?? "").Where(char.IsAsciiDigit).ToArray());

// Algoritmo de Luhn (dígito verificador de tarjetas).
static bool PasaLuhn(string numero)
{
    var suma = 0;
    var duplicar = false;
    for (var i = numero.Length - 1; i >= 0; i--)
    {
        var d = numero[i] - '0';
        if (duplicar)
        {
            d *= 2;
            if (d > 9) d -= 9;
        }
        suma += d;
        duplicar = !duplicar;
    }
    return suma % 10 == 0;
}

// Marca según el prefijo (IIN) y la longitud; null si no es una marca aceptada.
// Visa: 4, con 13, 16 o 19 dígitos. Mastercard: 51-55 o 2221-2720, con 16 dígitos.
// American Express: 34 o 37, con 15 dígitos. Espera solo dígitos ASCII.
static string? MarcaTarjeta(string numero)
{
    if (numero.Length is 13 or 16 or 19 && numero[0] == '4')
        return "Visa";
    if (numero.Length == 16)
    {
        var p2 = int.Parse(numero[..2]);
        var p4 = int.Parse(numero[..4]);
        if (p2 is >= 51 and <= 55 || p4 is >= 2221 and <= 2720)
            return "Mastercard";
    }
    if (numero.Length == 15 && (numero.StartsWith("34") || numero.StartsWith("37")))
        return "American Express";
    return null;
}

// Simula el cobro de "monto" (el total calculado en el servidor).
// Devuelve el motivo de rechazo, o null si el pago se aprueba.
static string? SimularCobro(string numero, decimal monto)
{
    if (numero.EndsWith("0002")) return "Fondos insuficientes";
    if (numero.EndsWith("0069")) return "Tarjeta vencida o bloqueada";
    return null;
}

/// <summary>Se lanza dentro de ModificarAsync para abortar el pedido sin escribir nada.</summary>
class PagoRechazadoException(string motivo) : Exception(motivo);

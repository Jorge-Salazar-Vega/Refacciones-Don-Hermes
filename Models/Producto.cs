namespace RefaccionesApp.Models;

public class Producto
{
    public int Id { get; set; }
    public string Nombre { get; set; } = "";
    public string Categoria { get; set; } = "";
    public string Marca { get; set; } = "";
    public string Compatibilidad { get; set; } = "";
    public decimal Precio { get; set; }
    public int Stock { get; set; }
    public string Descripcion { get; set; } = "";
    public string Imagen { get; set; } = "";
    public List<string> Etiquetas { get; set; } = new();
}

public class Pedido
{
    public int Id { get; set; }
    public DateTime Fecha { get; set; }
    public string Cliente { get; set; } = "";
    public string Telefono { get; set; } = "";
    public List<PedidoItem> Items { get; set; } = new();
    public decimal Total { get; set; }
    // Pago simulado con tarjeta; null en los pedidos anteriores a la pasarela.
    public PagoPedido? Pago { get; set; }
}

/// <summary>
/// Pago guardado junto al pedido. Nunca contiene el número completo de la tarjeta
/// ni el CVV: solo los últimos 4 dígitos.
/// </summary>
public class PagoPedido
{
    public string Estado { get; set; } = "";      // "aprobado"
    public string Marca { get; set; } = "";       // Visa | Mastercard | American Express
    public string Ultimos4 { get; set; } = "";
    public string Referencia { get; set; } = "";  // SIM-XXXXXXXX
    public string Fecha { get; set; } = "";       // ISO 8601
}

public class PedidoItem
{
    public int ProductoId { get; set; }
    public string Nombre { get; set; } = "";
    public int Cantidad { get; set; }
    public decimal PrecioUnitario { get; set; }
}

public record NuevoPedido(string Cliente, string Telefono, List<NuevoPedidoItem> Items, NuevoPago? Pago);
public record NuevoPedidoItem(int ProductoId, int Cantidad);

// Datos de tarjeta que envía el cliente. Solo viven en memoria durante la petición.
public record NuevoPago(string? Titular, string? NumeroTarjeta, string? Vencimiento, string? Cvv)
{
    // Evita que el número completo o el CVV aparezcan si el record se imprime en un log.
    public override string ToString() => $"NuevoPago {{ Titular = {Titular} }}";
}

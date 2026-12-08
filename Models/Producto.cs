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
}

public class PedidoItem
{
    public int ProductoId { get; set; }
    public string Nombre { get; set; } = "";
    public int Cantidad { get; set; }
    public decimal PrecioUnitario { get; set; }
}

public record NuevoPedido(string Cliente, string Telefono, List<NuevoPedidoItem> Items);
public record NuevoPedidoItem(int ProductoId, int Cantidad);

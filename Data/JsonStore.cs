using System.Text.Encodings.Web;
using System.Text.Json;

namespace RefaccionesApp.Data;

/// <summary>
/// "Base de datos" sencilla basada en un archivo .json.
/// Lee la lista completa, la modifica en memoria y la vuelve a escribir.
/// </summary>
public class JsonStore<T>
{
    private static readonly JsonSerializerOptions Opciones = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        // Mantiene acentos y emojis legibles en el archivo .json
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    private readonly string _ruta;
    private readonly SemaphoreSlim _lock = new(1, 1);

    public JsonStore(string ruta)
    {
        _ruta = ruta;
        if (!File.Exists(_ruta))
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_ruta)!);
            File.WriteAllText(_ruta, "[]");
        }
    }

    public async Task<List<T>> LeerAsync()
    {
        await _lock.WaitAsync();
        try { return await LeerSinLockAsync(); }
        finally { _lock.Release(); }
    }

    /// <summary>Lee, aplica un cambio y guarda, todo de forma atómica.</summary>
    public async Task<TResult> ModificarAsync<TResult>(Func<List<T>, TResult> cambio)
    {
        await _lock.WaitAsync();
        try
        {
            var lista = await LeerSinLockAsync();
            var resultado = cambio(lista);
            await File.WriteAllTextAsync(_ruta, JsonSerializer.Serialize(lista, Opciones));
            return resultado;
        }
        finally { _lock.Release(); }
    }

    private async Task<List<T>> LeerSinLockAsync()
    {
        var json = await File.ReadAllTextAsync(_ruta);
        return JsonSerializer.Deserialize<List<T>>(json, Opciones) ?? new List<T>();
    }
}

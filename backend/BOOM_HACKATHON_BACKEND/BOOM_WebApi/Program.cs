using Ardalis.Specification;
using BOOM_HACKATHON_BACKEND.Application.Parts;
using BOOM_HACKATHON_BACKEND.Application.Pipeline;
using BOOM_HACKATHON_BACKEND.Infrastructure;
using BOOM_WebApi;
using MediatR;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddAuthorization();
builder.Services.AddMediatR(options => options.RegisterServicesFromAssembly(typeof(GetPartsHandler).Assembly));
builder.Services.AddDbContext<MainDatabaseContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DbContext") ?? "Host=localhost;Database=boom"));
builder.Services.AddScoped(typeof(IRepositoryBase<>), typeof(AppRepository<>));
builder.Services.AddScoped<IPipelineStore, PipelineStore>();
builder.Services.AddHttpClient<AiClient>(client => client.Timeout = Timeout.InfiniteTimeSpan);
builder.Services.AddScoped<IPipelineAi>(services => services.GetRequiredService<AiClient>());
builder.Services.AddScoped<PipelineService>();
builder.Services.AddSingleton<PipelineWakeup>();
builder.Services.AddHostedService<PipelineWorker>();

var app = builder.Build();
if (app.Configuration.GetValue<bool>("Database:ApplyMigrationsOnStartup"))
{
    await using var scope = app.Services.CreateAsyncScope();
    var database = scope.ServiceProvider.GetRequiredService<MainDatabaseContext>();
    await database.Database.MigrateAsync();
}
var logger = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("UnhandledException");
app.Use(async (context, next) =>
{
    try { await next(context); }
    catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested) { }
    catch (Exception exception)
    {
        logger.LogError(exception, "Unhandled request failure for {Method} {Path}", context.Request.Method, context.Request.Path);
        if (context.Response.HasStarted) throw;
        context.Response.Clear();
        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        context.Response.ContentType = "application/json";
        await context.Response.WriteAsJsonAsync(new { error = "An unexpected server error occurred." });
    }
});
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
app.UseWebSockets();
app.UseAuthorization();
app.MapControllers();
app.Run();

public partial class Program;

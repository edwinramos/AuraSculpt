using AuraSculpt.Domain.Users;
using AuraSculpt.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Respawn;
using Xunit;

namespace AuraSculpt.Api.Tests.Infrastructure;

public sealed class DatabaseFixture : IAsyncLifetime
{
    private Respawner? _respawner;
    private bool _ready;

    public string ConnectionString { get; }

    public DatabaseFixture()
    {
        ConnectionString = Environment.GetEnvironmentVariable("TEST_DATABASE_CONNECTION")
            ?? "Host=localhost;Port=55432;Database=aurasculpt_tests;Username=postgres;Password=test-db-password-123";
    }

    public async Task InitializeAsync()
    {
        await EnsureDatabaseAsync();
    }

    public async Task PrepareAsync(IServiceProvider services)
    {
        if (_ready) return;

        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.MigrateAsync();

        await using var connection = new NpgsqlConnection(ConnectionString);
        await connection.OpenAsync();
        _respawner = await Respawner.CreateAsync(connection, new RespawnerOptions
        {
            DbAdapter = DbAdapter.Postgres,
            TablesToIgnore = [new Respawn.Graph.Table("__ef_migrations")]
        });
        _ready = true;
    }

    public Task DisposeAsync() => Task.CompletedTask;

    public async Task ResetAsync()
    {
        if (_respawner is null) throw new InvalidOperationException("DatabaseFixture no está inicializado.");
        await using var connection = new NpgsqlConnection(ConnectionString);
        await connection.OpenAsync();
        await _respawner.ResetAsync(connection);
    }

    public async Task SeedAdminAsync(WebApplicationFactory<Program> factory)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        if (await db.Users.AnyAsync()) return;

        db.Users.Add(new User
        {
            DocumentId = TestConfig.AdminDocument,
            FullName = "Admin Test",
            Email = "admin@test.local",
            PasswordHash = PasswordHasher.Hash(TestConfig.AdminPassword),
            Role = UserRole.Admin,
            IsActive = true
        });
        await db.SaveChangesAsync();
    }

    private async Task EnsureDatabaseAsync()
    {
        var builder = new NpgsqlConnectionStringBuilder(ConnectionString);
        var database = builder.Database ?? "aurasculpt_tests";

        builder.Database = "postgres";
        await using var connection = new NpgsqlConnection(builder.ConnectionString);
        await connection.OpenAsync();

        await using var check = new NpgsqlCommand("SELECT 1 FROM pg_database WHERE datname = @name", connection);
        check.Parameters.AddWithValue("name", database);
        var exists = await check.ExecuteScalarAsync() is not null;

        if (exists) return;

        await using var create = new NpgsqlCommand($"CREATE DATABASE \"{database.Replace("\"", "\"\"")}\"", connection);
        await create.ExecuteNonQueryAsync();
    }
}
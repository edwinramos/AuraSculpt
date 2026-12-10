using AuraSculpt.Api.Tests.Infrastructure;
using Xunit;

namespace AuraSculpt.Api.Tests;

[CollectionDefinition("ApiTests")]
public sealed class ApiTestsCollection : ICollectionFixture<DatabaseFixture>
{
}
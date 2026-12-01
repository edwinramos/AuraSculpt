# syntax=docker/dockerfile:1
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Restaurar primero (mejor uso de caché de capas)
COPY api/global.json api/AuraSculpt.slnx ./
COPY api/src/AuraSculpt.Domain/*.csproj api/src/AuraSculpt.Domain/
COPY api/src/AuraSculpt.Application/*.csproj api/src/AuraSculpt.Application/
COPY api/src/AuraSculpt.Infrastructure/*.csproj api/src/AuraSculpt.Infrastructure/
COPY api/src/AuraSculpt.Api/*.csproj api/src/AuraSculpt.Api/
RUN dotnet restore api/src/AuraSculpt.Api/AuraSculpt.Api.csproj

COPY api/src/ api/src/
RUN dotnet publish api/src/AuraSculpt.Api/AuraSculpt.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "AuraSculpt.Api.dll"]

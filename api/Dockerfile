# syntax=docker/dockerfile:1
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Restaurar primero (mejor uso de caché de capas)
COPY global.json AuraSculpt.slnx ./
COPY src/AuraSculpt.Domain/*.csproj src/AuraSculpt.Domain/
COPY src/AuraSculpt.Application/*.csproj src/AuraSculpt.Application/
COPY src/AuraSculpt.Infrastructure/*.csproj src/AuraSculpt.Infrastructure/
COPY src/AuraSculpt.Api/*.csproj src/AuraSculpt.Api/
RUN dotnet restore src/AuraSculpt.Api/AuraSculpt.Api.csproj

COPY src/ src/
RUN dotnet publish src/AuraSculpt.Api/AuraSculpt.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "AuraSculpt.Api.dll"]

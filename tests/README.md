# Pruebas de AuraSculpt

## Estado actual

- **35 pruebas** en total: **9 de dominio** y **26 de integración de la API**.
- Las de integración usan PostgreSQL real, EF Core con migraciones, JWT y los endpoints HTTP; el envío de correo es un fake, así que no se necesita Resend ni internet.
- El banco de pruebas se resetea por test con Respawn; no se tocan datos de clínicas.
- Cobertura: `coverlet.collector` está configurado y la CI publica los archivos `.trx` y `coverage.cobertura.xml` como artefacto.

### Cobertura de dominio (última ejecución)

| Área | Pruebas |
| --- | --- |
| `MedicalSupply`: stock promedio, deducción y límite en 0 | 2 |
| `Appointment`: abono 50/100, verificación, cierre y suministros | 3 |
| `SupplierPurchase`: ITBIS 18%, totales, compra al contado | 2 |
| `PasswordHasher`: hash/verificación y sal | 2 |

### Cobertura de integración de la API

| Flujo | Pruebas |
| --- | --- |
| Bootstrap de administrador (token, un solo uso, contraseña corta) | 2 |
| Registro anónimo 401; Admin crea Médico 201; Médico no crea Admin 403; contraseña corta 400 | 3 |
| Login con contraseña incorrecta y rate limiting 429 | 2 |
| CORS permitido/bloqueado, OpenAPI deshabilitado y health | 2 |
| Abono → verificación → cierre, descuento de inventario y libro diario | 1 |
| Cita con tratamiento inexistente → 400 | 1 |
| Compra: stock, ITBIS, pago y que una compra pagada no se vuelve a pagar | 1 |
| Validador de configuración de producción (válida y valores de ejemplo) | 5 |
| Auditoría y métricas (ciclo de vida cita/compra, OTP/login, lectura de voucher, `/metrics`) | 4 |

## Requisitos

- Docker y el contenedor oficial de .NET 10 (`mcr.microsoft.com/dotnet/sdk:10.0`). El host de trabajo no tiene `dotnet` instalado.
- PostgreSQL de pruebas en `localhost:55432` (o apunta `TEST_DATABASE_CONNECTION` a otro servidor).
- No se requiere Resend, ni acceso a internet, ni datos demo.

## Base de datos de pruebas

```bash
docker run -d --name aura-test-db \
  -e POSTGRES_PASSWORD=test-db-password-123 \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_DB=aurasculpt_tests \
  -p 55432:5432 postgres:17-alpine
```

La primera ejecución aplica las migraciones y crea el esquema. Cada test reinicia la base mediante Respawn.

## Ejecutar todas las pruebas

```bash
docker run --rm --network host \
  -v "$PWD":/src -w /src \
  -e TEST_DATABASE_CONNECTION="Host=localhost;Port=55432;Database=aurasculpt_tests;Username=postgres;Password=test-db-password-123" \
  mcr.microsoft.com/dotnet/sdk:10.0 sh -c '
    dotnet test tests/AuraSculpt.Domain.Tests/AuraSculpt.Domain.Tests.csproj \
      --configuration Release \
      --logger "console;verbosity=normal" \
      --collect:"XPlat Code Coverage" \
      --results-directory TestResults/domain &&
    dotnet test tests/AuraSculpt.Api.Tests/AuraSculpt.Api.Tests.csproj \
      --configuration Release \
      --logger "console;verbosity=normal" \
      --collect:"XPlat Code Coverage" \
      --results-directory TestResults/api
  '
```

Los resultados `.trx` y la cobertura quedan en `TestResults/`. El comando de CI usa el mismo esquema con un servicio Postgres en `localhost:5432`.

## Pruebas de unidad (dominio)

Se ejecutan sin base de datos y validan reglas puras:

- Promedio ponderado de costo al recibir mercancía.
- `DeductStock` no deja stock negativo: clampa a 0 (comportamiento actual, cubierto por prueba).
- Abono del 50% y del 100%, verificación, cierre con suministros.
- ITBIS 18% en compras, totales y compra al contado pagada de inmediato.
- Hash de contraseña y sal.

## Pruebas de integración (API)

- Arranque en Production con configuración de test (JWT, portal, Resend, CORS, bootstrap).
- Bootstrap crea un solo Admin; repetir devuelve 409; contraseña corta 400.
- Registro anónimo 401; Admin crea Médico 201; Médico recibe 403 al crear Admin.
- Login fallido 401; la séptima intentona en el minuto devuelve 429.
- CORS: origen permitido recibe cabeceras; origen externo no recibe `Access-Control-Allow-Origin`.
- OpenAPI deshabilitado en Production; `/health` 200.
- Cita de 10 000 DOP con 50% de abono: 5 000/5 000; verificar; cerrar con 2 vialidades; stock 5→3; libro diario con 5 000 de abono, 5 000 de saldo, 2 vials y 20 USD de costo.
- Compra a 30 días: 4 × 10 = 40, ITBIS 7,20, total 47,20; stock 0→4; marcar pagada; repetir devuelve 400.
- Validador de producción rechaza JWT de desarrollo, CORS localhost, clave de Resend de ejemplo y conexión con `cambia-esto`.
- Auditoría append-only: ciclo de vida de cita/compra con actor Admin, login fallido/exitoso, OTP solicitud/verificación fallida/verificación, lectura de voucher por staff y `/metrics`; los eventos no contienen PII.
- Roles DGII: Admin/Contador acceden al módulo y endpoints; Médico/Recepcionista reciben 403.
- El middleware `AuditSensitiveReadMiddleware` audita `GET` de vouchers 200 con el actor y el canal; si la escritura falla, la lectura se completa y se incrementa `audit_write_failures_total`.

## Notas de comportamiento

- `MedicalSupply.DeductStock` usa `Math.Max(0, ...)`; una cita con más cantidad que la disponible no lanza excepción, deja el stock en 0. Está documentado por prueba; si el negocio exige rechazar la operación, es un cambio de dominio y test, no un bug de test.
- `SupplierPurchase.Create` con `PaymentTerm.Cash` deja la compra como `Paid` de inmediato; la prueba lo refleja. El flujo de pago posterior aplica a compras a crédito.
- El fake de correo captura los mensajes y el código OTP de 6 dígitos; los tests de portal pueden usarlo sin enviar correo.

## CI

`.github/workflows/ci.yml` ejecuta en PRs y pushes a `main`/`master`:

1. Restaurar, compilar y probar la solución .NET con un servicio PostgreSQL 17.
2. Publicar resultados TRX y cobertura como artefacto.
3. Compilar `clinic-web` y `patient-mobile` con `npm ci` y `npm run build`.

El repo aún no tiene remoto configurado; cuando el repo privado esté disponible, se puede habilitar este workflow y activar la protección de rama exigendo el check verde.
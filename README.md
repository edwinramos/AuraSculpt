# AuraSculpt Clinical Suite

Plataforma integral de gestión clínica, agenda multi-cabina, validación de abonos/pagos, control de inventario de viales, compras a proveedores, libro contable y portal web móvil para pacientes del consultorio de **Armonización Facial (Dr. Milton Herrera)**.

---

## Arquitectura del Monorepo

```text
AuraSculpt/
├── api/                           # Backend .NET 10 (Minimal API + MediatR + EF Core + PostgreSQL 17)
│   ├── AuraSculpt.slnx
│   ├── Dockerfile
│   └── src/
│       ├── AuraSculpt.Domain/
│       ├── AuraSculpt.Application/
│       ├── AuraSculpt.Infrastructure/
│       └── AuraSculpt.Api/
├── clinic-web/                    # App Web del Consultorio (React 19 + TypeScript + Vite + Tailwind)
│   ├── Dockerfile
│   ├── nginx.conf
│   └── src/
├── patient-mobile/                # Portal Web Móvil del Paciente (React 19 + TypeScript + Vite, mobile-first)
│   ├── Dockerfile
│   ├── nginx.conf
│   └── src/
├── prototypes/                    # Paquetes de diseño de referencia (.zip)
├── docker-compose.yml             # Base de producción (db + migrate + api + web + patient-web)
├── docker-compose.override.yml    # Desarrollo local (Development + puertos)
├── docker-compose.prod.yml        # Borde TLS Caddy para producción
├── docker-compose.observability.yml # Opcional: Prometheus + Grafana (solo loopback)
├── observability/                 # Config de Prometheus, alertas y panel Grafana
├── Caddyfile                      # TLS/HSTS/redirección para producción
└── .env.example                   # Plantilla de variables de entorno
```

---

## 1. Levantar todo en Docker

**Desarrollo local** (auto-carga `docker-compose.override.yml`: Development, migraciones/seed y puertos):
```powershell
cd D:\Projects\AuraSculpt
docker compose up -d --build
```

**Producción** (sin puertos de api/db en el host; Caddy termina TLS y aplica HSTS):
```powershell
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```
Requiere `.env` con secretos reales y dominios; ver el apartado 5.

Servicios en local:

| Servicio | Contenedor | URL Local | Descripción |
|---|---|---|---|
| **Base de datos** | `aurasculpt-db` | `localhost:5433` | PostgreSQL 17 (`aurasculpt` / `aurasculpt_dev`) |
| **API .NET 10** | `aurasculpt-api` | `http://localhost:5080` | Minimal API; OpenAPI solo en Development |
| **App Clínica** | `aurasculpt-web` | `http://localhost:5173` | Panel operativo (Nginx + proxy `/api/`) |
| **Portal Paciente** | `aurasculpt-patient-web` | `http://localhost:8081` | App web móvil (Nginx + proxy `/api/`) |

- **Health Check API:** `http://localhost:5080/health`
- **OpenAPI JSON (solo Development):** `http://localhost:5080/openapi/v1.json` (en producción devuelve 404)

### Variables de entorno relevantes (`docker-compose.yml` / `.env`)

- `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`
- `API_PORT` (`5080`), `WEB_PORT` (`5173`), `PATIENT_WEB_PORT` (`8081`)
- `JWT_SECRET` (clave HMAC de mínimo 32 caracteres para sesión del personal)
- `JWT_EXPIRY_MINUTES` (`480` por defecto)
- `PATIENT_PORTAL_TOKEN_SECRET` (clave HMAC-SHA256 para tokens del portal de pacientes)

---

## 2. Desarrollo Local (Sin Docker para Frontend)

Si deseas correr los frontends con Vite hot-reload mientras la base de datos y API corren en Docker:

```powershell
# App del Consultorio (http://localhost:5173)
cd D:\Projects\AuraSculpt\clinic-web
npm install
npm run dev

# Portal del Paciente (http://localhost:8081)
cd D:\Projects\AuraSculpt\patient-mobile
npm install
npm run dev
```

---

## 3. Autenticación y Roles del Consultorio (`clinic-web`)

Todos los endpoints del consultorio (`/api/*`) están protegidos mediante **JWT Bearer** y políticas por rol (`ClinicAdmin`, `ClinicStaff`).

- **Roles soportados:** `Admin`, `Medico`, `Recepcionista`, `Contador`.
- **Desarrollo:** el seeder crea el Admin inicial `000-0000000-0` / `admin123` solo con `ASPNETCORE_ENVIRONMENT=Development`.
- **Producción:** no hay seed. El primer Admin se crea con `POST /api/auth/bootstrap` (requiere `Bootstrap__Token` y cero usuarios); una vez creado, el endpoint devuelve 409.
- **Gestión de personal:** `/api/auth/register` exige rol `Admin` (antes era público y permitía crear un Admin anónimo). Desde **Usuarios y Roles** (`UsersView`) un Admin crea cuentas y activa/desactiva accesos (`/api/auth/users/{id}/toggle-active`).
- **Contraseñas:** mínimo 10 caracteres para usuarios nuevos y bootstrap.

### Módulos de `clinic-web`

1. **Agenda (`AgendaCalendarView`):** vistas **Día** (por cabina), **Semana**, **Mes**, **Lista** y **Todas**; KPIs por etapa de pago (*Agendadas sin abono*, *Abonadas 50%*, *Pago completo 100%*); ficha operativa paso a paso, cambio de cabina/horario (bloqueado en citas completadas/canceladas) y liquidación con descuento de vial.
2. **Seguimiento de Citas (`AppointmentTrackingView`):** bandeja de citas pendientes de validar pago inicial (abono 50% o pago completo 100%), inspección del comprobante subido por el paciente y enlace directo `wa.me`.
3. **Pacientes (`PatientsView`):** directorio maestro-detalle, consentimiento Ley 172-13, autorización de fotografías para redes sociales, historial de citas y trazabilidad de lotes/viales aplicados.
4. **Inventario & Compras (`InventoryAndPurchasesView` / `PurchasesView`):** kárdex de viales/insumos en refrigerador, registro de compras al contado o a crédito (30 días) con ITBIS (18%) y actualización automática de stock. Las compras **Pagadas** quedan bloqueadas contra edición (solo consulta en modal de lectura).
5. **Caja & Contabilidad (`FinanceLedgerView`):** libro de movimientos individuales (abonos 50%, pagos completos 100%, saldos liquidados en cabina y compras pagadas a proveedores) con filtros y exportación CSV.
6. **Catálogo, Cabinas & Cuentas (`ClinicViews`):** CRUD dinámico de cabinas/consultorios, cuentas bancarias receptoras (DOP/USD) y catálogo de procedimientos con switch de activación y modalidad `50%` vs `100%`.
7. **Usuarios y Roles (`UsersView`):** administración del personal del consultorio (solo `Admin`).

---

## 4. Portal del Paciente (`patient-mobile`) · Mobile-first

App React 19 + TypeScript + Vite diseñada para móvil (en tablet/desktop se centra con ancho máx. `560px`), conectada a la misma API .NET 10.

### Flujo del paciente

- **Inicio de sesión / Registro:** `POST /api/patient-portal/auth/login` (por teléfono) y `POST /api/patient-portal/auth/register` (registro anónimo con selector de país de 21 indicativos, Rep. Dominicana por defecto).
- **Seguridad de sesión:** token HMAC-SHA256 (`PatientPortal:TokenSecret`, vigencia 7 días) bajo esquema `PatientBearer`. Cada consulta filtra estrictamente por el `PatientId` extraído del token (aislamiento entre pacientes; no da acceso a rutas del consultorio).
- **Teléfonos de prueba del seeder:** `18295550199` (Camila), `18095550241` (Marcos), `18095550412` (Ana Sofía).
- **Disponibilidad real y reservas:** `GET /api/patient-portal/availability?date=YYYY-MM-DD` calcula bloques reales de 30 min (`08:00–17:00` en zona `America/Santo_Domingo`), excluyendo horarios ocupados y respetando mínimo 2 horas de antelación.
- **Comprobantes (`appointment_vouchers`):** subida de imagen JPG/PNG/WebP/GIF (máx. 8 MB) vía `multipart/form-data`, almacenada en `bytea` en PostgreSQL y consultable tanto desde el portal como desde la clínica (`GET /api/appointments/{id}/voucher`). En consultas de pago 100% el comprobante es obligatorio al agendar.

### Endpoints del Portal del Paciente

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/patient-portal/auth/login/otp/request` | Solicita un código OTP de 6 dígitos al correo del paciente (público) |
| `POST` | `/api/patient-portal/auth/register/otp/request` | Registra/actualiza al paciente y solicita su código OTP (público) |
| `POST` | `/api/patient-portal/auth/otp/verify` | Verifica el código y emite la sesión del portal (público) |
| `GET` | `/api/patient-portal/me` | Perfil del paciente autenticado |
| `GET` | `/api/patient-portal/appointments` | Citas del paciente autenticado |
| `GET` | `/api/patient-portal/treatments` | Catálogo activo de procedimientos (público) |
| `GET` | `/api/patient-portal/deposit-accounts` | Cuentas DOP para transferir abonos (público) |
| `GET` | `/api/patient-portal/availability?date=YYYY-MM-DD` | Horarios disponibles reales (público) |
| `POST` | `/api/patient-portal/appointments` | Reservar cita (`multipart/form-data`) |
| `POST` | `/api/patient-portal/appointments/{id}/voucher` | Subir o reemplazar imagen del comprobante |
| `GET` | `/api/patient-portal/appointments/{id}/voucher` | Descargar comprobante propio |
| `GET` | `/api/appointments/{id}/voucher` | Descargar comprobante desde la app clínica |

La verificación OTP es por **correo** mediante Resend. El código se guarda hasheado (HMAC-SHA256 con `PatientPortal:Otp:Pepper`), expira en 5 minutos, se limita a 5 intentos y 5 envíos/hora por teléfono/correo, y la respuesta no revela si un correo existe. En local, `Resend:DevLogOtp=true` imprime el código en los logs del API; en producción configura `Resend:ApiKey`, `Resend:From` (dominio verificado en Resend) y `PatientPortal:Otp:Pepper` (32+ caracteres) y **deja de usar `DevLogOtp`**.

---

## 5. Auditoría y métricas (Fase 3)

### Auditoría append-only

- Tabla `audit_events` (migración `20261210114215_AddAuditEvents`) con `occurred_at`, actor (ID/nombre/rol), clínica, acción, entidad/tipo/ID, resultado, severidad, IP/user-agent, request/trace id y `metadata_json`.
- Las mutaciones críticas (citas, inventario, compras, pacientes, OTP y usuarios) se escriben **en la misma transacción** mediante un interceptor de EF `SaveChanges`; la aplicación no ejecuta `UPDATE/DELETE` sobre `audit_events`.
- Login (éxito/fallo), OTP del portal (solicitud, verificación fallida/éxita) y lecturas de comprobantes (`GET /api/appointments/{id}/voucher` y el equivalente del portal) quedan registradas con el actor y el canal (`staff`/`patient_portal`).
- El payload no incluye PII: sin contraseñas, correos, teléfonos ni valores clínicos. Las escrituras explícitas de OTP/lecturas fallan abiertas (la operación ya terminó) y conmutan `audit_write_failures_total`; las mutaciones fallan cerradas (rollback/5xx).
- Consulta rápida:
  ```sql
  SELECT occurred_at, actor_name, actor_role, action, entity_type, outcome
  FROM audit_events
  ORDER BY occurred_at DESC
  LIMIT 50;
  ```
- Pendiente de definir: retención, cifrado en reposo y protección física; la auditoría no sustituye un backup.

### Métricas y `/metrics`

- `BusinessMetrics` (contadores de negocio) y la instrumentación HTTP de OpenTelemetry se exponen en `GET /metrics` en formato Prometheus. Incluye logins/OTP, citas (creadas/verificadas/completadas), inventario (uso/recepción/ajustes), compras (creadas/actualizadas/pagadas), fallos de auditoría y peticiones HTTP activas.
- Ejemplo:
  ```bash
  curl -s http://localhost:5080/metrics | grep -E 'otp_requests|appointments_completed|audit_write_failures'
  ```
- Sin PII y sin identificadores de paciente. `/metrics` no requiere autenticación: no lo pubiques a Internet; mantenlo en la red interna/monitor.
- Stack opcional Prometheus + Grafana (solo loopback):
  ```bash
  export GRAFANA_ADMIN_PASSWORD='cambia-esto'
  docker compose -f docker-compose.yml -f docker-compose.observability.yml up -d --build
  ```
  Grafana en `http://127.0.0.1:3000` (panel *AuraSculpt — Operación*) y Prometheus en `http://127.0.0.1:9090`. Las alertas básicas están en `observability/prometheus/alerts.yml`; para producción añade Alertmanager/receptor. Ver `observability/README.md`.

Pruebas: **30 en total (9 de dominio + 21 de integración)**, incluidas auditoría de ciclo de vida, compras, OTP/login, lectura de voucher y `/metrics`. Ver `tests/README.md`.

---

## 6. Despliegue en producción (resumen)

Requisitos: dominio DNS apuntando al servidor, puertos 80/443 abiertos y un `.env` con secretos reales. La API y la base de datos no publican puertos al host; Caddy termina TLS y hace proxy de `/api` a la API y del resto a `web`/`patient-web`.

1. Copia `.env.example` a `.env` y define: `POSTGRES_PASSWORD`, `JWT_SECRET`, `PATIENT_PORTAL_TOKEN_SECRET`, `PATIENT_PORTAL_OTP_PEPPER`, `BOOTSTRAP_TOKEN`, `RESEND_API_KEY`, `RESEND_FROM`, `CORS_APP_ORIGIN`, `CORS_PORTAL_ORIGIN`, `APP_DOMAIN`, `PORTAL_DOMAIN` y `ACME_EMAIL`.
2. Genera secretos con `openssl rand -base64 48` y guárdalos en un gestor de contraseñas.
3. Levanta la pila:
   ```powershell
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
   ```
4. Crea el primer Admin (solo si la tabla de usuarios está vacía). Evita dejar la contraseña en el historial de la shell:
   ```powershell
   curl -X POST https://app.tu-dominio.com/api/auth/bootstrap `
     -H "Content-Type: application/json" `
     -H "X-Bootstrap-Token: $env:BOOTSTRAP_TOKEN" `
     -d "{\"documentId\":\"...\",\"fullName\":\"...\",\"email\":\"...\",\"password\":\"...\"}"
   ```
5. Una vez creado, vacía y rota `BOOTSTRAP_TOKEN` en `.env` y vuelve a levantar la pila.
6. Verifica: `https://app.tu-dominio.com/health` y que `https://app.tu-dominio.com/openapi/v1.json` devuelva 404.

Notas:
- El servicio `migrate` aplica migraciones antes de arrancar `api`; no hay migraciones automáticas en producción.
- La API valida secretos al arrancar y falla si quedan valores de desarrollo, CORS localhost, Resend vacío o `DevLogOtp=true`.
- Añade backups externos de `pgdata` (no incluidos; decisión actual: **sin backups**, el volumen `pgdata` es la única copia de desarrollo) y monitoreo/alertas; el stack opcional de `observability/` aporta métricas y alertas básicas.
- `AppDbSeeder` incluye datos de ejemplo con nombres/teléfonos/cuentas; no lo uses con datos reales y revisa antes de hacer público el repo.

---

## Checklist de producción (estado)

Implementado:
- [x] `/api/auth/register` restringido a `ClinicAdmin`; bootstrap de primer Admin con token y sin usuarios previos; contraseñas de 10+ caracteres.
- [x] Compose de producción en `Production`, sin seed, sin OpenAPI y migraciones en un servicio `migrate` separado.
- [x] Validación al arrancar que rechaza secretos de desarrollo, CORS localhost, Resend vacío y `DevLogOtp=true`.
- [x] CORS con orígenes explícitos (sin wildcard ni credenciales), rate limiting por IP en login/registro/bootstrap/OTP y límite global.
- [x] TLS/HSTS/redirección en el borde Caddy; API sin puerto publicado y confía en `X-Forwarded-*` desde Caddy.
- [x] Auditoría append-only en `audit_events` (misma transacción para mutaciones, actor/entidad/resultado/IP/UA/request/trace; sin PII), incluyendo login, OTP y lecturas de vouchers.
- [x] Métricas de negocio y HTTP en `/metrics` (Prometheus) y stack opcional Prometheus/Grafana con alertas básicas.
- [x] 30 pruebas automatizadas (9 dominio + 21 API) y CI con PostgreSQL 17.

Pendiente antes de una venta formal:
- [ ] Repo privado + licencia y revisión de los datos sensibles del seeder.
- [ ] Backups automáticos con prueba de restauración (decisión actual: sin backups; volumen `pgdata` como única copia de dev).
- [ ] Política de privacidad, consentimientos (Ley 172-13), contratos y encargados.
- [ ] Evaluar OTP por WhatsApp/SMS y migrar vouchers de `bytea` a Object Storage si crece el volumen.

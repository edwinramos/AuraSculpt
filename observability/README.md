# Observabilidad (opcional)

El API expone métricas en `/metrics` (OpenTelemetry → Prometheus) y escribe eventos de auditoría append-only en la tabla `audit_events`.

## Levantar Prometheus y Grafana

El stack base no publica puertos para la API; esta capa opcional añade Prometheus y Grafana en `127.0.0.1`:

```bash
export GRAFANA_ADMIN_PASSWORD='cambia-esto'
docker compose -f docker-compose.yml -f docker-compose.observability.yml up -d --build
```

- Grafana: `http://127.0.0.1:3000` (usuario `admin`, la contraseña que definiste).
- Prometheus: `http://127.0.0.1:9090` (pestaña **Status → Targets** para ver `aurasculpt-api` como `UP`).
- El panel **AuraSculpt — Operación** se auto-provisiona desde `observability/grafana/dashboards/`.

Detener:

```bash
docker compose -f docker-compose.yml -f docker-compose.observability.yml down
```

## Métricas disponibles

| Métrica | Qué mide |
| --- | --- |
| `http_server_active_requests` | Peticiones HTTP en curso (instrumentación ASP.NET Core) |
| `login_attempts_total` | Intentos de login (etiqueta `result=success|failure`) |
| `otp_requests_total` / `otp_verifications_total` | Solicitudes y verificaciones OTP (`result`) |
| `appointments_created_total`, `deposits_verified_total`, `appointments_completed_total` | Ciclo de vida de citas |
| `inventory_usage_lines_total`, `inventory_receipt_lines_total` | Líneas de uso/recepción de inventario |
| `purchases_created_total`, `purchases_updated_total`, `purchases_paid_total` | Ciclo de vida de compras |
| `stock_shortages_total` | Deducciones que alcanzaron el límite 0 (`DeductStock`) |
| `audit_write_failures_total` | Fallos al escribir auditoría (OTP/lecturas; no cambia la respuesta) |

No se incluyen PII: sin nombres, correos, teléfonos, documentos o IDs de paciente. Las etiquetas son `result`, `route`/estado/rol/canal según el contador.

## Alertas

`observability/prometheus/alerts.yml` incluye reglas para API caída, fallos de escritura de auditoría, ajustes de stock, fallos OTP y fallos de login. Prometheus las muestra en el UI; este stack no incluye Alertmanager ni receptores (email/Telegram/Slack). Para una operación formal, añade Alertmanager y un destino.

## Notas

- `/metrics` **no requiere autenticación**. No lo expongas a Internet; el overlay publica Prometheus/Grafana solo en loopback. En producción, mantenlos en la red interna/monitor y quita los `ports`.
- Los contadores viven en memoria del proceso API; tras reiniciar el contenedor se reinician. Prometheus calcula `rate/increase` con reseteos; los totales del panel pueden bajar tras un reinicio.
- Este stack no respalda datos de base de datos. La decisión actual es no hacer backups: el volumen `aurasculpt_pgdata` sigue siendo la única copia de desarrollo.
- Las métricas HTTP de latencia/estado dependen de la versión de la instrumentación OpenTelemetry; `/metrics` es la fuente de verdad. Los paneles de este dashboard usan contadores de negocio y `http_server_active_requests`, que son estables en esta versión.
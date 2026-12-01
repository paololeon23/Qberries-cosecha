# QBerries · Supervisores Cosecha

PWA para registro de cosecha de arándanos. Se publica en **Netlify**. No hay APK.

## Estructura del proyecto

```
Supervisores/
├── app.js, index.html, styles.css, sw.js   ← PWA (Netlify publica la raíz)
├── inicio/ registro/ vinculo/ instalar/     ← pantallas
├── data/ vendor/ assets/                  ← datos y librerías
├── backend/
│   ├── netlify/functions/                 ← login, sync, trabajadores
│   └── apps-script/                       ← Google Sheets / Drive
├── dev/                                   ← servidor local (npm start)
└── scripts/                               ← utilidades
```

## Acceso (como app real)

1. Escanea el carnet QR (solo Supervisores de Cosecha).
2. Ingresa la contraseña: **primera vez = DNI**; luego la app pide cambiarla.
3. La nueva clave se guarda **cifrada (SHA-256)** en la hoja `ACCESO-SUPERVISORES` de Google (`Code.gs`).
4. Si hay **nueva versión** en la nube, aparece un aviso y se cierra la sesión para actualizar.
5. La sesión queda en ese dispositivo hasta **Cerrar sesión**.

## Variables de entorno (Netlify)

| Variable | Uso |
|----------|-----|
| `LOGIN_PIN` | Contraseña de prueba compartida |
| `SUPERVISOR_PINS` | Opcional: `{"DNI":"clave",...}` |
| `API_TOKEN` | Token hacia Apps Script + firma de sesión |
| `APPS_SCRIPT_URL` | URL del Web App de Google Apps Script |

Plantilla: `.env.example`

## Desplegar en Netlify

1. Suba este repo a GitHub (o arrastre la carpeta a Netlify).
2. Build: publish `.` · functions `backend/netlify/functions` (`netlify.toml`).
3. Configure variables en Netlify (nunca en el código).

## Local

```bash
npm start          # http://127.0.0.1:5500
```

## Instalar PWA con QR

`/instalar/` · QR: `assets/qr-instalar-app.png`

/**
 * Enlaces Apps Script · la app llama DIRECTO (sin Netlify Functions).
 * Netlify solo sirve HTML/JS. Si cambia el deploy, pegue la nueva URL aquí
 * y vuelva a subir el sitio.
 */
(function (global) {
  "use strict";
  global.QB_SCRIPT = Object.freeze({
    /**
     * Supervisores → Code.gs → Sheet DATA-SUPERVISORES
     * Pegue aquí la URL …/exec del Web App de Code.gs (Implementar → Nueva versión).
     * Login / vínculos / cosecha van DIRECTO (sin API_TOKEN de Netlify).
     */
    SUPERVISORES:
      "https://script.google.com/macros/s/AKfycbycNdIIuQqtFHGlVJz2Pm3mQmDTA2yR48KgigmxA2C1SSmIgITpFEQiHIhrb6uAgZ-2/exec",
    /** Guías → Code-guias.gs → Sheet DATA-GUIAS (sin token) */
    GUIAS:
      "https://script.google.com/macros/s/AKfycbxVryHDgOjOdiYRhFjBN1dxy6ozSzCwRMFKRW-6QM9h97Fraclys4ftTCM6Z9-vL5BX/exec",
    /**
     * Excel → Drive · Code-excel-drive.gs → carpeta SUMAR JARRAS
     */
    EXCEL_DRIVE:
      "https://script.google.com/macros/s/AKfycbxDNYisLIWAwl6RTQEnngozcnlpxwInkH6kClxz6Th7UgNWezMbl3yjO9Aps50AAbb_/exec",
  });
})(typeof window !== "undefined" ? window : globalThis);

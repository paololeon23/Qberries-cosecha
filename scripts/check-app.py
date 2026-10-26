"""Chequeo rapido de que la PWA tiene lo necesario y no queda APK."""
import json
import pathlib
import sys

root = pathlib.Path(__file__).resolve().parents[1]
errors = []
ok = []


def must_exist(rel):
    if (root / rel).exists():
        ok.append("existe " + rel)
    else:
        errors.append("FALTA " + rel)


required = [
    "index.html",
    "registro/index.html",
    "vinculo/index.html",
    "instalar/index.html",
    "app.js",
    "styles.css",
    "sw.js",
    "api-config.js",
    "icons.js",
    "manifest.json",
    "netlify.toml",
    "data/supervisores-cosecha.json",
    "data/trabajadores.json",
    "data/lotes-licapa.json",
    "data/grupos-licapa.json",
    "backend/netlify/functions/login.js",
    "backend/netlify/functions/sync.js",
    "backend/netlify/functions/trabajadores.js",
    "backend/apps-script/Code.gs",
    "backend/apps-script/Code-guias.gs",
    "backend/apps-script/Code-excel-drive.gs",
    "vendor/jsQR.min.js",
    "vendor/sweetalert2.all.min.js",
    "vendor/xlsx.full.min.js",
    "vendor/jspdf.umd.min.js",
    "vendor/qrcode.min.js",
    "assets/logo-qberries.png",
    "assets/icon-192.png",
    "assets/icon-512.png",
]
for p in required:
    must_exist(p)

for p in ["mobile", "capacitor.config.json", "native-bridge.js"]:
    if (root / p).exists():
        errors.append("APK leftover " + p)
    else:
        ok.append("sin " + p)

sup = json.loads((root / "data/supervisores-cosecha.json").read_text(encoding="utf-8"))
trab = json.loads((root / "data/trabajadores.json").read_text(encoding="utf-8"))
lotes = json.loads((root / "data/lotes-licapa.json").read_text(encoding="utf-8"))
grupos = json.loads((root / "data/grupos-licapa.json").read_text(encoding="utf-8"))
need = ["73130060", "44456891", "76357590", "81560694"]
missing = [d for d in need if d not in sup["byDni"]]
if missing:
    errors.append("supervisores faltan " + str(missing))
else:
    ok.append("DNI clave en supervisores, total " + str(len(sup["byDni"])))
ok.append("trabajadores " + str(len(trab.get("byDni") or {})))
ok.append("lotes " + str(len(lotes)))
etapas = {}
for r in lotes:
    e = r.get("etapa", "?")
    etapas[e] = etapas.get(e, 0) + 1
ok.append("etapas " + json.dumps(etapas, ensure_ascii=False))
ok.append("grupos " + str(len(grupos) if isinstance(grupos, list) else "obj"))

for html in ["index.html", "registro/index.html", "vinculo/index.html"]:
    t = (root / html).read_text(encoding="utf-8")
    if "app.js" not in t:
        errors.append(html + " no carga app.js")
    if "native-bridge" in t:
        errors.append(html + " carga native-bridge")
    else:
        ok.append(html + " sin native-bridge")

idx = (root / "index.html").read_text(encoding="utf-8")
if 'id="qrVideo"' in idx:
    ok.append("camara QR en index")
else:
    errors.append("index sin qrVideo")

reg = (root / "registro/index.html").read_text(encoding="utf-8")
if "guides-descarte-list" in reg:
    ok.append("descarte en registro")
else:
    errors.append("registro sin descarte")

app = (root / "app.js").read_text(encoding="utf-8")
for fn in ["startCamera", "lotesForEtapa", "getUserMedia", "postGuiasToAppsScript"]:
    if fn in app:
        ok.append("app.js tiene " + fn)
    else:
        errors.append("app.js sin " + fn)
if "native-bridge.js" in app:
    errors.append("app.js prefetch native-bridge")
else:
    ok.append("app.js sin native-bridge")

gs = (root / "backend/apps-script/Code-guias.gs").read_text(encoding="utf-8")
if "function sheetRead_()" in gs:
    ok.append("GET guias solo lectura")
else:
    errors.append("Code-guias sin sheetRead_")
if "function testPing" in gs or "function testListarGuias" in gs:
    errors.append("tests en Code-guias")
else:
    ok.append("Code-guias sin tests")
if "sh.clear()" in gs:
    errors.append("Code-guias todavia hace clear")
else:
    ok.append("Code-guias sin sh.clear")

print("OK", len(ok))
print("ERR", len(errors))
for e in errors:
    print("ERROR", e)
for o in ok:
    print("OK", o)
sys.exit(1 if errors else 0)

"""PDF interno de arquitectura y seguridad — QBerries (portada blanca)."""
from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.colors import white, HexColor
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "QBerries-Arquitectura-y-Seguridad-PWA.pdf"
LOGO = ROOT / "assets" / "logo-qberries.png"
ICON = ROOT / "assets" / "icon-192.png"

pdfmetrics.registerFont(TTFont("Calibri", r"C:\Windows\Fonts\calibri.ttf"))
pdfmetrics.registerFont(TTFont("Calibri-Bold", r"C:\Windows\Fonts\calibrib.ttf"))

GREEN = HexColor("#1b6b3a")
INK = HexColor("#142018")
MUTED = HexColor("#4a584e")
LINE = HexColor("#d5ddd6")
SOFT = HexColor("#f4f7f5")
CARD = HexColor("#eef4ef")
AMBER = HexColor("#7a5a12")
AMBER_BG = HexColor("#f7f1e3")
W, H = A4
MARGIN = 17 * mm
TODAY = "26/10/2026"


def wrap(c, text, font, size, max_w):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if c.stringWidth(trial, font, size) <= max_w:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


class Doc:
    def __init__(self):
        OUT.parent.mkdir(parents=True, exist_ok=True)
        self.c = canvas.Canvas(str(OUT), pagesize=A4)
        self.c.setTitle("Supervisores de Cosecha · de papel a digital")
        self.c.setAuthor("QBerries")
        self.c.setSubject("Documento interno confidencial · QBerries")
        self.page = 0
        self.y = 0

    def header_footer(self):
        c = self.c
        c.setFillColor(white)
        c.rect(0, H - 14 * mm, W, 14 * mm, fill=1, stroke=0)
        c.setStrokeColor(LINE)
        c.setLineWidth(0.4)
        c.line(MARGIN, H - 13 * mm, W - MARGIN, H - 13 * mm)
        c.setStrokeColor(GREEN)
        c.setLineWidth(1.6)
        c.line(0, H, W, H)
        if ICON.exists():
            c.drawImage(
                ImageReader(str(ICON)),
                MARGIN,
                H - 12 * mm,
                width=8 * mm,
                height=8 * mm,
                mask="auto",
                preserveAspectRatio=True,
            )
        c.setFillColor(GREEN)
        c.setFont("Calibri-Bold", 8)
        c.drawString(MARGIN + 10 * mm, H - 7.2 * mm, "QBerries  ·  Supervisores de Cosecha")
        c.setFillColor(MUTED)
        c.setFont("Calibri", 7.5)
        c.drawRightString(W - MARGIN, H - 7.2 * mm, "CONFIDENCIAL  ·  " + TODAY)
        c.setFillColor(SOFT)
        c.rect(0, 0, W, 12 * mm, fill=1, stroke=0)
        c.setStrokeColor(LINE)
        c.setLineWidth(0.4)
        c.line(0, 12 * mm, W, 12 * mm)
        c.setFillColor(MUTED)
        c.setFont("Calibri", 7)
        c.drawString(
            MARGIN,
            5 * mm,
            "Documento interno de QBerries. No compartir fuera de la empresa.",
        )
        c.drawRightString(W - MARGIN, 5 * mm, f"Pág. {self.page}")

    def new_page(self):
        if self.page:
            self.c.showPage()
        self.page += 1
        self.header_footer()
        self.y = H - 20 * mm

    def ensure(self, need=22):
        if self.y < 18 * mm + need:
            self.new_page()

    def h1(self, text):
        self.ensure(16)
        self.c.setFillColor(GREEN)
        self.c.setFont("Calibri-Bold", 12.5)
        self.c.drawString(MARGIN, self.y, text)
        self.y -= 2.6 * mm
        self.c.setStrokeColor(GREEN)
        self.c.setLineWidth(0.6)
        self.c.line(MARGIN, self.y, W - MARGIN, self.y)
        self.y -= 5.5 * mm

    def h2(self, text):
        self.ensure(11)
        self.c.setFillColor(INK)
        self.c.setFont("Calibri-Bold", 10.5)
        self.c.drawString(MARGIN, self.y, text)
        self.y -= 5.2 * mm

    def p(self, text, size=9.3):
        max_w = W - 2 * MARGIN
        for line in wrap(self.c, text, "Calibri", size, max_w):
            self.ensure(11)
            self.c.setFillColor(INK)
            self.c.setFont("Calibri", size)
            self.c.drawString(MARGIN, self.y, line)
            self.y -= 4.15 * mm
        self.y -= 1.4 * mm

    def bullets(self, items):
        max_w = W - 2 * MARGIN - 6 * mm
        for item in items:
            lines = wrap(self.c, item, "Calibri", 9.1, max_w)
            self.ensure(5 + 4.1 * len(lines))
            self.c.setFillColor(GREEN)
            self.c.circle(MARGIN + 1.5 * mm, self.y + 1.1, 1.1, fill=1, stroke=0)
            self.c.setFillColor(INK)
            self.c.setFont("Calibri", 9.1)
            x = MARGIN + 5.2 * mm
            for line in lines:
                self.c.drawString(x, self.y, line)
                self.y -= 4.05 * mm
            self.y -= 1.0 * mm

    def table(self, rows, col_w):
        x0 = MARGIN
        row_h = 7.0 * mm
        header = rows[0]
        self.ensure(row_h * (len(rows) + 0.4))
        y = self.y
        self.c.setFillColor(GREEN)
        self.c.rect(x0, y - row_h, sum(col_w), row_h, fill=1, stroke=0)
        self.c.setFillColor(white)
        self.c.setFont("Calibri-Bold", 8)
        x = x0 + 2 * mm
        for i, cell in enumerate(header):
            self.c.drawString(x, y - 4.5 * mm, cell)
            x += col_w[i]
        y -= row_h
        for r, row in enumerate(rows[1:]):
            if r % 2 == 0:
                self.c.setFillColor(SOFT)
                self.c.rect(x0, y - row_h, sum(col_w), row_h, fill=1, stroke=0)
            self.c.setStrokeColor(LINE)
            self.c.setLineWidth(0.25)
            self.c.rect(x0, y - row_h, sum(col_w), row_h, fill=0, stroke=1)
            self.c.setFillColor(INK)
            self.c.setFont("Calibri", 7.8)
            x = x0 + 2 * mm
            for i, cell in enumerate(row):
                self.c.drawString(x, y - 4.5 * mm, str(cell)[:42])
                x += col_w[i]
            y -= row_h
        self.y = y - 5 * mm

    def box(self, title, body, bg=AMBER_BG, title_c=AMBER):
        lines = wrap(self.c, body, "Calibri", 8.9, W - 2 * MARGIN - 8 * mm)
        h = 8 * mm + 4.0 * mm * len(lines)
        self.ensure(h + 4)
        self.c.setFillColor(bg)
        self.c.roundRect(MARGIN, self.y - h, W - 2 * MARGIN, h, 2.5, fill=1, stroke=0)
        self.c.setStrokeColor(LINE)
        self.c.setLineWidth(0.3)
        self.c.roundRect(MARGIN, self.y - h, W - 2 * MARGIN, h, 2.5, fill=0, stroke=1)
        self.c.setFillColor(title_c)
        self.c.setFont("Calibri-Bold", 8.4)
        self.c.drawString(MARGIN + 3.5 * mm, self.y - 5 * mm, title)
        self.c.setFillColor(INK)
        self.c.setFont("Calibri", 8.9)
        yy = self.y - 9.4 * mm
        for line in lines:
            self.c.drawString(MARGIN + 3.5 * mm, yy, line)
            yy -= 4.0 * mm
        self.y -= h + 5 * mm

    def node(self, x, y, w, h, title, sub=""):
        c = self.c
        c.setFillColor(white)
        c.roundRect(x, y, w, h, 3, fill=1, stroke=0)
        c.setStrokeColor(GREEN)
        c.setLineWidth(1.05)
        c.roundRect(x, y, w, h, 3, fill=0, stroke=1)
        c.setFillColor(GREEN)
        c.setFont("Calibri-Bold", 8.6)
        if sub:
            c.drawCentredString(x + w / 2, y + h / 2 + 2.4, title)
            c.setFillColor(MUTED)
            c.setFont("Calibri", 7.2)
            c.drawCentredString(x + w / 2, y + h / 2 - 3.6, sub)
        else:
            c.drawCentredString(x + w / 2, y + h / 2 - 1.2, title)

    def h_arrow(self, x1, x2, y):
        c = self.c
        ah = 2.8 * mm
        c.setStrokeColor(GREEN)
        c.setFillColor(GREEN)
        c.setLineWidth(1.15)
        c.line(x1 + 0.4 * mm, y, x2 - ah, y)
        p = c.beginPath()
        p.moveTo(x2, y)
        p.lineTo(x2 - ah, y + 1.35 * mm)
        p.lineTo(x2 - ah, y - 1.35 * mm)
        p.close()
        c.drawPath(p, fill=1, stroke=0)

    def draw_arch_diagram(self):
        usable = W - 2 * MARGIN
        panel_h = 72 * mm
        self.ensure(panel_h + 10 * mm)
        top = self.y
        c = self.c
        c.setFillColor(SOFT)
        c.roundRect(MARGIN, top - panel_h, usable, panel_h, 3.5, fill=1, stroke=0)
        c.setStrokeColor(LINE)
        c.setLineWidth(0.4)
        c.roundRect(MARGIN, top - panel_h, usable, panel_h, 3.5, fill=0, stroke=1)

        bw, bh = 48 * mm, 18 * mm
        gap = 16 * mm
        x0 = MARGIN + (usable - (3 * bw + 2 * gap)) / 2
        y_top = top - 8 * mm - bh
        mid = y_top + bh / 2

        self.node(x0, y_top, bw, bh, "Celular", "PWA en campo")
        self.h_arrow(x0 + bw, x0 + bw + gap, mid)
        self.node(x0 + bw + gap, y_top, bw, bh, "Internet", "envío seguro")
        self.h_arrow(x0 + 2 * (bw + gap) - gap, x0 + 2 * (bw + gap), mid)
        self.node(x0 + 2 * (bw + gap), y_top, bw, bh, "Google", "registro del día")

        cola_w, cola_h = 58 * mm, 16 * mm
        cola_x = x0 + bw + gap - (cola_w - bw) / 2
        cola_y = y_top - 14 * mm - cola_h
        cola_mid = cola_y + cola_h / 2
        cx = x0 + bw / 2

        c.setStrokeColor(GREEN)
        c.setLineWidth(1.05)
        c.setDash(1.6, 1.4)
        c.line(cx, y_top, cx, cola_mid)
        c.line(cx, cola_mid, cola_x - 0.4 * mm, cola_mid)
        c.setDash()
        c.setFillColor(GREEN)
        ah = 2.4 * mm
        p = c.beginPath()
        p.moveTo(cola_x, cola_mid)
        p.lineTo(cola_x - ah, cola_mid + 1.2 * mm)
        p.lineTo(cola_x - ah, cola_mid - 1.2 * mm)
        p.close()
        c.drawPath(p, fill=1, stroke=0)
        self.node(cola_x, cola_y, cola_w, cola_h, "Cola local", "si no hay internet")

        c.setFillColor(MUTED)
        c.setFont("Calibri", 7.2)
        c.drawCentredString(
            MARGIN + usable / 2,
            top - panel_h + 5 * mm,
            "Diagrama 1. Del celular a Google: si no hay señal, espera en cola y no se pierde.",
        )
        self.y = top - panel_h - 6 * mm

    def draw_queue_diagram(self):
        usable = W - 2 * MARGIN
        panel_h = 38 * mm
        self.ensure(panel_h + 8 * mm)
        top = self.y
        c = self.c
        c.setFillColor(SOFT)
        c.roundRect(MARGIN, top - panel_h, usable, panel_h, 3.5, fill=1, stroke=0)
        c.setStrokeColor(LINE)
        c.setLineWidth(0.4)
        c.roundRect(MARGIN, top - panel_h, usable, panel_h, 3.5, fill=0, stroke=1)

        labels = [
            ("1. Guardar", "en el celular"),
            ("2. Cola", "espera señal"),
            ("3. Reenvío", "hay internet"),
            ("4. Google", "fila oficial"),
        ]
        n = len(labels)
        gap = 14 * mm
        bw = (usable - 8 * mm - (n - 1) * gap) / n
        bh = 18 * mm
        x0 = MARGIN + 4 * mm
        yb = top - 8 * mm - bh
        mid = yb + bh / 2
        for i, (t, s) in enumerate(labels):
            xx = x0 + i * (bw + gap)
            self.node(xx, yb, bw, bh, t, s)
            if i < n - 1:
                self.h_arrow(xx + bw, xx + bw + gap, mid)

        c.setFillColor(MUTED)
        c.setFont("Calibri", 7)
        c.drawCentredString(
            MARGIN + usable / 2,
            top - panel_h + 3.5 * mm,
            "Diagrama 2. Cola: el registro no se pierde si el fundo se queda sin señal.",
        )
        self.y = top - panel_h - 6 * mm

    def cover(self):
        self.page = 1
        c = self.c
        c.setFillColor(white)
        c.rect(0, 0, W, H, fill=1, stroke=0)
        c.setStrokeColor(GREEN)
        c.setLineWidth(2)
        c.rect(10 * mm, 10 * mm, W - 20 * mm, H - 20 * mm, fill=0, stroke=1)
        c.setLineWidth(0.4)
        c.setStrokeColor(LINE)
        c.rect(12 * mm, 12 * mm, W - 24 * mm, H - 24 * mm, fill=0, stroke=1)

        img = LOGO if LOGO.exists() else ICON
        if img.exists():
            c.drawImage(
                ImageReader(str(img)),
                W / 2 - 16 * mm,
                H - 58 * mm,
                width=32 * mm,
                height=32 * mm,
                mask="auto",
                preserveAspectRatio=True,
                anchor="c",
            )
        c.setFillColor(GREEN)
        c.setFont("Calibri-Bold", 11)
        c.drawCentredString(W / 2, H - 68 * mm, "Q BERRIES")
        c.setFillColor(MUTED)
        c.setFont("Calibri", 9)
        c.drawCentredString(W / 2, H - 74 * mm, "Documento interno confidencial")

        c.setStrokeColor(GREEN)
        c.setLineWidth(0.6)
        c.line(W / 2 - 28 * mm, H - 80 * mm, W / 2 + 28 * mm, H - 80 * mm)

        c.setFillColor(INK)
        c.setFont("Calibri-Bold", 18)
        c.drawCentredString(W / 2, H - 96 * mm, "De papel a digital")
        c.setFont("Calibri", 13)
        c.setFillColor(GREEN)
        c.drawCentredString(W / 2, H - 105 * mm, "PWA Supervisores de Cosecha")
        c.setFillColor(MUTED)
        c.setFont("Calibri", 10)
        c.drawCentredString(W / 2, H - 114 * mm, "Cómo se registra en campo · cómo se guarda · por qué es PWA")

        c.setFillColor(SOFT)
        c.roundRect(MARGIN + 8 * mm, 78 * mm, W - 2 * MARGIN - 16 * mm, 68 * mm, 3, fill=1, stroke=0)
        meta = [
            ("Empresa", "QBerries"),
            ("Aplicativo", "Supervisores de Cosecha (PWA)"),
            ("Clasificación", "Confidencial — no compartir"),
            ("Uso", "Interno · guías de cosecha"),
            ("Almacén del día", "Google Sheets y Drive"),
            ("Fecha", TODAY),
            ("Versión", "2.3"),
        ]
        yy = 135 * mm
        for k, v in meta:
            c.setFillColor(MUTED)
            c.setFont("Calibri", 9)
            c.drawString(MARGIN + 16 * mm, yy, k)
            c.setFillColor(INK)
            c.setFont("Calibri-Bold", 9.5)
            c.drawString(MARGIN + 52 * mm, yy, v)
            yy -= 7.2 * mm

        c.setFillColor(AMBER_BG)
        c.roundRect(MARGIN + 8 * mm, 28 * mm, W - 2 * MARGIN - 16 * mm, 42 * mm, 3, fill=1, stroke=0)
        c.setFillColor(AMBER)
        c.setFont("Calibri-Bold", 8.5)
        c.drawString(MARGIN + 14 * mm, 62 * mm, "AVISO — DOCUMENTO INTERNO Q BERRIES")
        c.setFillColor(INK)
        c.setFont("Calibri", 8.6)
        aviso = (
            "Uso exclusivo de QBerries y de personas autorizadas. "
            "Este PDF no debe compartirse por correo, WhatsApp ni unidades extraíbles. "
            "Describe el registro digital de guías en campo y la conservación "
            "de la información de cosecha."
        )
        ay = 56 * mm
        for line in wrap(c, aviso, "Calibri", 8.6, W - 2 * MARGIN - 30 * mm):
            c.drawString(MARGIN + 14 * mm, ay, line)
            ay -= 4.0 * mm

        c.setFillColor(MUTED)
        c.setFont("Calibri", 8)
        c.drawCentredString(W / 2, 18 * mm, f"QBerries · {TODAY} · Prohibida su distribución fuera de la empresa")

    def build(self):
        self.cover()
        self.new_page()

        self.h1("1. Objeto del documento")
        self.p(
            "El presente documento describe el funcionamiento del aplicativo "
            "Supervisores de Cosecha de QBerries, con fecha "
            + TODAY
            + "."
        )
        self.p(
            "El supervisor registra las guías de la cosecha en el celular. De eso "
            "trata la aplicación: asegurar esa información en el aplicativo, aunque "
            "se interrumpa la señal. Oficina consulta el registro oficial del día "
            "en Google."
        )

        self.h1("2. De papel a digital")
        self.p(
            "Antes las guías se perdían y no se conocía el número de guía. Eso "
            "generaba un problema: QPack llegaba y campo no lo tenía. Hoy el número "
            "de guía queda registrado en el celular, junto con los lotes que se "
            "trabajan y las jarras que salen por equipo."
        )
        self.p(
            "La visión es digitalizar de forma gradual el registro de las guías de "
            "cosecha, para que campo y QPack trabajen con el mismo número."
        )
        self.bullets(
            [
                "El número de guía no se pierde.",
                "Campo y QPack ven la misma guía.",
                "Se registran lotes y jarras por equipo.",
            ]
        )

        self.h1("3. Por qué una PWA (app en el celular)")
        self.p(
            "En Licapa la señal no es continua. Si cada registro exigiera internet, "
            "se perderían jarras, guías y tiempo de turno. La PWA es una aplicación "
            "que se instala desde el navegador, sin tienda. Queda en la pantalla de "
            "inicio y se usa como cualquier aplicativo de trabajo."
        )
        self.p(
            "Cuando se publica un cambio (lote, permiso o mejora), no se instala de "
            "nuevo. Al abrir la app, el celular toma la versión actualizada. El "
            "usuario en campo recibe el cambio de inmediato."
        )
        self.bullets(
            [
                "Se instala una vez, desde el navegador, en la pantalla de inicio.",
                "Si se cae la red, el registro queda en el celular y se reenvía después.",
                "Un cambio publicado llega a todos los equipos al volver a abrir la app.",
                "Está pensada para celular o tablet de campo, no para computadora de oficina.",
            ]
        )
        self.h1("4. Cómo funciona")
        self.p(
            "El aplicativo se sostiene en tres partes. En el celular se registra. "
            "Por internet se envía de forma segura. En Google queda el registro "
            "oficial del día. Si no hay señal, el celular conserva una cola y el "
            "supervisor no se detiene."
        )
        self.draw_arch_diagram()
        self.table(
            [
                ["Qué", "Dónde", "Para qué"],
                ["La app", "Celular (PWA)", "Registrar las guías de la cosecha"],
                ["Quién entra", "Data previa enrolada", "Solo personal con permiso"],
                ["El día de trabajo", "Google (Sheets y Drive)", "Consulta de guías de cosecha"],
                ["Si no hay red", "Cola en el celular", "No se pierde el registro"],
            ],
            [42 * mm, 58 * mm, 74 * mm],
        )

        self.h1("5. Cómo se guardan las guías y por qué")
        self.h2("5.1 Cómo funciona el guardado")
        self.p(
            "Al pulsar Guardar, la guía se escribe primero en el celular, con un "
            "identificador único. Si no hay red, permanece en cola. Cuando vuelve "
            "internet, la aplicación la envía sola. En Google cada envío válido es "
            "una fila; un reintento del mismo envío no se duplica."
        )
        self.draw_queue_diagram()
        self.p(
            "Las guías, la cosecha y el Excel del día siguen el mismo criterio: se "
            "registran en campo y, con red, llegan a Google (hojas y Drive), cada uno "
            "en su destino, sin mezclarse."
        )
        self.h2("5.2 Por qué se guardan las guías")
        self.p(
            "Se guardan para que no se pierda el número de guía. Si QPack llega y "
            "campo no lo tiene, se detiene el flujo. Con el registro en el celular "
            "quedan el número de guía, los lotes en trabajo y las jarras por equipo. "
            "Si se cae la red, el celular conserva el dato y lo envía después."
        )
        self.bullets(
            [
                "Número de guía, por equipo.",
                "Lotes en los que se trabaja (Licapa I, II y III).",
                "Cantidad de jarras que salen por equipo.",
            ]
        )
        self.box(
            "REGISTRO OFICIAL",
            "El registro oficial del día es el que queda en Google. Lo que permanece "
            "en el celular es transitorio: cola y copia de trabajo para no detener al "
            "supervisor. El equipo es de trabajo, no un aparato personal.",
        )

        self.h1("6. Actualización en campo")
        self.p(
            "La PWA se publica en internet de forma segura. No hay servidor físico en "
            "el fundo. Un cambio autorizado (lote, permiso o mejora de pantalla) se "
            "publica y los celulares lo reciben al abrir de nuevo, sin reinstalar."
        )
        self.bullets(
            [
                "El supervisor sigue usando el mismo ícono.",
                "Acceso con QR del carnet, solo si está enrolado con permiso.",
                "La data previa enrolada viaja con la app; el dato del día vive en Google.",
            ]
        )

        self.h1("7. Dónde queda cada registro")
        self.p(
            "Google es el almacén del día. Las guías van a una hoja, la cosecha y el "
            "vínculo a otra, y el Excel a Drive por tipo. Una guía no se mezcla con un "
            "descarte ni un fundo con otro."
        )
        self.table(
            [
                ["Qué se guarda", "En el celular", "Oficial (Google)"],
                ["Guías", "Cola hasta que hay red", "Hoja de guías"],
                ["Cosecha / vínculo", "Cola hasta que hay red", "Hoja de supervisores"],
                ["Excel del día", "Se arma al guardar", "Drive (por tipo)"],
                ["Lotes y personal", "Data enrolada", "Publicada con la app"],
            ],
            [48 * mm, 58 * mm, 68 * mm],
        )
        self.p(
            "Consultar guías es solo lectura (ayer, hoy o un rango). No borra celdas. "
            "Dos guardados reales del mismo día (mañana y tarde) sí son dos filas."
        )

        self.h1("8. Acceso")
        self.p(
            "El ingreso es con el QR del carnet. Solo accede personal previamente "
            "enrolado con permiso. Quien no está enrolado no entra. El padrón de "
            "cosecha no abre la aplicación: supervisores y personal de cosecha están "
            "separados."
        )
        self.bullets(
            [
                "El celular guarda la sesión y la cola: es equipo de trabajo.",
                "Oficina consulta Google; no necesita el celular del fundo.",
            ]
        )
        if ICON.exists():
            self.ensure(28 * mm)
            self.c.drawImage(
                ImageReader(str(ICON)),
                MARGIN,
                self.y - 22 * mm,
                width=18 * mm,
                height=18 * mm,
                mask="auto",
                preserveAspectRatio=True,
            )
            self.c.setFillColor(INK)
            self.c.setFont("Calibri-Bold", 8.5)
            self.c.drawString(MARGIN + 22 * mm, self.y - 6 * mm, "Ícono de la PWA en el celular")
            self.c.setFillColor(MUTED)
            self.c.setFont("Calibri", 8.5)
            ico = (
                "El mismo ícono que ve el supervisor en la pantalla de inicio. Así se "
                "sabe que está en la app instalada y que puede seguir trabajando aunque "
                "cierre el navegador."
            )
            yy = self.y - 11 * mm
            for line in wrap(self.c, ico, "Calibri", 8.5, W - 2 * MARGIN - 24 * mm):
                self.c.drawString(MARGIN + 22 * mm, yy, line)
                yy -= 4.0 * mm
            self.y -= 26 * mm

        self.h1("9. Alcance")
        self.p(
            "Este documento cubre la aplicación en el celular, la cola cuando no hay "
            "señal y el registro en Google. No cubre APK ni tienda de aplicaciones: "
            "no forman parte de esta operación."
        )
        self.box(
            "CONFIDENCIALIDAD",
            "Documento interno de QBerries, fecha "
            + TODAY
            + ". No reemplaza la política de seguridad de la empresa; describe este "
            "aplicativo. Prohibida su copia o envío fuera de las personas autorizadas.",
        )
        self.p("Fin del documento. QBerries · Generado por Paolo Leon · " + TODAY + ".", size=8.4)
        self.c.save()
        return OUT


if __name__ == "__main__":
    path = Doc().build()
    print(path)
    print("bytes", path.stat().st_size)

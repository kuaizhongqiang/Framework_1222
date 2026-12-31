# -*- coding: utf-8 -*-
"""Generate a 4096x2560 front-panel texture modeled on the RIGOL MSO5000 series."""
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

S = 2
W, H = 2048 * S, 1280 * S
FONT_DIR = r"C:\Windows\Fonts"
REG = os.path.join(FONT_DIR, "arial.ttf")
BOLD = os.path.join(FONT_DIR, "arialbd.ttf")
MONO = os.path.join(FONT_DIR, "consola.ttf")
MONOB = os.path.join(FONT_DIR, "consolab.ttf")
SEMI = os.path.join(FONT_DIR, "segoeuib.ttf")
SEGOE = os.path.join(FONT_DIR, "segoeui.ttf")
_fonts = {}


def F(path, size):
    key = (path, round(size * S, 1))
    if key not in _fonts:
        _fonts[key] = ImageFont.truetype(path, int(round(size * S)))
    return _fonts[key]


def P(v):
    return int(round(v * S))


def B(b):
    if isinstance(b[0], (tuple, list)):
        return [B(x) for x in b]
    return tuple(int(round(v * S)) for v in b)


C1, C2, C3, C4 = (255, 208, 0), (0, 216, 255), (255, 72, 148), (77, 124, 255)
CH_COLORS = [C1, C2, C3, C4]
PANEL_HI = (58, 62, 68)
PANEL_LO = (34, 37, 42)
SILK = (218, 224, 230)
DIM = (150, 158, 168)
RED = (232, 54, 48)

img = Image.new("RGB", (W, H), (38, 41, 46))
d = ImageDraw.Draw(img)


def txt(x, y, s, size=11, color=SILK, font=REG, anchor="la"):
    d.text((P(x), P(y)), s, fill=color, font=F(font, size), anchor=anchor)


def vgrad(box, top, bot, radius=0, outline=None, width=1):
    x0, y0, x1, y1 = [P(v) for v in box]
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    t = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    a = np.array(top, np.float32)[None, None, :]
    b = np.array(bot, np.float32)[None, None, :]
    arr = np.repeat(a * (1 - t) + b * t, w, axis=1).astype(np.uint8)
    lay = Image.fromarray(arr)
    if radius:
        mask = Image.new("L", (w, h), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=P(radius), fill=255)
        img.paste(lay, (x0, y0), mask)
        if outline:
            d.rounded_rectangle((x0, y0, x1 - 1, y1 - 1), radius=P(radius),
                                outline=outline, width=P(width))
    else:
        img.paste(lay, (x0, y0))
        if outline:
            d.rectangle((x0, y0, x1 - 1, y1 - 1), outline=outline, width=P(width))


def shadow_box(box, radius=6, blur=4, offset=(1, 3), alpha=150):
    x0, y0, x1, y1 = B(box)
    ox, oy = P(offset[0]), P(offset[1])
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(lay).rounded_rectangle((x0 + ox, y0 + oy, x1 + ox, y1 + oy),
                                          radius=P(radius), fill=(0, 0, 0, alpha))
    lay = lay.filter(ImageFilter.GaussianBlur(P(blur)))
    global img, d
    img = Image.alpha_composite(img.convert("RGBA"), lay).convert("RGB")
    d = ImageDraw.Draw(img)


def shadow_circle(cx, cy, r, blur=3, offset=(1, 3), alpha=160):
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    x, y, rr = P(cx + offset[0]), P(cy + offset[1]), P(r)
    ImageDraw.Draw(lay).ellipse((x - rr, y - rr, x + rr, y + rr), fill=(0, 0, 0, alpha))
    lay = lay.filter(ImageFilter.GaussianBlur(P(blur)))
    global img, d
    img = Image.alpha_composite(img.convert("RGBA"), lay).convert("RGB")
    d = ImageDraw.Draw(img)


def radial_disc(cx, cy, r, base=(74, 78, 84), hi=(148, 154, 162), lo=(22, 25, 29),
                light=(-0.45, -0.55)):
    rr = P(r)
    size = rr * 2 + 2
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    nx, ny = (xx - rr) / max(1, rr), (yy - rr) / max(1, rr)
    dist = np.sqrt(nx * nx + ny * ny)
    lx, ly = light
    lam = np.clip(nx * lx + ny * ly + 0.62, 0, 1.35)
    z = np.sqrt(np.clip(1 - np.minimum(dist, 1) ** 2, 0, 1))
    shade = 0.38 + 0.62 * np.clip(z * 0.75 + lam * 0.58, 0, 1.3)
    shade *= np.clip(1.12 - 0.22 * (dist ** 4), 0, 1)
    b, h, l = np.array(base, np.float32), np.array(hi, np.float32), np.array(lo, np.float32)
    out = np.where(shade[..., None] >= 1.0,
                   b + (h - b) * np.clip(shade[..., None] - 1.0, 0, 1),
                   l + (b - l) * np.clip(shade[..., None], 0, 1))
    out = np.clip(out, 0, 255).astype(np.uint8)
    lay = Image.fromarray(out)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    img.paste(lay, (P(cx) - rr, P(cy) - rr), mask)


def chamfer(box, cut=18):
    x0, y0, x1, y1 = box
    return [(x0 + cut, y0), (x1 - cut, y0), (x1, y0 + cut), (x1, y1 - cut),
            (x1 - cut, y1), (x0 + cut, y1), (x0, y1 - cut), (x0, y0 + cut)]


def plug_poly(box, cut=18, fill=None, outline=None, width=1):
    img.paste(fill, (0, 0)) if False else None
    pts = B(chamfer(box, cut))
    if fill is not None:
        d.polygon(pts, fill=fill)
    if outline is not None:
        d.line(pts + [pts[0]], fill=outline, width=P(width), joint="curve")


def knob(cx, cy, r, angle=-60, accent=RED, label=None, sub=None,
         scale=None, scale_off=18, scale_size=7.0, scale_span=(-140, 140),
         scale_color=(205, 212, 220), scale_font=MONO):
    """RIGOL-style black knurled knob with red cap pointer and numeric dial."""
    shadow_circle(cx, cy, r + 2, blur=3, offset=(1, 3), alpha=170)
    d.ellipse(B((cx - r - 5, cy - r - 5, cx + r + 5, cy + r + 5)),
              fill=(24, 27, 31), outline=(12, 14, 17), width=P(1))
    d.ellipse(B((cx - r, cy - r, cx + r, cy + r)), fill=(32, 35, 40),
              outline=(78, 84, 92), width=P(1))
    n = 68 if r >= 28 else 52
    for i in range(n):
        a = 2 * math.pi * i / n
        c = (112, 118, 126) if i % 2 == 0 else (22, 25, 29)
        r0, r1 = r * 0.80, r * 0.98
        d.line(B((cx + math.cos(a) * r0, cy + math.sin(a) * r0,
                  cx + math.cos(a) * r1, cy + math.sin(a) * r1)), fill=c, width=P(1.1))
    radial_disc(cx, cy, r * 0.79, base=(66, 70, 76), hi=(132, 138, 146), lo=(20, 23, 27))
    for f in (0.70, 0.58):
        d.ellipse(B((cx - r * f, cy - r * f, cx + r * f, cy + r * f)),
                  outline=(48, 52, 58), width=P(0.7))
    if accent:
        d.ellipse(B((cx - r * 0.79, cy - r * 0.79, cx + r * 0.79, cy + r * 0.79)),
                  outline=accent, width=P(1.8))
    a = math.radians(angle)
    p0 = (cx + math.cos(a) * r * 0.30, cy + math.sin(a) * r * 0.30)
    p1 = (cx + math.cos(a) * r * 0.75, cy + math.sin(a) * r * 0.75)
    d.line(B((*p0, *p1)), fill=(245, 248, 250), width=P(2.4))
    if scale is not None:
        n = len(scale)
        span = scale_span[1] - scale_span[0]
        for i in range(n):
            aa = math.radians(scale_span[0] + span * i / (n - 1))
            d.line(B((cx + math.cos(aa) * (r + 6), cy + math.sin(aa) * (r + 6),
                      cx + math.cos(aa) * (r + 10), cy + math.sin(aa) * (r + 10))),
                   fill=(150, 158, 168), width=P(1))
            lr = r + scale_off
            txt(cx + math.cos(aa) * lr, cy + math.sin(aa) * lr, scale[i],
                scale_size, scale_color, scale_font, "mm")
    if label:
        txt(cx, cy + r + 19, label, 9.5, SILK, SEMI, "ma")
    if sub:
        txt(cx, cy + r + 32, sub, 8, DIM, REG, "ma")


def button(x, y, w, h, label="", active=None, led=None, font=SEMI, size=10,
           radius=6, line2=None):
    box = (x, y, x + w, y + h)
    shadow_box(box, radius=radius, blur=2, offset=(0, 2), alpha=140)
    if active:
        vgrad(box, (226, 186, 38), (184, 142, 18), radius=radius, outline=(255, 220, 70))
        tc = (32, 30, 20)
    else:
        vgrad(box, (76, 81, 88), (48, 52, 58), radius=radius, outline=(112, 118, 126))
        d.line(B((x + radius, y + 1, x + w - radius, y + 1)), fill=(112, 118, 126), width=P(1))
        tc = (228, 234, 240)
    if led:
        col = led if isinstance(led, tuple) else (255, 200, 30)
        lx, ly = x + w - 10, y + h / 2
        d.ellipse(B((lx - 3.2, ly - 3.2, lx + 3.2, ly + 3.2)), fill=col,
                  outline=(18, 20, 24), width=P(0.8))
    if label:
        cx = x + (w - 14 if led else w) / 2
        txt(cx, y + (h / 2 if not line2 else h * 0.34), label, size, tc, font, "mm")
    if line2:
        txt(x + w / 2, y + h * 0.70, line2, size * 0.84, DIM, REG, "mm")


def bnc(cx, cy, r, color, ch_num, hex_frame=True):
    """RIGOL hexagonal channel-colored BNC input with black bayonet body."""
    if hex_frame:
        hw, hh = r * 1.95, r * 1.55
        pts = [(cx - hw * 0.72, cy - hh), (cx + hw * 0.72, cy - hh),
               (cx + hw, cy - hh * 0.25), (cx + hw, cy + hh * 0.25),
               (cx + hw * 0.72, cy + hh), (cx - hw * 0.72, cy + hh),
               (cx - hw, cy + hh * 0.25), (cx - hw, cy - hh * 0.25)]
        shadow_box((cx - hw, cy - hh, cx + hw, cy + hh), radius=8, blur=3, alpha=150)
        d.polygon(B(pts), fill=(36, 39, 44), outline=color, width=P(2.6))
        # channel badge on top edge
        d.rounded_rectangle(B((cx - 14, cy - hh - 10, cx + 14, cy - hh + 8)),
                            radius=P(3), fill=color)
        txt(cx, cy - hh - 1, ch_num, 10, (20, 22, 26), BOLD, "mm")
    else:
        d.ellipse(B((cx - r - 6, cy - r - 6, cx + r + 6, cy + r + 6)),
                  fill=(32, 35, 40), outline=color, width=P(2))
    radial_disc(cx, cy, r * 0.96, base=(70, 74, 80), hi=(150, 156, 164), lo=(20, 23, 27))
    d.ellipse(B((cx - r * 0.96, cy - r * 0.96, cx + r * 0.96, cy + r * 0.96)),
              outline=(100, 106, 114), width=P(1.2))
    for a in (0, 180):
        ar = math.radians(a)
        lx, ly = cx + math.cos(ar) * r * 0.98, cy + math.sin(ar) * r * 0.98
        d.ellipse(B((lx - 4, ly - 3, lx + 4, ly + 3)), fill=(120, 126, 134),
                  outline=(22, 25, 29), width=P(0.8))
    d.ellipse(B((cx - r * 0.72, cy - r * 0.72, cx + r * 0.72, cy + r * 0.72)),
              fill=(30, 33, 38), outline=(16, 18, 22), width=P(1))
    for i in range(32):
        a = 2 * math.pi * i / 32
        d.line(B((cx + math.cos(a) * r * 0.60, cy + math.sin(a) * r * 0.60,
                  cx + math.cos(a) * r * 0.71, cy + math.sin(a) * r * 0.71)),
               fill=(130, 136, 144) if i % 2 == 0 else (42, 46, 52), width=P(0.8))
    d.ellipse(B((cx - r * 0.52, cy - r * 0.52, cx + r * 0.52, cy + r * 0.52)),
              fill=(14, 16, 19), outline=(8, 9, 11), width=P(1))
    d.ellipse(B((cx - r * 0.23, cy - r * 0.23, cx + r * 0.23, cy + r * 0.23)),
              fill=(216, 178, 86), outline=(132, 98, 36), width=P(1))
    d.ellipse(B((cx - r * 0.10, cy - r * 0.10, cx + r * 0.10, cy + r * 0.10)), fill=(42, 34, 18))


# ============================================================================
# 1. DARK CHASSIS WITH ANGULAR CHAMFERS + BRUSHED TEXTURE
# ============================================================================
vgrad((0, 0, 2048, 1280), (50, 53, 59), (28, 31, 35))
rng = np.random.default_rng(7)
noise = rng.normal(0, 2.2, (H // 2, W // 2, 1)).astype(np.float32)
noise = np.repeat(np.repeat(noise, 2, axis=0), 2, axis=1)
arr = np.clip(np.asarray(img).astype(np.float32) + noise, 0, 255).astype(np.uint8)
img = Image.fromarray(arr)
d = ImageDraw.Draw(img)

# outer angular bevel outline
outer = chamfer((2, 2, 2046, 1278), 28)
d.line(B(outer) + [B(outer[0])], fill=(118, 124, 132), width=P(2))
inner = chamfer((7, 7, 2041, 1273), 24)
d.line(B(inner) + [B(inner[0])], fill=(24, 26, 30), width=P(1.5))
vgrad((0, 0, 2048, 74), (60, 64, 70), (38, 41, 46))
d.line(B((0, 74, 2048, 74)), fill=(18, 20, 24), width=P(1.5))
d.line(B((0, 76, 2048, 76)), fill=(82, 88, 96), width=P(1))

# ============================================================================
# 2. RIGOL YELLOW LOGO BADGE + MODEL HEADER
# ============================================================================
d.rounded_rectangle(B((42, 16, 178, 56)), radius=P(5), fill=C1, outline=(255, 232, 110))
txt(110, 36, "RIGOL", 24, (24, 24, 22), BOLD, "mm")
txt(196, 36, "MSO5354", 17, (236, 240, 244), SEMI, "lm")
d.line(B((322, 20, 322, 54)), fill=(96, 102, 110), width=P(1))
txt(338, 29, "UltraVision II", 13, (255, 208, 0), SEMI, "lm")
txt(338, 47, "350 MHz   8 GSa/s   4 Analogs + 16 Digital Channels", 9.5, DIM, REG, "lm")
txt(2000, 36, "RIGOL TECHNOLOGIES CO., LTD.", 10, (160, 168, 176), SEMI, "rm")

# ============================================================================
# 3. DISPLAY BEZEL + ULTRAVISION II UI
# ============================================================================
plug_poly((24, 86, 1234, 864), cut=20, fill=(18, 20, 24), outline=(98, 104, 112), width=1.4)
plug_poly((32, 94, 1226, 856), cut=16, fill=(30, 33, 38), outline=(12, 14, 17), width=1)
SX0, SY0, SX1, SY1 = 48, 106, 1210, 828
vgrad((SX0, SY0, SX1, SY1), (12, 16, 22), (6, 9, 13))

# top status bar
vgrad((SX0, SY0, SX1, SY0 + 38), (34, 40, 48), (22, 27, 34))
d.line(B((SX0, SY0 + 38, SX1, SY0 + 38)), fill=(66, 76, 88), width=P(1))
txt(SX0 + 10, SY0 + 19, "RIGOL", 15, (255, 208, 0), BOLD, "lm")
txt(SX0 + 88, SY0 + 19, "T'D", 11, (120, 232, 190), SEMI, "lm")
top_items = [("H", (255, 208, 0)), ("20.0ns", (225, 232, 240)),
             ("8GSa/s", (150, 200, 255)), ("1.6kpts", (150, 200, 255)),
             ("Measure", (175, 225, 255)), ("STOP/RUN", (255, 208, 0)),
             ("D  0.00s", (130, 230, 160)), ("T  500mV", (255, 208, 0))]
xx = SX0 + 144
for lab, col in top_items:
    txt(xx, SY0 + 19, lab, 11, col, SEMI if lab.isalpha() else MONOB, "lm")
    xx += 95 if len(lab) < 7 else 118

# graticule
GX0, GY0, GW, GH = 66, 156, 1126, 594
DX, DY = GW / 10.0, GH / 8.0
for i in range(51):
    gx = GX0 + i * DX / 5
    for j in range(41):
        gy = GY0 + j * DY / 5
        if i % 5 and j % 5:
            d.point((P(gx), P(gy)), fill=(40, 48, 58))
for i in range(11):
    gx = GX0 + i * DX
    d.line(B((gx, GY0, gx, GY0 + GH)), fill=(56, 66, 78), width=P(0.8))
for j in range(9):
    gy = GY0 + j * DY
    d.line(B((GX0, gy, GX0 + GW, gy)), fill=(56, 66, 78), width=P(0.8))
d.line(B((GX0 + GW / 2, GY0, GX0 + GW / 2, GY0 + GH)), fill=(92, 106, 122), width=P(1))
d.line(B((GX0, GY0 + GH / 2, GX0 + GW, GY0 + GH / 2)), fill=(92, 106, 122), width=P(1))

# Counter popup (RIGOL distinctive blue-bordered box)
d.rounded_rectangle(B((GX0 + 10, GY0 + 10, GX0 + 254, GY0 + 104)), radius=P(4),
                    fill=(26, 34, 46), outline=(60, 160, 235), width=P(1.4))
d.rectangle(B((GX0 + 10, GY0 + 10, GX0 + 254, GY0 + 34)), fill=(32, 62, 92))
txt(GX0 + 22, GY0 + 22, "Counter", 11, (220, 238, 255), SEMI, "lm")
txt(GX0 + 242, GY0 + 22, "×", 13, (160, 200, 235), BOLD, "rm")
txt(GX0 + 22, GY0 + 48, "Frequency", 11, (170, 200, 228), REG, "lm")
txt(GX0 + 22, GY0 + 76, "78.469 MHz", 22, C1, MONOB, "lm")

# waveform layer
wf = Image.new("RGBA", (W, H), (0, 0, 0, 0))
wd = ImageDraw.Draw(wf)


def square(x0, x1, yc, amp, cycles, duty=0.5, phase=0, over=0.05):
    pts = []
    period = (x1 - x0) / cycles
    for x in range(int(x0), int(x1) + 1):
        u = ((x - x0) / period + phase) % 1.0
        v = 1.0 if u < duty else -1.0
        e = (u if u < duty else u - duty) / 0.02
        if e < 1:
            v = (1 if u < duty else -1) * (1 + over * math.sin(e * math.pi * 2.2) * math.exp(-e * 2))
        for brk in (0.0, duty):
            dist = min(abs(u - brk), 1 - abs(u - brk))
            if dist < 0.008:
                t = dist / 0.008
                v = (-1 + (v + 1) * (0.5 + 0.5 * t)) if brk == 0 else (1 + (v - 1) * (0.5 + 0.5 * t))
        pts.append((P(x), P(yc - v * amp)))
    return pts


# CH1 yellow square wave (main)
p1 = square(GX0, GX0 + GW, GY0 + DY * 2.6, DY * 1.15, 3.0, 0.5, 0, 0.05)
# CH2 pink square wave
p2 = square(GX0, GX0 + GW, GY0 + DY * 5.2, DY * 0.85, 3.0, 0.42, 0.16, 0.03)
# blue dense FFT / bus burst at top
burst = [(P(x), P(GY0 + DY * 1.05 - (abs(math.sin(x * 0.55)) * 22 + 6)))
         for x in range(int(GX0 + 260), int(GX0 + GW), 2)]
# green digital logic D0-D15
logic = []
for idx in range(8):
    ly = GY0 + DY * (6.25 + idx * 0.21)
    pts = []
    for x in range(int(GX0), int(GX0 + GW) + 1, 2):
        u = ((x - GX0) / (GW / 3.0)) % 1
        bit = int(u * 20 + idx * 3) % 2
        pts.append((P(x), P(ly - bit * 3.2)))
    logic.append(pts)

wd.line(p1, fill=(*C1, 255), width=P(2.5), joint="curve")
wd.line(p2, fill=(*C3, 240), width=P(2.1), joint="curve")
wd.line(burst, fill=(65, 125, 255, 210), width=P(1.4), joint="curve")
for i, lp in enumerate(logic):
    wd.line(lp, fill=(0, 226, 96, 200) if i % 2 == 0 else (120, 235, 130, 175), width=P(1.2))
glow = wf.filter(ImageFilter.GaussianBlur(P(3)))
img = Image.alpha_composite(img.convert("RGBA"), glow)
img = Image.alpha_composite(img, wf).convert("RGB")
d = ImageDraw.Draw(img)

# trigger marker
d.polygon(B((GX0 - 3, GY0 + DY * 2.6 - 7, GX0 + 12, GY0 + DY * 2.6,
             GX0 - 3, GY0 + DY * 2.6 + 7)), fill=C1)
d.line(B((GX0, GY0 + DY * 3.6, GX0 + GW, GY0 + DY * 3.6)), fill=(255, 208, 0, 80), width=P(1))
txt(GX0 + GW - 6, GY0 + DY * 3.6 - 14, "T  500mV", 10, C1, MONOB, "ra")

# bottom channel descriptor strip
vgrad((SX0, SY1 - 68, SX1, SY1), (24, 29, 36), (15, 19, 25))
d.line(B((SX0, SY1 - 68, SX1, SY1 - 68)), fill=(62, 72, 84), width=P(1))
for i, (c, val) in enumerate(zip(CH_COLORS, ["500mV", "200mV", "100mV", "500mV"])):
    bx = SX0 + 12 + i * 186
    d.rounded_rectangle(B((bx, SY1 - 56, bx + 24, SY1 - 26)), radius=P(3), fill=c)
    txt(bx + 12, SY1 - 41, str(i + 1), 11, (20, 22, 26), BOLD, "mm")
    txt(bx + 32, SY1 - 41, val, 10.5, c, MONOB, "lm")
    txt(bx + 32, SY1 - 16, "0.00V", 9, DIM, MONO, "lm")
txt(SX0 + 770, SY1 - 41, "D0:D15", 10, (0, 226, 96), SEMI, "lm")
txt(SX0 + 770, SY1 - 16, "L  GI  GI", 9, DIM, MONO, "lm")
txt(SX1 - 14, SY1 - 41, "STOP", 11, C1, BOLD, "rm")
txt(SX1 - 14, SY1 - 16, "MSO5354  01:18", 8.5, DIM, MONO, "rm")

# screen glass sheen
sheen = Image.new("RGBA", (W, H), (0, 0, 0, 0))
ImageDraw.Draw(sheen).polygon(B((SX0, SY0, SX0 + 460, SY0, SX0 + 160, SY1, SX0, SY1)),
                              fill=(180, 210, 240, 8))
img = Image.alpha_composite(img.convert("RGBA"), sheen).convert("RGB")
d = ImageDraw.Draw(img)
d.rectangle(B((SX0, SY0, SX1, SY1)), outline=(6, 8, 11), width=P(2))
txt(60, 842, "9\" Multi-touch Capacitive Screen", 9, (128, 136, 146), REG, "lm")

# ============================================================================
# 4. VERTICAL FUNCTION KEY COLUMN (RIGOL signature 7 red-LED keys)
# ============================================================================
vgrad((1244, 106, 1316, 828), (44, 48, 54), (32, 35, 40), outline=(86, 92, 100))
for i in range(7):
    ky = 118 + i * 92
    button(1252, ky, 56, 76, None, led=(255, 92, 42), radius=5)
    txt(1280, ky + 28, "F" + str(i + 1), 9, (175, 183, 192), SEMI, "mm")
button(1252, 766, 56, 54, "HELP", radius=5, size=8)

# ============================================================================
# 5. RIGHT CONTROL PANEL
# ============================================================================
RX0, RX1 = 1328, 2020
plug_poly((RX0, 86, RX1, 1052), cut=16, fill=(42, 46, 52), outline=(104, 110, 118), width=1.2)
plug_poly((RX0 + 6, 92, RX1 - 6, 1046), cut=12, fill=(48, 52, 58), outline=(28, 31, 36), width=1)

# --- Acquisition / Run Control top row ---
for i, (lab, led, act) in enumerate([
        ("CLEAR", None, False), ("AUTO", None, False),
        ("RUN/STOP", (110, 235, 140), False), ("SINGLE", (255, 168, 40), False)]):
    button(1344 + i * 164, 104, 152, 44, lab, led=led, active=act, size=11.5, radius=10)
txt(1344, 160, "ACQUISITION / RUN CONTROL", 8.5, DIM, SEMI, "la")

# --- Horizontal scale knob + function matrix ---
SEC = ["5n", "10n", "20n", "50n", "100n", "200n", "500n", "1u", "2u", "5u", "10u"]
knob(1406, 224, 30, angle=-84, label="H SCALE", sub="20.0ns",
     scale=SEC, scale_off=18, scale_size=6.6, scale_color=(215, 222, 230))
button(1370, 294, 72, 30, "HORIZ", size=9, radius=5)
button(1370, 330, 72, 30, "MENU", size=9, radius=5)

matrix = [("Measure", "Acquire", "Display"), ("Cursor", "Save", "Utility")]
for r, row in enumerate(matrix):
    for c, lab in enumerate(row):
        button(1480 + c * 116, 180 + r * 64, 104, 52, lab, size=10.5, radius=7)
# right utility column
button(1840, 180, 152, 52, "Menu", active=False, led=(255, 210, 40), size=11, radius=7)
button(1840, 244, 152, 52, "Set to 50%", size=10.5, radius=7)
knob(1916, 372, 24, angle=-90, accent=(70, 175, 255), label="MULTI V0",
     scale=["-", "0", "+"], scale_span=(-140, -40), scale_off=14, scale_size=9,
     scale_font=SEMI)
button(1840, 428, 152, 46, "Force", size=10.5, radius=7)

# --- Trigger sub-panel (angular outline) ---
plug_poly((1352, 382, 1820, 572), cut=12, fill=(52, 56, 62), outline=(120, 126, 134), width=1)
txt(1366, 394, "TRIGGER", 9.5, (220, 226, 232), SEMI, "la")
txt(1806, 394, "EDGE / PULSE / SERIAL", 8, DIM, REG, "ra")
knob(1434, 474, 32, angle=-35, label="LEVEL", sub="500mV",
     scale=["-2", "-1", "0", "+1", "+2"], scale_off=16, scale_size=6.8)
button(1510, 432, 90, 40, "TRIG", size=10, radius=6)
button(1510, 480, 90, 40, "MENU", size=10, radius=6)
knob(1740, 474, 24, angle=-90, accent=(255, 208, 0), label="H POS",
     scale=["−", "0", "+"], scale_span=(-140, -40), scale_off=14,
     scale_size=9, scale_font=SEMI)
for i, sym in enumerate(["◀", "●", "▶"]):
    # draw triangles/circle rather than rely on glyphs
    bx = 1580 + i * 66
    button(bx, 512, 52, 42, None, radius=6)
    if i == 0:
        d.polygon(B((bx + 20, 533, bx + 32, 526, bx + 32, 540)), fill=(230, 236, 242))
    elif i == 1:
        d.ellipse(B((bx + 21, 527, bx + 31, 537)), fill=(230, 236, 242))
    else:
        d.polygon(B((bx + 32, 533, bx + 20, 526, bx + 20, 540)), fill=(230, 236, 242))

# --- Vertical zone ---
d.line(B((1340, 588, 2008, 588)), fill=(116, 122, 130), width=P(1))
txt(1346, 596, "VERTICAL", 10.5, (228, 234, 240), SEMI, "la")
txt(2004, 596, "CHANNEL 1 – 4", 8.5, DIM, REG, "ra")
V_DIV = ["5m", "10m", "20m", "50m", "100m", "200m", "500m", "1", "2", "5", "10"]
col_xs = [1396, 1556, 1716, 1876]
for i, (cx, c) in enumerate(zip(col_xs, CH_COLORS)):
    knob(cx, 666, 22, angle=-90, accent=c, label="POSITION",
         scale=["−", "0", "+"], scale_span=(-140, -40), scale_off=13,
         scale_size=9, scale_font=SEMI, scale_color=(210, 218, 226))
    # colored CH key
    shadow_box((cx - 42, 734, cx + 42, 786), radius=7, blur=2, alpha=140)
    d.rounded_rectangle(B((cx - 42, 734, cx + 42, 786)), radius=P(7),
                        fill=(30, 33, 38), outline=c, width=P(2.4))
    txt(cx, 760, str(i + 1), 20, c, BOLD, "mm")
    # V/div scale knob
    ang = [28, 0, -28, 28][i]
    knob(cx, 878, 28, angle=ang, accent=c, label="SCALE  " + ["500mV", "200mV", "100mV", "500mV"][i],
         scale=V_DIV, scale_off=15, scale_size=6.5)
    button(cx - 52, 956, 48, 30, "Couple", size=8, radius=5)
    button(cx + 4, 956, 48, 30, "BW", size=8, radius=5)
    button(cx - 52, 992, 48, 30, "Probe", size=8, radius=5)
    button(cx + 4, 992, 48, 30, "Invert", size=8, radius=5)
# MATH / REF oval buttons between CH keys
for mx, lab in [(1476, "MATH"), (1636, "REF"), (1796, "ADD")]:
    button(mx - 34, 744, 68, 32, lab, size=8.5, radius=10)

# ============================================================================
# 6. BOTTOM CONNECTOR ROW
# ============================================================================
d.line(B((24, 1068, 2024, 1068)), fill=(112, 118, 126), width=P(1.5))
d.line(B((24, 1070, 2024, 1070)), fill=(20, 22, 26), width=P(1))
vgrad((24, 1072, 2024, 1254), (48, 52, 58), (30, 33, 38))

# Power rocker
shadow_box((60, 1116, 124, 1180), radius=5, blur=3, alpha=150)
vgrad((60, 1116, 124, 1180), (24, 27, 31), (16, 18, 22), radius=5, outline=(106, 112, 120))
d.rectangle(B((70, 1126, 114, 1170)), fill=(44, 48, 54), outline=(92, 98, 106))
d.line(B((72, 1148, 112, 1148)), fill=(12, 14, 17), width=P(2))
txt(92, 1196, "POWER", 8.5, DIM, SEMI, "ma")
# USB
shadow_box((152, 1124, 212, 1172), radius=4, blur=2)
d.rounded_rectangle(B((152, 1124, 212, 1172)), radius=P(4), fill=(20, 22, 26), outline=(104, 110, 118))
d.rectangle(B((158, 1132, 206, 1164)), fill=(10, 12, 15))
d.rectangle(B((160, 1138, 204, 1159)), fill=(16, 82, 152))
txt(182, 1196, "USB HOST", 8.5, DIM, SEMI, "ma")
# EXT TRIG + Probe Comp BNCs
bnc(276, 1150, 28, (150, 158, 166), "", hex_frame=False)
txt(276, 1196, "EXT TRIG", 8.5, DIM, SEMI, "ma")
bnc(368, 1150, 28, (150, 158, 166), "", hex_frame=False)
txt(368, 1196, "PROBE COMP", 8.5, DIM, SEMI, "ma")
# Digital logic pod
shadow_box((438, 1114, 764, 1198), radius=5, blur=3)
d.rounded_rectangle(B((438, 1114, 764, 1198)), radius=P(5),
                    fill=(22, 25, 29), outline=(110, 116, 124))
for r in range(2):
    for c in range(28):
        px, py = 450 + c * 11, 1128 + r * 26
        d.rectangle(B((px, py, px + 6, py + 14)), fill=(12, 14, 17), outline=(146, 152, 160))
txt(601, 1182, "DIGITAL  D0 – D15", 9.5, (215, 222, 230), SEMI, "mm")
txt(601, 1210, "16-CHANNEL LOGIC ANALYZER", 8, DIM, REG, "ma")
# CAUTION
d.polygon(B((804, 1122, 824, 1156, 784, 1156)), fill=C1, outline=(100, 80, 10))
txt(804, 1142, "!", 14, (24, 22, 10), BOLD, "mm")
txt(834, 1124, "CAUTION", 10, (235, 240, 245), BOLD, "la")
txt(834, 1140, "Maximum input: 300 V CAT II (10:1 probe)", 8.5, DIM, REG, "la")
txt(834, 1154, "50 Ω input: 5 Vrms max, 10 % overvoltage", 8.5, DIM, REG, "la")
txt(834, 1168, "Refer servicing to qualified personnel", 8.5, DIM, REG, "la")
txt(834, 1194, "1 MΩ < 15 pF  |  50 Ω    300 V CAT II", 8.5, (170, 178, 186), SEMI, "la")

# 4 hexagonal channel BNC inputs (RIGOL signature)
for i, (cx, c) in enumerate(zip([1326, 1520, 1714, 1908], CH_COLORS)):
    bnc(cx, 1154, 40, c, str(i + 1), hex_frame=True)
    txt(cx, 1236, "1 MΩ / 50 Ω", 8.5, DIM, REG, "ma")

# corner screws
for sx, sy in [(26, 1254), (2022, 1254)]:
    radial_disc(sx, sy, 5, base=(90, 95, 102), hi=(150, 156, 164), lo=(26, 29, 33))
    d.line(B((sx - 3, sy, sx + 3, sy)), fill=(20, 22, 26), width=P(1.2))

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "rigol_mso5354_panel_4096x2560.png")
img.save(out, "PNG", optimize=True)
print("Saved:", out, img.size)

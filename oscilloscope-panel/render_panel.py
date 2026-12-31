# -*- coding: utf-8 -*-
"""Generate a high-resolution (4096x2560) mainstream 4-channel MSO front panel texture."""
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

S = 2  # supersample factor: logical 2048x1280 -> output 4096x2560
W, H = 2048 * S, 1280 * S

FONT_DIR = r"C:\Windows\Fonts"
REG = os.path.join(FONT_DIR, "arial.ttf")
BOLD = os.path.join(FONT_DIR, "arialbd.ttf")
MONO = os.path.join(FONT_DIR, "consola.ttf")
MONOB = os.path.join(FONT_DIR, "consolab.ttf")
SEMI = os.path.join(FONT_DIR, "segoeuib.ttf")
SEGOE = os.path.join(FONT_DIR, "segoeui.ttf")

_fonts = {}


def F(path, size, bold=False):
    key = (path, round(size * S, 1), bold)
    if key not in _fonts:
        _fonts[key] = ImageFont.truetype(path, int(round(size * S)))
    return _fonts[key]


def P(v):
    return int(round(v * S))


def B(b):
    if isinstance(b[0], (tuple, list)):
        return [B(x) for x in b]
    return tuple(int(round(v * S)) for v in b)


COL = {
    "ch1": (255, 208, 0),
    "ch2": (0, 198, 132),
    "ch3": (38, 148, 238),
    "ch4": (236, 56, 84),
    "panel": (232, 234, 236),
    "panel_hi": (244, 245, 246),
    "panel_lo": (216, 220, 224),
    "dark": (42, 47, 53),
    "line": (168, 174, 180),
    "silk": (78, 84, 91),
    "btn": (223, 227, 231),
    "btn_lo": (200, 205, 210),
}

img = Image.new("RGB", (W, H), COL["panel"])
d = ImageDraw.Draw(img)


def txt(x, y, s, size=12, color=None, font=REG, anchor="la", bold=False):
    d.text((P(x), P(y)), s, fill=color or COL["silk"],
           font=F(font, size, bold), anchor=anchor)


def vgrad(box, top, bottom, radius=0, outline=None, width=1):
    x0, y0, x1, y1 = [P(v) for v in box]
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    t = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    a = np.array(top, dtype=np.float32)[None, None, :]
    b = np.array(bottom, dtype=np.float32)[None, None, :]
    arr = np.repeat(a * (1 - t) + b * t, w, axis=1).astype(np.uint8)
    layer = Image.fromarray(arr, "RGB")
    if radius:
        mask = Image.new("L", (w, h), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=P(radius), fill=255)
        img.paste(layer, (x0, y0), mask)
        if outline:
            d.rounded_rectangle((x0, y0, x1 - 1, y1 - 1), radius=P(radius),
                                outline=outline, width=P(width))
    else:
        img.paste(layer, (x0, y0))
        if outline:
            d.rectangle((x0, y0, x1 - 1, y1 - 1), outline=outline, width=P(width))


def hgrad(box, left, right, radius=0, outline=None, width=1):
    x0, y0, x1, y1 = [P(v) for v in box]
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    t = np.linspace(0, 1, w, dtype=np.float32)[None, :, None]
    a = np.array(left, dtype=np.float32)[None, None, :]
    b = np.array(right, dtype=np.float32)[None, None, :]
    arr = np.repeat(a * (1 - t) + b * t, h, axis=0).astype(np.uint8)
    layer = Image.fromarray(arr, "RGB")
    if radius:
        mask = Image.new("L", (w, h), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=P(radius), fill=255)
        img.paste(layer, (x0, y0), mask)
        if outline:
            d.rounded_rectangle((x0, y0, x1 - 1, y1 - 1), radius=P(radius),
                                outline=outline, width=P(width))
    else:
        img.paste(layer, (x0, y0))
        if outline:
            d.rectangle((x0, y0, x1 - 1, y1 - 1), outline=outline, width=P(width))


def shadow_box(box, radius=6, blur=4, offset=(2, 4), alpha=90):
    x0, y0, x1, y1 = B(box)
    ox, oy = P(offset[0]), P(offset[1])
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(lay).rounded_rectangle((x0 + ox, y0 + oy, x1 + ox, y1 + oy),
                                          radius=P(radius), fill=(15, 20, 26, alpha))
    lay = lay.filter(ImageFilter.GaussianBlur(P(blur)))
    img.paste(Image.alpha_composite(img.convert("RGBA"), lay).convert("RGB"))


def shadow_circle(cx, cy, r, blur=4, offset=(2, 4), alpha=95):
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    x, y, rr = P(cx + offset[0]), P(cy + offset[1]), P(r)
    ImageDraw.Draw(lay).ellipse((x - rr, y - rr, x + rr, y + rr), fill=(12, 16, 22, alpha))
    lay = lay.filter(ImageFilter.GaussianBlur(P(blur)))
    global img, d
    img = Image.alpha_composite(img.convert("RGBA"), lay).convert("RGB")
    d = ImageDraw.Draw(img)


def radial_disc(cx, cy, r, base=(212, 216, 220), hi=(250, 251, 252), lo=(120, 126, 134),
                light=(-0.45, -0.55), accent=None):
    """Physically shaded circular cap with directional lighting."""
    rr = P(r)
    size = rr * 2 + 2
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    nx = (xx - rr) / max(1, rr)
    ny = (yy - rr) / max(1, rr)
    dist = np.sqrt(nx * nx + ny * ny)
    lx, ly = light
    lam = np.clip(nx * lx + ny * ly + 0.62, 0, 1.35)
    # spherical normal shading + rim darkening
    z = np.sqrt(np.clip(1 - np.minimum(dist, 1) ** 2, 0, 1))
    shade = 0.42 + 0.58 * np.clip(z * 0.75 + lam * 0.55, 0, 1.25)
    shade *= np.clip(1.12 - 0.22 * (dist ** 4), 0, 1)
    b = np.array(base, np.float32)
    h = np.array(hi, np.float32)
    loarr = np.array(lo, np.float32)
    out = np.where(shade[..., None] >= 1.0,
                   b + (h - b) * np.clip(shade[..., None] - 1.0, 0, 1),
                   loarr + (b - loarr) * np.clip(shade[..., None], 0, 1))
    if accent is not None:
        ring = (dist > 0.72) & (dist < 0.86)
        a = np.array(accent, np.float32)
        out = np.where(ring[..., None], a * (0.75 + 0.35 * shade[..., None]), out)
    out = np.clip(out, 0, 255).astype(np.uint8)
    layer = Image.fromarray(out, "RGB")
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    img.paste(layer, (P(cx) - rr, P(cy) - rr), mask)


def knob(cx, cy, r, accent=None, angle=-38, pointer=True, ticks=True, label=None,
         sub=None, small=False, scale=None, scale_off=18, scale_size=7.2,
         scale_span=(-140, 140), scale_color=(86, 92, 99), scale_font=MONO):
    """Detailed knurled instrument rotary encoder."""
    shadow_circle(cx, cy, r + 3, blur=3, offset=(2, 4), alpha=110)
    # outer recessed collar
    d.ellipse(B((cx - r - 5, cy - r - 5, cx + r + 5, cy + r + 5)),
              fill=(176, 181, 187), outline=(136, 142, 149), width=P(1))
    d.ellipse(B((cx - r - 2, cy - r - 2, cx + r + 2, cy + r + 2)),
              fill=(96, 101, 108), outline=(70, 75, 82), width=P(1))
    # knurled grip ring
    d.ellipse(B((cx - r, cy - r, cx + r, cy + r)), fill=(80, 85, 92))
    n = 72 if r >= 30 else 52
    for i in range(n):
        a = 2 * math.pi * i / n
        c = (156, 161, 168) if i % 2 == 0 else (58, 63, 70)
        r0, r1 = r * 0.80, r * 0.98
        d.line(B((cx + math.cos(a) * r0, cy + math.sin(a) * r0,
                  cx + math.cos(a) * r1, cy + math.sin(a) * r1)),
               fill=c, width=P(1.1))
    # brushed metal cap
    radial_disc(cx, cy, r * 0.80,
                base=(206, 210, 214) if not small else (198, 203, 208),
                hi=(250, 251, 252), lo=(110, 116, 124))
    # concentric machined grooves on cap
    for f in (0.72, 0.63, 0.52):
        d.ellipse(B((cx - r * f, cy - r * f, cx + r * f, cy + r * f)),
                  outline=(172, 177, 183), width=P(0.6))
    if accent:
        d.ellipse(B((cx - r * 0.80, cy - r * 0.80, cx + r * 0.80, cy + r * 0.80)),
                  outline=accent, width=P(2.2))
    # pointer mark
    if pointer:
        a = math.radians(angle)
        p0 = (cx + math.cos(a) * r * 0.28, cy + math.sin(a) * r * 0.28)
        p1 = (cx + math.cos(a) * r * 0.76, cy + math.sin(a) * r * 0.76)
        d.line(B((*p0, *p1)), fill=(38, 43, 50), width=P(2.4))
        d.line(B((p1[0] - 1, p1[1] - 1, p1[0], p1[1])), fill=(255, 255, 255), width=P(1))
    # calibration tick marks + silkscreen scale values around knob
    if scale is not None:
        n = len(scale)
        span = scale_span[1] - scale_span[0]
        for i in range(n):
            a = math.radians(scale_span[0] + span * i / (n - 1))
            r0, r1 = r + 6, r + 11
            d.line(B((cx + math.cos(a) * r0, cy + math.sin(a) * r0,
                      cx + math.cos(a) * r1, cy + math.sin(a) * r1)),
                   fill=(110, 116, 123), width=P(1.1))
            lr = r + scale_off
            txt(cx + math.cos(a) * lr, cy + math.sin(a) * lr, scale[i],
                scale_size, scale_color, scale_font, "mm")
    elif ticks:
        for i in range(11):
            a = math.radians(-140 + i * 28)
            r0, r1 = r + 8, r + (14 if i % 5 == 0 else 11)
            d.line(B((cx + math.cos(a) * r0, cy + math.sin(a) * r0,
                      cx + math.cos(a) * r1, cy + math.sin(a) * r1)),
                   fill=(122, 128, 135), width=P(1 if i % 5 else 1.4))
    if label:
        txt(cx, cy + r + 20, label, 10.5, COL["silk"], SEMI, "ma")
    if sub:
        txt(cx, cy + r + 33, sub, 8.5, (118, 124, 131), REG, "ma")


def button(x, y, w, h, label="", active=False, accent=None, font=SEMI, size=10.5,
           small=False, led=False, radius=4, line2=None):
    box = (x, y, x + w, y + h)
    shadow_box(box, radius=radius, blur=2, offset=(0, 2), alpha=65)
    if active and accent:
        top = tuple(min(255, c + 18) for c in accent)
        bot = tuple(max(0, c - 22) for c in accent)
        vgrad(box, top, bot, radius=radius, outline=tuple(max(0, c - 60) for c in accent))
    else:
        vgrad(box, (238, 241, 244) if not small else (232, 235, 238),
              (205, 210, 215) if not small else (200, 205, 211),
              radius=radius, outline=(145, 151, 158))
    # top specular line
    d.line(B((x + radius, y + 1.5, x + w - radius, y + 1.5)), fill=(252, 253, 254), width=P(1))
    if led:
        col = accent or (56, 200, 96)
        cx, cy = x + w - 8, y + h / 2
        d.ellipse(B((cx - 3, cy - 3, cx + 3, cy + 3)), fill=col,
                  outline=(90, 95, 100), width=P(0.6))
    tc = (255, 255, 255) if (active and accent and sum(accent) < 420) else (55, 61, 68)
    if label:
        txt(x + (w - 10 if led else w) / 2, y + (h / 2 if not line2 else h * 0.36),
            label, size, tc, font, "mm")
    if line2:
        txt(x + (w - 10 if led else w) / 2, y + h * 0.70, line2, size * 0.82, tc, REG, "mm")
    return box


def section_header(x, y, w, title, right=None):
    d.line(B((x, y, x + w, y)), fill=(150, 156, 163), width=P(1))
    txt(x + 4, y + 8, title, 11.5, (62, 68, 75), SEMI, "la")
    if right:
        txt(x + w - 4, y + 8, right, 8.5, (126, 132, 139), REG, "ra")
    d.line(B((x, y + 26, x + w, y + 26)), fill=(204, 209, 214), width=P(0.7))


def bnc(cx, cy, r, color, ch_label, sub="1 MΩ  <15 pF"):
    """Realistic BNC input connector with colored identification ring."""
    # colored mounting square
    s = r * 2.32
    box = (cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2)
    shadow_box(box, radius=8, blur=3, offset=(1, 3), alpha=85)
    vgrad(box, tuple(min(255, c + 40) for c in color),
          tuple(max(0, c - 25) for c in color), radius=8,
          outline=tuple(max(0, c - 70) for c in color))
    # inner dark inset
    d.rounded_rectangle(B((cx - r * 1.08, cy - r * 1.08, cx + r * 1.08, cy + r * 1.08)),
                        radius=P(5), fill=(226, 229, 232), outline=(120, 126, 132), width=P(1))
    # bayonet outer shell
    radial_disc(cx, cy, r * 0.98, base=(178, 182, 187), hi=(243, 245, 247), lo=(88, 93, 100))
    d.ellipse(B((cx - r * 0.98, cy - r * 0.98, cx + r * 0.98, cy + r * 0.98)),
              outline=(92, 97, 104), width=P(1.4))
    # bayonet lugs
    for a in (0, 180):
        ar = math.radians(a)
        lx, ly = cx + math.cos(ar) * r * 1.00, cy + math.sin(ar) * r * 1.00
        d.ellipse(B((lx - 4, ly - 3, lx + 4, ly + 3)), fill=(195, 199, 204),
                  outline=(92, 97, 104), width=P(0.8))
    # threaded inner ring
    d.ellipse(B((cx - r * 0.76, cy - r * 0.76, cx + r * 0.76, cy + r * 0.76)),
              fill=(118, 123, 130), outline=(72, 77, 84), width=P(1))
    for i in range(36):
        a = 2 * math.pi * i / 36
        p0 = (cx + math.cos(a) * r * 0.64, cy + math.sin(a) * r * 0.64)
        p1 = (cx + math.cos(a) * r * 0.75, cy + math.sin(a) * r * 0.75)
        d.line(B((*p0, *p1)), fill=(172, 177, 182) if i % 2 == 0 else (84, 89, 96), width=P(0.8))
    # dielectric + gold center socket
    d.ellipse(B((cx - r * 0.58, cy - r * 0.58, cx + r * 0.58, cy + r * 0.58)),
              fill=(36, 39, 44), outline=(24, 27, 31), width=P(1))
    d.ellipse(B((cx - r * 0.25, cy - r * 0.25, cx + r * 0.25, cy + r * 0.25)),
              fill=(214, 176, 82), outline=(140, 106, 40), width=P(1))
    d.ellipse(B((cx - r * 0.11, cy - r * 0.11, cx + r * 0.11, cy + r * 0.11)), fill=(48, 40, 22))
    # channel label badge at upper-left of connector
    d.rounded_rectangle(B((cx - s / 2 + 6, cy - s / 2 + 5, cx - s / 2 + 32, cy - s / 2 + 27)),
                        radius=P(3), fill=(38, 43, 49))
    txt(cx - s / 2 + 19, cy - s / 2 + 16, ch_label, 12, color, BOLD, "mm")
    txt(cx, cy + s / 2 + 12, sub, 8.2, (96, 102, 109), REG, "ma")


def screw(cx, cy, r=6):
    radial_disc(cx, cy, r, base=(188, 192, 197), hi=(235, 238, 241), lo=(108, 113, 119))
    d.ellipse(B((cx - r, cy - r, cx + r, cy + r)), outline=(112, 117, 123), width=P(0.8))
    d.line(B((cx - r * 0.55, cy, cx + r * 0.55, cy)), fill=(96, 101, 107), width=P(1.4))


# ============================================================================
# 1. CHASSIS BASE + BRUSHED METAL TEXTURE
# ============================================================================
vgrad((0, 0, 2048, 1280), (238, 240, 242), (218, 222, 226))
rng = np.random.default_rng(42)
noise = rng.normal(0, 2.0, (H // 2, W // 2, 1)).astype(np.float32)
noise = np.repeat(noise, 2, axis=0)
noise = np.repeat(noise, 2, axis=1)
arr = np.asarray(img).astype(np.float32) + noise
arr = np.clip(arr, 0, 255).astype(np.uint8)
img = Image.fromarray(arr, "RGB")
d = ImageDraw.Draw(img)

# subtle horizontal brushed streaks
for _ in range(140):
    yy = int(rng.integers(0, H))
    x0 = int(rng.integers(0, W // 2))
    ln = int(rng.integers(200, 1600))
    a = int(rng.integers(6, 16))
    col = (255, 255, 255, a) if rng.random() > 0.5 else (110, 116, 122, a)
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(ov).line((x0 * S, yy, min(W, x0 * S + ln * S), yy), fill=col, width=1)
    img = Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")
d = ImageDraw.Draw(img)

# outer chassis bevel / seam
d.rectangle(B((0, 0, 2047, 1279)), outline=(150, 156, 162), width=P(2))
d.line(B((4, 4, 2044, 4)), fill=(255, 255, 255), width=P(1.5))
d.line(B((4, 4, 4, 1276)), fill=(250, 251, 252), width=P(1.5))
d.line(B((4, 1275, 2044, 1275)), fill=(166, 171, 177), width=P(2))
vgrad((0, 0, 2048, 78), (246, 247, 248), (224, 227, 230))
d.line(B((0, 78, 2048, 78)), fill=(172, 178, 184), width=P(1))
d.line(B((0, 79, 2048, 79)), fill=(252, 252, 253), width=P(1))

# ============================================================================
# 2. BRAND HEADER
# ============================================================================
# stylized red waveform logo
logo = [(48, 48), (60, 48), (66, 30), (74, 62), (82, 42), (90, 48), (104, 48)]
d.line(B(logo), fill=(226, 34, 48), width=P(4), joint="curve")
txt(114, 40, "KEYVUE", 30, (44, 49, 56), SEMI, "lm")
txt(258, 41, "InfiniiScope", 15, (104, 110, 117), SEGOE, "lm")
d.line(B((366, 24, 366, 56)), fill=(182, 188, 194), width=P(1))
txt(382, 40, "MSO-X 4024T   Digital Storage Oscilloscope   200 MHz   4 GSa/s   4 Analog + 16 Digital Channels",
    12, (88, 94, 101), REG, "lm")
# right header badge
d.rounded_rectangle(B((1760, 20, 2000, 58)), radius=P(4),
                    fill=(224, 228, 232), outline=(168, 174, 180), width=P(1))
txt(1880, 39, "MEASURE  •  ANALYZE  •  DISCOVER", 9.5, (96, 102, 109), SEMI, "mm")

# ============================================================================
# 3. DISPLAY BEZEL + LCD SCREEN
# ============================================================================
shadow_box((34, 90, 1418, 916), radius=12, blur=5, offset=(2, 5), alpha=105)
vgrad((34, 90, 1418, 916), (52, 56, 62), (28, 31, 36), radius=12,
      outline=(140, 145, 151))
d.rounded_rectangle(B((40, 96, 1412, 910)), radius=P(9),
                    outline=(92, 98, 105), width=P(1))
# LCD active area
SX0, SY0, SX1, SY1 = 58, 110, 1394, 826
d.rectangle(B((SX0 - 2, SY0 - 2, SX1 + 2, SY1 + 2)), fill=(15, 18, 22))
vgrad((SX0, SY0, SX1, SY1), (16, 20, 26), (8, 11, 15))

# --- LCD top status bar ---
vgrad((SX0, SY0, SX1, SY0 + 40), (40, 46, 55), (28, 33, 41))
d.line(B((SX0, SY0 + 40, SX1, SY0 + 40)), fill=(72, 80, 90), width=P(1))
# channel descriptors
cdesc = [("1", "1.00 V", COL["ch1"]), ("2", "500 mV", COL["ch2"]),
         ("3", "200 mV", COL["ch3"]), ("4", "1.00 V", COL["ch4"])]
cx = SX0 + 10
for ch, val, c in cdesc:
    d.rounded_rectangle(B((cx, SY0 + 6, cx + 112, SY0 + 34)), radius=P(3),
                        fill=(30, 35, 42), outline=c, width=P(1.2))
    d.rounded_rectangle(B((cx + 3, SY0 + 9, cx + 27, SY0 + 31)), radius=P(2), fill=c)
    txt(cx + 15, SY0 + 20, ch, 12, (20, 24, 28), BOLD, "mm")
    txt(cx + 34, SY0 + 20, val, 11.5, c, MONOB, "lm")
    cx += 120
txt(SX0 + 510, SY0 + 20, "0.0s", 11.5, (215, 222, 230), MONOB, "lm")
txt(SX0 + 560, SY0 + 20, "20.00ns/div", 11.5, (215, 222, 230), MONOB, "lm")
d.rounded_rectangle(B((SX0 + 686, SY0 + 6, SX0 + 746, SY0 + 34)), radius=P(3),
                    fill=(28, 76, 52), outline=(64, 200, 126), width=P(1))
txt(SX0 + 716, SY0 + 20, "Stop", 11, (140, 255, 190), SEMI, "mm")
txt(SX0 + 760, SY0 + 20, "Trig'd", 10.5, (120, 210, 255), REG, "lm")
d.rounded_rectangle(B((SX0 + 980, SY0 + 6, SX1 - 8, SY0 + 34)), radius=P(3),
                    fill=(30, 35, 42), outline=(150, 96, 230), width=P(1))
txt(SX0 + 992, SY0 + 20, "FFT", 10.5, (196, 156, 255), SEMI, "lm")
txt(SX1 - 20, SY0 + 20, "500 mV/div", 10.5, (196, 156, 255), MONOB, "rm")

# --- Graticule ---
GX0, GY0, GW, GH = 78, 162, 1068, 600
DX, DY = GW / 10.0, GH / 8.0
# subtle dotted minor grid (5 subdivisions per division)
for i in range(51):
    gx = GX0 + i * DX / 5
    for j in range(41):
        gy = GY0 + j * DY / 5
        if i % 5 and j % 5:
            d.point((P(gx), P(gy)), fill=(46, 54, 64))
for i in range(11):
    gx = GX0 + i * DX
    d.line(B((gx, GY0, gx, GY0 + GH)), fill=(62, 72, 84), width=P(0.8))
for j in range(9):
    gy = GY0 + j * DY
    d.line(B((GX0, gy, GX0 + GW, gy)), fill=(62, 72, 84), width=P(0.8))
# major center crosshair with ticks
d.line(B((GX0 + GW / 2, GY0, GX0 + GW / 2, GY0 + GH)), fill=(96, 110, 126), width=P(1))
d.line(B((GX0, GY0 + GH / 2, GX0 + GW, GY0 + GH / 2)), fill=(96, 110, 126), width=P(1))
for i in range(51):
    gx = GX0 + i * DX / 5
    tl = 4 if i % 5 == 0 else 2
    d.line(B((gx, GY0 + GH / 2 - tl, gx, GY0 + GH / 2 + tl)), fill=(120, 134, 150), width=P(0.8))
for j in range(41):
    gy = GY0 + j * DY / 5
    tl = 4 if j % 5 == 0 else 2
    d.line(B((GX0 + GW / 2 - tl, gy, GX0 + GW / 2 + tl, gy)), fill=(120, 134, 150), width=P(0.8))

# --- Waveform layer with glow ---
wf = Image.new("RGBA", (W, H), (0, 0, 0, 0))
wd = ImageDraw.Draw(wf)


def square_wave(x0, x1, ycenter, amp, cycles, duty=0.5, phase=0.0, overshoot=0.04, edge=2.6):
    pts = []
    period = (x1 - x0) / cycles
    steps = int(x1 - x0)
    for k in range(steps + 1):
        x = x0 + k
        u = ((x - x0) / period + phase) % 1.0
        if u < duty:
            v = 1.0
            # ringing right after rising edge
            e = u / 0.02
            if e < 1:
                v = 1 + overshoot * math.sin(e * math.pi * 2.2) * math.exp(-e * 2)
        else:
            v = -1.0
            e = (u - duty) / 0.02
            if e < 1:
                v = -1 - overshoot * math.sin(e * math.pi * 2.2) * math.exp(-e * 2)
        # smooth edge transition near discontinuities
        for brk in (0.0, duty):
            dist = min(abs(u - brk), 1 - abs(u - brk))
            if dist < 0.008:
                t = dist / 0.008
                if brk == 0.0:
                    v = -1 + (v + 1) * (0.5 + 0.5 * t)
                else:
                    v = 1 + (v - 1) * (0.5 + 0.5 * t)
        pts.append((P(x), P(ycenter - v * amp)))
    return pts


# CH1 yellow square wave
p1 = square_wave(GX0, GX0 + GW, GY0 + DY * 2.35, DY * 1.25, 2.5, 0.50, 0.0, 0.055)
# CH2 magenta square wave (phase shifted, smaller)
p2 = square_wave(GX0, GX0 + GW, GY0 + DY * 5.25, DY * 0.95, 2.5, 0.36, 0.12, 0.035)
# CH3 cyan/green logic traces at bottom
logic = []
for idx in range(5):
    ly = GY0 + DY * (6.35 + idx * 0.30)
    pts = []
    for x in range(int(GX0), int(GX0 + GW) + 1, 2):
        u = ((x - GX0) / (GW / 2.5)) % 1
        bit = int((u * 16 + idx * 3) // 1) % 2
        pts.append((P(x), P(ly - bit * 4.2)))
    logic.append(pts)
# CH4 purple sine wave (top of screen)
sine = [(P(x), P(GY0 + DY * 0.55 - math.sin((x - GX0) / GW * math.pi * 5) * DY * 0.30))
        for x in range(int(GX0), int(GX0 + GW) + 1, 2)]

wd.line(p1, fill=(255, 210, 0, 255), width=P(2.4), joint="curve")
wd.line(p2, fill=(242, 58, 168, 255), width=P(2.2), joint="curve")
wd.line(sine, fill=(150, 110, 255, 220), width=P(1.8), joint="curve")
for i, lp in enumerate(logic):
    wd.line(lp, fill=(0, 220, 210, 200) if i % 2 == 0 else (80, 235, 130, 190), width=P(1.3))

glow = wf.filter(ImageFilter.GaussianBlur(P(3.5)))
img = Image.alpha_composite(img.convert("RGBA"),
                            Image.new("RGBA", (W, H), (0, 0, 0, 0)))
img = Image.alpha_composite(img, glow)
img = Image.alpha_composite(img, wf).convert("RGB")
d = ImageDraw.Draw(img)

# trigger level marker & channel arrow markers
d.polygon(B((GX0 - 3, GY0 + DY * 2.35 - 7, GX0 + 12, GY0 + DY * 2.35,
             GX0 - 3, GY0 + DY * 2.35 + 7)), fill=COL["ch1"])
d.polygon(B((GX0 - 3, GY0 + DY * 5.25 - 7, GX0 + 12, GY0 + DY * 5.25,
             GX0 - 3, GY0 + DY * 5.25 + 7)), fill=(242, 58, 168))
d.line(B((GX0, GY0 + DY * 3.4, GX0 + GW, GY0 + DY * 3.4)), fill=(255, 205, 0, 90), width=P(1))
txt(GX0 + GW - 4, GY0 + DY * 3.4 - 14, "T  1.05 V", 10, (255, 215, 40), MONOB, "ra")
# trigger position triangle at top
tx = GX0 + GW * 0.5
d.polygon(B((tx - 7, GY0 - 2, tx + 7, GY0 - 2, tx, GY0 + 10)), fill=(255, 205, 0))

# --- Right on-screen Measure / FFT panel ---
MX0 = 1156
vgrad((MX0, SY0 + 42, SX1, SY1 - 52), (24, 29, 36), (16, 20, 26))
d.line(B((MX0, SY0 + 42, MX0, SY1 - 52)), fill=(72, 82, 94), width=P(1))
# FFT spectrum mini-window
d.rectangle(B((MX0 + 8, GY0, SX1 - 8, GY0 + 150)), fill=(14, 18, 24), outline=(70, 80, 92))
txt(MX0 + 16, GY0 + 8, "FFT  CH1", 10, (190, 152, 255), SEMI, "la")
for i in range(5):
    yy = GY0 + 32 + i * 28
    d.line(B((MX0 + 12, yy, SX1 - 12, yy)), fill=(42, 50, 60), width=P(0.7))
bars = [8, 14, 22, 40, 96, 62, 30, 18, 12, 9, 7, 14, 26, 54, 88, 48, 24, 16, 10, 7, 5]
for i, bh in enumerate(bars):
    bx = MX0 + 16 + i * 10.2
    d.line(B((bx, GY0 + 144, bx, GY0 + 144 - bh)), fill=(178, 132, 255), width=P(3.5))
# measurement table
MY0 = GY0 + 164
d.rectangle(B((MX0 + 8, MY0 - 24, SX1 - 8, MY0)), fill=(38, 45, 54))
txt(MX0 + 16, MY0 - 12, "Measure  (CH1)", 10.5, (225, 232, 240), SEMI, "lm")
rows = [("Frequency", "1.12885 MHz"), ("Period", "885.90 ns"),
        ("Vpp(1)", "2.52 V"), ("Vamp(1)", "1.26 V"),
        ("Rise Time", "4.28 ns"), ("Duty Cycle", "49.8 %")]
for i, (k, v) in enumerate(rows):
    ry = MY0 + i * 36
    if i % 2 == 0:
        d.rectangle(B((MX0 + 8, ry, SX1 - 8, ry + 36)), fill=(30, 36, 44))
    txt(MX0 + 16, ry + 18, k, 10.5, (172, 184, 198), REG, "lm")
    txt(SX1 - 16, ry + 18, v, 11, (255, 214, 40), MONOB, "rm")

# --- LCD bottom status bar ---
vgrad((SX0, SY1 - 52, SX1, SY1), (26, 31, 38), (18, 22, 28))
d.line(B((SX0, SY1 - 52, SX1, SY1 - 52)), fill=(70, 80, 92), width=P(1))
chips = [("1", "DC", "1.00 V/div", "BW 20M", COL["ch1"]),
         ("2", "DC", "500 mV/div", "BW 20M", COL["ch2"]),
         ("3", "DC", "200 mV/div", "BW Full", COL["ch3"]),
         ("4", "AC", "1.00 V/div", "BW Full", COL["ch4"])]
for i, (n, cp, sc, bw, c) in enumerate(chips):
    xx = SX0 + 12 + i * 195
    d.rounded_rectangle(B((xx, SY1 - 44, xx + 26, SY1 - 10)), radius=P(3), fill=c)
    txt(xx + 13, SY1 - 27, n, 11, (20, 24, 28), BOLD, "mm")
    txt(xx + 34, SY1 - 27, cp, 10, (220, 228, 236), SEMI, "lm")
    txt(xx + 62, SY1 - 27, sc, 10, c, MONOB, "lm")
    txt(xx + 140, SY1 - 27, bw, 9, (150, 162, 176), REG, "lm")
# screen glass sheen + vignette
sheen = Image.new("RGBA", (W, H), (0, 0, 0, 0))
sd = ImageDraw.Draw(sheen)
sd.polygon(B((SX0, SY0, SX0 + 520, SY0, SX0 + 180, SY1, SX0, SY1)),
           fill=(190, 215, 240, 9))
sd.polygon(B((SX0 + 620, SY0, SX0 + 760, SY0, SX0 + 420, SY1, SX0 + 280, SY1)),
           fill=(190, 215, 240, 6))
img = Image.alpha_composite(img.convert("RGBA"), sheen).convert("RGB")
d = ImageDraw.Draw(img)
d.rectangle(B((SX0, SY0, SX1, SY1)), outline=(8, 10, 13), width=P(2))

# --- Softkeys under screen ---
soft_labels = ["Coupling", "BW Limit", "Probe", "Invert", "Fine Scale", "More"]
for i, lab in enumerate(soft_labels):
    bx = SX0 + 8 + i * 220
    txt(bx + 100, 834, lab, 10.5, (215, 220, 226), REG, "mm")
    button(bx, 850, 200, 38, None, radius=4)
    # small LED dot on each softkey
    d.ellipse(B((bx + 188, 869, bx + 193, 874)), fill=(70, 190, 120))
# screen bezel bottom label
txt(60, 896, "8.5\" WVGA  Touch Display", 9, (140, 148, 156), REG, "lm")
txt(1390, 896, "MSO-X 4024T", 9, (140, 148, 156), SEMI, "rm")

# ============================================================================
# 4. RIGHT CONTROL PANEL
# ============================================================================
RX0, RX1 = 1442, 2012
vgrad((RX0, 90, RX1, 1050), (229, 232, 235), (213, 218, 223), radius=8,
      outline=(166, 172, 178))

# --- HORIZONTAL + RUN CONTROL ---
section_header(RX0 + 12, 100, RX1 - RX0 - 24, "HORIZONTAL", "RUN CONTROL / ACQUISITION")
SEC_VALUES = ["5n", "10n", "20n", "50n", "100n", "200n", "500n", "1u", "2u", "5u", "10u"]
V_DIV_VALUES = ["5m", "10m", "20m", "50m", "100m", "200m", "500m", "1", "2", "5", "10"]
knob(1492, 186, 32, angle=-84, label="SEC/DIV", sub="20.00 ns",
     scale=SEC_VALUES, scale_off=19, scale_size=6.8)
knob(1598, 186, 25, angle=-90, label="POSITION", sub="0.0 s",
     scale=["−", "0", "+"], scale_span=(-140, -40), scale_off=16,
     scale_size=9, scale_font=SEMI)
knob(1682, 186, 20, angle=-90, label="ZOOM", sub="",
     scale=["−", "1×", "+"], scale_span=(-140, -40), scale_off=16,
     scale_size=8, scale_font=SEMI)
button(1736, 144, 54, 32, "Mode", size=10)
button(1736, 184, 54, 32, "Navig", size=10)
# Run control group box
d.rounded_rectangle(B((1798, 132, 1998, 244)), radius=P(5),
                    outline=(154, 160, 167), width=P(1))
txt(1798, 122, "RUN CONTROL", 9.5, (98, 104, 111), SEMI, "la")
button(1804, 140, 92, 40, "Run / Stop", active=True, accent=(46, 188, 106), led=True)
button(1902, 140, 88, 40, "Single", led=True, accent=(246, 190, 32))
button(1804, 190, 92, 42, "Auto Scale", size=10)
button(1902, 190, 88, 42, "Default", size=10)
# horizontal pan nudge buttons
d.rounded_rectangle(B((1736, 226, 1790, 256)), radius=P(4),
                    fill=(222, 226, 230), outline=(150, 156, 162))
d.polygon(B((1750, 241, 1760, 235, 1760, 247)), fill=(70, 76, 83))
d.polygon(B((1776, 241, 1766, 235, 1766, 247)), fill=(70, 76, 83))

# --- TRIGGER ---
section_header(RX0 + 12, 270, RX1 - RX0 - 24, "TRIGGER", "EDGE / PULSE / SERIAL")
button(1462, 306, 84, 34, "Trigger", size=10.5)
button(1554, 306, 68, 34, "Mode", size=10)
button(1630, 306, 78, 34, "Edge", active=True, accent=(52, 140, 214), size=10)
button(1716, 306, 96, 34, "Pulse Width", size=9.5)
button(1820, 306, 72, 34, "Video", size=10)
button(1900, 306, 96, 34, "Serial Bus", size=10)
knob(1486, 396, 27, angle=-35, label="LEVEL",
     scale=["-2", "-1", "0", "+1", "+2"], scale_off=16, scale_size=6.8)
knob(1576, 396, 23, angle=35, label="HOLDOFF",
     scale=["0", "25", "50", "75", "100"], scale_off=16, scale_size=6.8)
# trigger slope & coupling icons
d.rounded_rectangle(B((1630, 366, 1720, 436)), radius=P(5),
                    fill=(222, 226, 230), outline=(154, 160, 167))
d.line(B((1644, 420, 1662, 420, 1662, 380, 1680, 380)), fill=(50, 56, 63), width=P(2))
d.polygon(B((1680, 380, 1674, 376, 1674, 384)), fill=(50, 56, 63))
txt(1700, 382, "SLOPE", 8.2, (92, 98, 105), SEMI, "mm")
txt(1700, 397, "RISE", 8.2, (92, 98, 105), SEMI, "mm")
button(1732, 366, 84, 34, "Coupling", size=9.5)
button(1824, 366, 76, 34, "50 Ω", size=9.5)
button(1908, 366, 88, 34, "Force Trig", size=9.5)
button(1630, 406, 84, 30, "Noise Reject", size=9)
button(1722, 406, 86, 30, "HF Reject", size=9)
button(1816, 406, 86, 30, "LF Reject", size=9)
button(1910, 406, 86, 30, "Trigger Out", size=9)
txt(1462, 462, "Source: CH1    Type: Edge    Slope: Rising    Level: 1.05 V    Mode: Normal",
    9.2, (104, 110, 117), REG, "la")

# --- ANALYZE / WAVEFORM ---
section_header(RX0 + 12, 476, RX1 - RX0 - 24, "ANALYZE & MEASURE", "WAVEFORM / MATH / SEARCH")
an_btns = [
    ("Waveform", "Clear"), ("Cursors", "Quick Meas"),
    ("Measure", "FFT"), ("Search", "Math"),
    ("Ref", "Matrix"), ("Bus", "Bit Delays"),
]
for row in range(3):
    for col in range(2):
        x = 1462 + col * 272
        y = 514 + row * 52
        lab = an_btns[row * 2 + col][0]
        lab2 = an_btns[row * 2 + col][1]
        act = (lab == "Measure")
        button(x, y, 124, 42, lab, active=act, accent=(240, 180, 40) if act else None,
               size=10, led=act)
        button(x + 132, y, 124, 42, lab2, size=10)

# --- VERTICAL ---
section_header(RX0 + 12, 686, RX1 - RX0 - 24, "VERTICAL", "CHANNEL 1 – 4")
ch_cols = [
    ("1", COL["ch1"], "1.00 V/div", 0, 56),
    ("2", COL["ch2"], "500 mV/div", 0, 28),
    ("3", COL["ch3"], "200 mV/div", 0, 0),
    ("4", COL["ch4"], "1.00 V/div", 0, 56),
]
for i, (num, c, scale, a_pos, a_scale) in enumerate(ch_cols):
    x = 1462 + i * 136
    # colored channel header button
    button(x, 724, 122, 40, num, active=True, accent=c, font=BOLD, size=17)
    txt(x + 84, 744, "CH " + num, 8.5, (255, 255, 255) if i >= 2 else (62, 68, 75), SEMI, "mm")
    # position knob
    knob(x + 61, 810, 25, accent=c, angle=-90, pointer=True,
         scale=["−", "0", "+"], scale_span=(-140, -40), scale_off=15,
         scale_size=9, scale_font=SEMI)
    txt(x + 61, 842, "POSITION", 8.5, (96, 102, 109), SEMI, "ma")
    # scale knob
    knob(x + 61, 904, 30, accent=c, angle=a_scale, pointer=True,
         scale=V_DIV_VALUES, scale_off=15, scale_size=6.6)
    txt(x + 61, 944, "SCALE  " + scale, 8.5, (78, 84, 91), SEMI, "ma")
    # small channel menu buttons
    button(x + 2, 962, 57, 28, "Couple", size=8.5, small=True)
    button(x + 63, 962, 57, 28, "BW", size=8.5, small=True)
    button(x + 2, 996, 57, 28, "Probe", size=8.5, small=True)
    button(x + 63, 996, 57, 28, "Invert", size=8.5, small=True)

# ============================================================================
# 5. BOTTOM CONNECTOR ROW
# ============================================================================
d.line(B((34, 1062, 2012, 1062)), fill=(160, 166, 172), width=P(1.5))
d.line(B((34, 1064, 2012, 1064)), fill=(252, 252, 253), width=P(1))
vgrad((34, 1066, 2012, 1248), (234, 236, 239), (216, 220, 224))

# Power switch
shadow_circle(76, 1156, 24, blur=3, offset=(1, 3), alpha=80)
radial_disc(76, 1156, 22, base=(228, 231, 234), hi=(252, 253, 254), lo=(140, 145, 151))
d.arc(B((66, 1146, 86, 1166)), start=210, end=330, fill=(70, 76, 83), width=P(2))
d.line(B((76, 1156, 76, 1143)), fill=(70, 76, 83), width=P(2))
d.ellipse(B((96, 1138, 104, 1146)), fill=(52, 205, 110))
txt(76, 1192, "POWER", 8.5, (96, 102, 109), SEMI, "ma")

# Probe Comp calibration output
d.rounded_rectangle(B((126, 1116, 202, 1192)), radius=P(6),
                    fill=(208, 212, 217), outline=(140, 146, 152))
d.ellipse(B((136, 1126, 192, 1182)), fill=(38, 42, 48), outline=(22, 25, 29), width=P(1.5))
d.ellipse(B((150, 1140, 178, 1168)), fill=(210, 174, 80), outline=(130, 100, 38), width=P(1))
d.ellipse(B((158, 1148, 170, 1160)), fill=(44, 38, 22))
txt(164, 1198, "PROBE COMP", 8.5, (88, 94, 101), SEMI, "ma")
txt(164, 1212, "1 kHz / 2 Vpp", 7.5, (122, 128, 135), REG, "ma")
# ground post
d.ellipse(B((214, 1140, 232, 1158)), fill=(180, 184, 189), outline=(100, 105, 112))
d.line(B((220, 1146, 226, 1152)), fill=(80, 85, 92), width=P(1.2))
txt(223, 1168, "GND", 7.5, (110, 116, 123), SEMI, "ma")

# EXT TRIGGER BNC
bnc(286, 1156, 29, (110, 116, 124), "EXT", "EXT TRIG  1 MΩ")

# Digital logic pod connector
d.rounded_rectangle(B((354, 1112, 616, 1202)), radius=P(5),
                    fill=(50, 54, 60), outline=(108, 114, 120), width=P(1.2))
for r in range(2):
    for c in range(20):
        px = 366 + c * 12
        py = 1130 + r * 22
        d.rectangle(B((px, py, px + 7, py + 12)), fill=(22, 25, 29), outline=(140, 145, 151))
txt(485, 1174, "DIGITAL  D0 – D15", 9.5, (205, 211, 218), SEMI, "mm")
txt(485, 1212, "16-CHANNEL LOGIC ANALYZER POD", 8, (110, 116, 123), REG, "ma")

# USB port
d.rounded_rectangle(B((650, 1126, 724, 1174)), radius=P(3),
                    fill=(40, 44, 50), outline=(120, 126, 132), width=P(1))
d.rectangle(B((656, 1134, 718, 1166)), fill=(24, 28, 33))
d.rectangle(B((658, 1140, 716, 1161)), fill=(16, 92, 158))
txt(687, 1190, "USB 2.0", 8.5, (96, 102, 109), SEMI, "ma")

# Warning / rating text
d.polygon(B((782, 1126, 800, 1158, 764, 1158)), fill=(255, 200, 20), outline=(90, 70, 10))
txt(782, 1146, "!", 14, (40, 34, 10), BOLD, "mm")
txt(810, 1126, "CAUTION", 10, (60, 66, 73), BOLD, "la")
txt(810, 1142, "Maximum input: 300 V CAT II, 10:1 probe", 8.5, (104, 110, 117), REG, "la")
txt(810, 1154, "50 Ω input: 5 Vrms max + 10 % overvoltage", 8.5, (104, 110, 117), REG, "la")
txt(810, 1166, "Refer servicing to qualified personnel", 8.5, (104, 110, 117), REG, "la")

# 4 BNC channel inputs
bnc_xs = [1200, 1390, 1580, 1770]
for i, (bx, (num, c, _, _, _)) in enumerate(zip(bnc_xs, ch_cols)):
    bnc(bx, 1150, 42, c, num, "1 MΩ / 50 Ω" if i < 2 else "1 MΩ  <15 pF")
txt(1485, 1238, "ANALOG INPUTS  CH1 – CH4     300 V CAT II     50 Ω 5 Vrms MAX",
    8, (110, 116, 123), SEMI, "ma")

# Calibration / serial tag right
d.rounded_rectangle(B((1890, 1112, 1998, 1196)), radius=P(4),
                    fill=(244, 245, 246), outline=(156, 162, 168))
txt(1944, 1126, "KEYVUE", 10, (44, 49, 56), SEMI, "ma")
txt(1944, 1142, "MSO-X 4024T", 9, (78, 84, 91), SEMI, "ma")
txt(1944, 1158, "SN: KV4024-01883", 7.5, (110, 116, 123), MONO, "ma")
txt(1944, 1172, "100–240 V~  50/60 Hz", 7.5, (110, 116, 123), REG, "ma")
txt(1944, 1184, "CE   FCC   RoHS", 8, (96, 102, 109), SEMI, "ma")

# corner fasteners
for sx, sy in [(22, 22), (2026, 22), (22, 1258), (2026, 1258)]:
    screw(sx, sy, 5)

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "oscilloscope_panel_4096x2560.png")
img.save(out, "PNG", optimize=True)
print("Saved:", out, img.size)

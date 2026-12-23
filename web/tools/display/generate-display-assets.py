#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Framework_1222 展示条目原创程序化资产生成器（仅开发工具，不进入运行时）。

题材：非电业务科普展「地质标本」两件原创晶簇标本：
  - glow-crystal（辉光晶簇）：青蓝晶簇 LumenCrystal + 含金玄武岩基座 AuricBasalt；
  - ember-bloom（余烬晶簇）：橙红晶簇 EmberCrystal + 白垩岩基座 ChalkBase。
所有几何体（GLB 2.0 二进制由本脚本自写）与贴图（PNG：BaseMap / MaskMap / NormalMap / EmissiveMap）
均由本脚本以确定性随机种子程序化生成，不读取、不复制任何参考项目或网络素材。
来源与许可：本项目原创程序化生成，许可随仓库（见根 LICENSE，MIT）。

用法（仓库根目录）：
  python web/tools/display/generate-display-assets.py
依赖：Python 3 + numpy + Pillow（Pillow 仅用于写 PNG；GLB 由标准库 struct/json 手写）。
产物：
  Assets/StreamingAssets/Display/models/glow-crystal.glb
  Assets/StreamingAssets/Display/models/ember-bloom.glb
  Assets/StreamingAssets/Display/textures/glow-crystal/*.png（8 张）
  Assets/StreamingAssets/Display/textures/ember-bloom/*.png（8 张）
  Assets/StreamingAssets/Data/display-items.json（展示条目数据，UTF-8 无 BOM、LF）
说明：
  - 贴图语义（HDRP 打包约定，阶段 8 定稿前的实现默认，唯一说明见 web/src/display/README.md）：
      BaseMap（sRGB RGBA）：RGB 基础色，A = BaseMap.a；
      MaskMap（linear RGBA）：R=金属度、G=AO、B=细节遮罩（不用）、A=光滑度；
      NormalMap（linear RGB）：切线空间法线（OpenGL/glTF 约定，+Y 向上）；
      EmissiveMap（sRGB RGB）：自发光贴图。
  - UV 约定遵循 glTF（图像左上为 (0,0)，v 向下）；运行时 DataTexture flipY=false，逐字节对应。
本文件含中文注释，保存为 UTF-8 无 BOM、LF。
"""

from __future__ import annotations

import json
import math
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
DISPLAY_ROOT = ROOT / "Assets" / "StreamingAssets" / "Display"
DATA_PATH = ROOT / "Assets" / "StreamingAssets" / "Data" / "display-items.json"
MODELS_DIR = DISPLAY_ROOT / "models"
TEXTURES_DIR = DISPLAY_ROOT / "textures"

TWO_PI = 2.0 * math.pi

# ---------------------------------------------------------------------------
# 数值与贴图写出工具
# ---------------------------------------------------------------------------


def smoothstep(edge0, edge1, x):
    """smoothstep 的数组版本；edge0==edge1 时避免除零。"""
    t = np.clip((x - edge0) / (edge1 - edge0 + 1e-12), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def mixc(c0, c1, t):
    """颜色（3 元组或 RGB 数组）按 t（标量或 (H,W)）混合，返回 (H,W,3) 或 (3,)。"""
    a = np.asarray(c0, dtype=np.float32)
    b = np.asarray(c1, dtype=np.float32)
    t = np.asarray(t, dtype=np.float32)
    if t.ndim == 0:
        return a * (1.0 - t) + b * t
    return a[None, None, :] * (1.0 - t[..., None]) + b[None, None, :] * t[..., None]


def mixc_arr(color_arr, color, t):
    """RGB 数组与纯色（3 元组）或同形 RGB 数组按 t（(H,W)）混合。"""
    c = np.asarray(color, dtype=np.float32)
    if c.ndim == 1:
        c = c[None, None, :]
    return color_arr * (1.0 - t[..., None]) + c * t[..., None]


def gradient(stops, v):
    """分段平滑渐变：stops=[(位置, (r,g,b)), ...]，v 为 (H,W)。返回 (H,W,3)。"""
    v = np.asarray(v, dtype=np.float32)
    out = np.zeros(v.shape + (3,), dtype=np.float32)
    cols = [np.asarray(color, dtype=np.float32) for _, color in stops]
    xs = [pos for pos, _ in stops]
    out[...] = cols[0]
    for i in range(len(stops) - 1):
        t = np.clip((v - xs[i]) / (xs[i + 1] - xs[i]), 0.0, 1.0)
        t = t * t * (3.0 - 2.0 * t)
        seg = cols[i][None, None, :] * (1.0 - t[..., None]) + cols[i + 1][None, None, :] * t[..., None]
        out = np.where((v >= xs[i])[..., None], seg, out)
    return out


def spectral(width, height, seed, beta=2.2, kmin=1.0, kmax=None, aniso=(1.0, 1.0)):
    """频域随机场：周期（可无缝平铺）、确定性、零外部依赖。返回 [0,1] 的 (height,width) 数组。
    aniso=(ax, ay)：ax 增大抑制横向（u）变化，ay 增大抑制纵向（v）变化。"""
    rng = np.random.default_rng(seed)
    noise = rng.normal(size=(height, width)) + 1j * rng.normal(size=(height, width))
    ky = np.fft.fftfreq(height)[:, None] * height
    kx = np.fft.fftfreq(width)[None, :] * width
    k = np.sqrt((kx * aniso[0]) ** 2 + (ky * aniso[1]) ** 2)
    k[0, 0] = 1.0
    filt = np.power(k, -beta)
    filt[k < kmin] = 0.0
    if kmax is not None:
        filt[k > kmax] = 0.0
    filt[0, 0] = 0.0
    field = np.fft.ifft2(noise * filt).real.astype(np.float32)
    field -= field.min()
    field /= field.max() + 1e-12
    return field


def uv_grid(size):
    """返回 (U, V)：U/V 为像素中心归一化坐标，行 0 对应 v=0（与 PNG 首行、glTF UV 约定一致）。"""
    axis = (np.arange(size, dtype=np.float32) + 0.5) / size
    return np.meshgrid(axis, axis)


def normal_from_height(height_map, strength=5.0, wrap_x=True, wrap_y=False):
    """由高度场生成切线空间法线贴图（OpenGL/glTF 约定：+X 向右，+Y 向上）。
    图像行向下为 +v：nx = -dh/du * s，ny = +dh/dv_down * s。返回 (H,W,3) 的 [0,1] 值。"""
    h = height_map.astype(np.float32)
    if wrap_x:
        dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5
    else:
        dx = np.gradient(h, axis=1)
    if wrap_y:
        dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5
    else:
        dy = np.gradient(h, axis=0)
    nx = -dx * strength
    ny = dy * strength
    nz = np.ones_like(h)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    out = np.stack([nx * inv, ny * inv, nz * inv], axis=-1)
    return out * 0.5 + 0.5


def save_rgb(path, rgb, quality_note=""):
    """把 [0,1] 的 (H,W,3) 浮点图写成 8-bit RGB PNG。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    u8 = np.clip(np.rint(rgb * 255.0), 0, 255).astype(np.uint8)
    Image.fromarray(u8).save(path, format="PNG", optimize=True, compress_level=9)


def save_rgba(path, rgb, alpha):
    """把 [0,1] 的 RGB 与 alpha 写成 8-bit RGBA PNG。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    a = np.asarray(alpha, dtype=np.float32)
    if a.ndim == 0:
        a = np.full(rgb.shape[:2], float(a), dtype=np.float32)
    rgba = np.concatenate([np.clip(rgb, 0.0, 1.0), np.clip(a, 0.0, 1.0)[..., None]], axis=-1)
    u8 = np.clip(np.rint(rgba * 255.0), 0, 255).astype(np.uint8)
    Image.fromarray(u8).save(path, format="PNG", optimize=True, compress_level=9)


def save_mask(path, metalness, ao, detail, smoothness):
    """MaskMap（HDRP 打包）：R=金属度、G=AO、B=细节遮罩、A=光滑度。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    arr = np.stack([metalness, ao, detail, smoothness], axis=-1)
    u8 = np.clip(np.rint(np.clip(arr, 0.0, 1.0) * 255.0), 0, 255).astype(np.uint8)
    Image.fromarray(u8).save(path, format="PNG", optimize=True, compress_level=9)


# ---------------------------------------------------------------------------
# 几何体构建：平面着色（逐面顶点，硬朗晶面），POSITION / NORMAL / TEXCOORD_0 + indices
# ---------------------------------------------------------------------------


class MeshBuilder:
    """把三角形/四边形累积为一个索引网格；每个面使用独立顶点以获得硬边/平面着色。"""

    def __init__(self, name):
        self.name = name
        self.positions = []
        self.normals = []
        self.uvs = []
        self.indices = []

    def _append_face_vertices(self, points, uvs, normal):
        base = len(self.positions)
        for p, uv in zip(points, uvs):
            self.positions.append((float(p[0]), float(p[1]), float(p[2])))
            self.normals.append((float(normal[0]), float(normal[1]), float(normal[2])))
            self.uvs.append((float(uv[0]), float(uv[1])))
        return base

    def add_tri(self, p0, p1, p2, uv0, uv1, uv2):
        a = np.asarray(p0, dtype=np.float64)
        b = np.asarray(p1, dtype=np.float64)
        c = np.asarray(p2, dtype=np.float64)
        n = np.cross(b - a, c - a)
        length = np.linalg.norm(n)
        if length < 1e-12:
            return
        n /= length
        base = self._append_face_vertices((a, b, c), (uv0, uv1, uv2), n)
        self.indices.extend((base, base + 1, base + 2))

    def add_quad(self, p0, p1, p2, p3, uv0, uv1, uv2, uv3):
        a = np.asarray(p0, dtype=np.float64)
        b = np.asarray(p1, dtype=np.float64)
        c = np.asarray(p2, dtype=np.float64)
        d = np.asarray(p3, dtype=np.float64)
        n = np.cross(b - a, d - a)
        length = np.linalg.norm(n)
        if length < 1e-12:
            n = np.cross(c - a, d - b)
            length = np.linalg.norm(n)
            if length < 1e-12:
                return
        n /= length
        base = self._append_face_vertices((a, b, c, d), (uv0, uv1, uv2, uv3), n)
        self.indices.extend((base, base + 1, base + 2, base, base + 2, base + 3))

    def vertex_count(self):
        return len(self.positions)

    def triangle_count(self):
        return len(self.indices) // 3

    def bounds(self):
        arr = np.asarray(self.positions, dtype=np.float64)
        return arr.min(axis=0), arr.max(axis=0)


# ---- 晶柱：六方/多边形柱 + 锥形晶尖（世界坐标基 e1,e2,d 右手系，CCW 为外向） ----


def add_crystal(
    builder,
    origin,
    direction,
    height,
    radius,
    sides=6,
    tip_ratio=0.24,
    taper=0.9,
    seed=0,
    u_shift=0.0,
    twist=0.0,
    irregular=0.055,
    ring_twist=0.0,
):
    """在 builder 中添加一根晶柱。origin 为柱根中心，direction 为生长方向，height/radius 为世界单位。"""
    rng = np.random.default_rng(seed)
    d = np.asarray(direction, dtype=np.float64)
    d = d / np.linalg.norm(d)
    helper = np.array([0.0, 1.0, 0.0]) if abs(d[1]) < 0.92 else np.array([1.0, 0.0, 0.0])
    e1 = np.cross(helper, d)
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(d, e1)
    origin = np.asarray(origin, dtype=np.float64)
    shoulder_h = height * (1.0 - tip_ratio)

    def make_ring(h, r_base, angle_offset):
        pts = []
        for i in range(sides):
            theta = TWO_PI * i / sides + angle_offset
            rr = r_base * (1.0 + irregular * (rng.random() * 2.0 - 1.0))
            pts.append(origin + d * h + rr * (math.cos(theta) * e1 + math.sin(theta) * e2))
        return pts

    bottom = make_ring(0.0, radius, 0.0)
    top = make_ring(shoulder_h, radius * taper, twist)
    tip = origin + d * height
    v_shoulder = 1.0 - tip_ratio
    for i in range(sides):
        j = (i + 1) % sides
        u0 = u_shift + i / sides
        u1 = u_shift + (i + 1) / sides
        # 侧面：bottom_i → bottom_j → top_j → top_i（在 (e1,e2,d) 右手系中法线朝外）
        builder.add_quad(
            bottom[i], bottom[j], top[j], top[i],
            (u0, 0.0), (u1, 0.0), (u1, v_shoulder), (u0, v_shoulder),
        )
        # 晶尖锥面：top_i → top_j → tip
        builder.add_tri(
            top[i], top[j], tip,
            (u0, v_shoulder), (u1, v_shoulder), ((u0 + u1) * 0.5, 1.0),
        )
        # 底面封盖（通常埋在基座中；保证网格封闭）
        builder.add_tri(
            origin, bottom[j], bottom[i],
            ((u0 + u1) * 0.5, 0.015), (u1, 0.015), (u0, 0.015),
        )


# ---- 岩丘：不规则穹顶，底缘落在 y=0，顶端在 y=height（世界坐标 (cosθ,sinθ) 绕 +y 为顺时针视角） ----


def _organic(theta, s, seed):
    rng = np.random.default_rng(seed)
    total = 0.0
    for _ in range(5):
        m = int(rng.integers(2, 6))
        n = float(rng.uniform(0.6, 2.9))
        phase = float(rng.uniform(0.0, TWO_PI))
        amp = float(rng.uniform(0.35, 1.0))
        total += amp * math.sin(m * theta + phase) * math.cos(n * s + phase * 0.45)
    return total / 2.4


def add_dome(builder, center, radius_xz, height, seed=0, segs=18, rings=6, irregularity=0.16, z_scale=0.9, u_repeat=1.0, v_offset=0.0, v_scale=1.0):
    """在 builder 中添加不规则岩丘（底缘 y=center.y，顶端 y=center.y+height）。"""
    cx, cy, cz = center
    lat = [0.20 + (1.0 - 0.20) * (r / rings) for r in range(rings + 1)]  # 0.2..1，s=1 为底缘
    ring_points = []
    for s in lat:
        radial_profile = math.sin(s * math.pi * 0.5)
        y = height * math.cos(s * math.pi * 0.5)
        ring = []
        for i in range(segs):
            theta = TWO_PI * i / segs
            wobble = 1.0 + irregularity * _organic(theta, s * 1.7, seed)
            r = radius_xz * radial_profile * wobble
            ring.append(np.array([cx + r * math.cos(theta), cy + y, cz + r * math.sin(theta) * z_scale]))
        ring_points.append(ring)

    def uv_for(i, ring_index):
        s = lat[ring_index]
        return (u_repeat * i / segs, v_offset + v_scale * (1.0 - s))

    apex = np.array([cx, cy + height, cz])
    top_ring = ring_points[0]
    # 顶端扇面：右手系 (x→z 为负向)；使用 (ring_j, ring_i, apex) 保证外法线朝外上
    for i in range(segs):
        j = (i + 1) % segs
        builder.add_tri(
            top_ring[j], top_ring[i], apex,
            uv_for(j, 0), uv_for(i, 0), (u_repeat * 0.5, v_offset + v_scale),
        )
    # 侧带：上环 ring r、下环 ring r+1；四边形 (lower_j, lower_i, upper_i, upper_j) 朝外
    for r in range(rings):
        upper = ring_points[r]
        lower = ring_points[r + 1]
        for i in range(segs):
            j = (i + 1) % segs
            builder.add_quad(
                lower[j], lower[i], upper[i], upper[j],
                uv_for(j, r + 1), uv_for(i, r + 1), uv_for(i, r), uv_for(j, r),
            )


# ---- 基座平板：规则/微扰多边形柱（带顶面扇面），底 y_bottom、顶 y_bottom+height ----


def add_slab(builder, center_xz, y_bottom, height, radius, sides=8, top_scale=0.94, angle_offset=0.0, seed=0, jitter=0.025, u_repeat=1.0, v_offset=0.0, v_scale=0.55):
    rng = np.random.default_rng(seed)
    cx, cz = center_xz
    radii = [radius * (1.0 + jitter * (rng.random() * 2.0 - 1.0)) for _ in range(sides)]
    bottom = []
    top = []
    for i in range(sides):
        a = angle_offset + TWO_PI * i / sides
        r = radii[i]
        bottom.append(np.array([cx + r * math.cos(a), y_bottom, cz + r * math.sin(a)]))
        top.append(np.array([cx + r * top_scale * math.cos(a), y_bottom + height, cz + r * top_scale * math.sin(a)]))
    for i in range(sides):
        j = (i + 1) % sides
        u0 = u_repeat * i / sides
        u1 = u_repeat * (i + 1) / sides
        # 侧壁：(bottom_j, bottom_i, top_i, top_j) 朝外（x→z 为顺时针视角）
        builder.add_quad(
            bottom[j], bottom[i], top[i], top[j],
            (u1, v_offset), (u0, v_offset), (u0, v_offset + v_scale), (u1, v_offset + v_scale),
        )
    center_top = np.array([cx, y_bottom + height, cz])
    center_bottom = np.array([cx, y_bottom, cz])
    for i in range(sides):
        j = (i + 1) % sides
        u0 = u_repeat * i / sides
        u1 = u_repeat * (i + 1) / sides
        # 顶面扇面朝上
        builder.add_tri(
            center_top, top[j], top[i],
            (u_repeat * 0.5, v_offset + v_scale), (u1, v_offset + v_scale), (u0, v_offset + v_scale),
        )
        # 底面扇面朝下（落地不可见；保证封闭）
        builder.add_tri(
            center_bottom, bottom[i], bottom[j],
            (u_repeat * 0.5, v_offset), (u0, v_offset), (u1, v_offset),
        )


def _normalize(x, y, z):
    length = math.sqrt(x * x + y * y + z * z)
    return (x / length, y / length, z / length)


def _cluster(mesh, specs, origin_y):
    """specs: [(x, z, azimuth_deg, tilt_deg, height, radius, tip_ratio, taper, twist, u_shift, sides)]"""
    for idx, spec in enumerate(specs):
        x, z, az_deg, tilt_deg, height, radius, tip_ratio, taper, twist, u_shift, sides = spec
        az = math.radians(az_deg)
        tilt = math.radians(tilt_deg)
        dx = math.cos(az) * math.sin(tilt)
        dz = math.sin(az) * math.sin(tilt)
        dy = math.cos(tilt)
        add_crystal(
            mesh,
            origin=(x, origin_y, z),
            direction=(dx, dy, dz),
            height=height,
            radius=radius,
            sides=sides,
            tip_ratio=tip_ratio,
            taper=taper,
            seed=1000 + idx * 37,
            u_shift=u_shift,
            twist=twist,
            irregular=0.055,
        )


def build_glow_crystal_model():
    """辉光晶簇：六方柱青蓝晶簇 + 含金玄武岩基座（八边形倒角底座与不规则岩丘）。"""
    crystals = MeshBuilder("LumenCrystal_Cluster")
    base = MeshBuilder("AuricBasalt_Pedestal")
    slab_top = 0.16
    # 基座：八边形板 + 岩丘
    add_slab(base, (0.0, 0.0), 0.0, slab_top, 1.02, sides=8, top_scale=0.95, angle_offset=math.radians(22.5), seed=11, jitter=0.025, u_repeat=2.0, v_scale=0.35)
    add_dome(base, (0.0, slab_top, 0.0), 0.86, 0.60, seed=21, segs=18, rings=6, irregularity=0.17, z_scale=0.92, u_repeat=1.0, v_offset=0.15, v_scale=0.85)
    root_y = slab_top + 0.13
    # 中央主晶（最高） + 7 根外倾主晶 + 6 根小晶
    specs = [
        (0.02, -0.04, 150.0, 7.0, 1.66, 0.30, 0.23, 0.90, 0.20, 0.00, 6),
        (0.26, 0.02, 8.0, 17.0, 1.10, 0.215, 0.24, 0.88, -0.16, 0.21, 6),
        (0.05, 0.30, 78.0, 28.0, 0.88, 0.19, 0.23, 0.86, 0.12, 0.43, 6),
        (-0.22, 0.22, 132.0, 23.0, 1.02, 0.22, 0.25, 0.89, -0.10, 0.66, 6),
        (-0.34, -0.04, 176.0, 33.0, 0.80, 0.185, 0.24, 0.85, 0.18, 0.84, 6),
        (-0.21, -0.28, 228.0, 25.0, 0.94, 0.20, 0.23, 0.88, -0.14, 0.36, 6),
        (0.10, -0.32, 282.0, 29.0, 0.86, 0.18, 0.25, 0.87, 0.10, 0.58, 6),
        (0.32, -0.16, 330.0, 20.0, 1.00, 0.195, 0.23, 0.88, -0.18, 0.73, 6),
        # 小晶围绕岩丘下部斜坡
        (0.52, 0.22, 24.0, 52.0, 0.40, 0.085, 0.30, 0.8, 0.2, 0.05, 5),
        (-0.48, 0.30, 118.0, 56.0, 0.34, 0.078, 0.30, 0.8, -0.15, 0.27, 5),
        (-0.56, -0.12, 188.0, 50.0, 0.46, 0.09, 0.30, 0.82, 0.12, 0.49, 5),
        (-0.14, -0.54, 268.0, 54.0, 0.36, 0.08, 0.30, 0.8, -0.18, 0.71, 5),
        (0.40, -0.42, 316.0, 50.0, 0.44, 0.088, 0.30, 0.82, 0.16, 0.91, 5),
        (0.60, -0.08, 352.0, 58.0, 0.30, 0.07, 0.30, 0.8, -0.1, 0.14, 5),
    ]
    _cluster(crystals, specs, root_y)
    return crystals, base


def build_ember_crystal_model():
    """余烬晶簇：更外倾的橙红晶簇（扇形展开、顶端透明度渐变） + 阶梯六边形白垩岩基座。"""
    crystals = MeshBuilder("EmberCrystal_Cluster")
    base = MeshBuilder("ChalkBase_Pedestal")
    # 基座：两级六边形台阶 + 白垩岩丘
    add_slab(base, (0.0, 0.0), 0.0, 0.13, 0.98, sides=6, top_scale=0.96, angle_offset=math.radians(30.0), seed=31, jitter=0.018, u_repeat=2.0, v_scale=0.32)
    add_slab(base, (0.0, 0.0), 0.13, 0.11, 0.74, sides=6, top_scale=0.95, angle_offset=math.radians(30.0), seed=32, jitter=0.02, u_repeat=2.0, v_scale=0.32)
    add_dome(base, (0.0, 0.24, 0.0), 0.70, 0.42, seed=41, segs=16, rings=5, irregularity=0.20, z_scale=0.88, u_repeat=1.0, v_offset=0.1, v_scale=0.9)
    root_y = 0.24 + 0.11
    specs = [
        # 中央细长主晶（略前倾）
        (0.00, 0.02, 95.0, 10.0, 1.58, 0.255, 0.26, 0.84, 0.22, 0.00, 6),
        # 扇形外倾的板状大晶：主要朝 +x/+z 一侧展开
        (0.25, 0.10, 34.0, 38.0, 1.16, 0.255, 0.27, 0.80, -0.20, 0.17, 5),
        (0.36, -0.08, 352.0, 44.0, 0.98, 0.215, 0.25, 0.82, 0.15, 0.34, 5),
        (0.16, 0.30, 62.0, 42.0, 1.10, 0.245, 0.28, 0.79, -0.14, 0.52, 5),
        (0.05, -0.30, 284.0, 40.0, 0.92, 0.20, 0.25, 0.83, 0.18, 0.69, 6),
        (-0.28, 0.14, 126.0, 34.0, 1.06, 0.22, 0.26, 0.82, -0.12, 0.86, 6),
        (-0.30, -0.20, 208.0, 36.0, 0.94, 0.205, 0.25, 0.82, 0.14, 0.28, 6),
        (-0.10, -0.26, 250.0, 30.0, 1.02, 0.19, 0.24, 0.84, -0.16, 0.61, 6),
        (-0.22, 0.30, 138.0, 44.0, 0.72, 0.17, 0.27, 0.8, 0.12, 0.42, 5),
        # 基座边缘的小晶
        (0.58, 0.16, 18.0, 56.0, 0.42, 0.085, 0.32, 0.8, 0.15, 0.09, 5),
        (-0.44, 0.42, 118.0, 58.0, 0.34, 0.075, 0.32, 0.8, -0.12, 0.23, 5),
        (-0.56, -0.12, 198.0, 54.0, 0.42, 0.085, 0.32, 0.8, 0.14, 0.39, 5),
        (-0.12, -0.56, 262.0, 56.0, 0.36, 0.08, 0.32, 0.8, -0.14, 0.55, 5),
        (0.42, -0.44, 314.0, 52.0, 0.40, 0.082, 0.32, 0.8, 0.12, 0.71, 5),
        (0.64, -0.04, 358.0, 60.0, 0.30, 0.07, 0.32, 0.8, -0.1, 0.87, 5),
    ]
    _cluster(crystals, specs, root_y)
    return crystals, base


# ---------------------------------------------------------------------------
# GLB 2.0 二进制手写
# ---------------------------------------------------------------------------


def write_glb(path, meshes, material_names):
    """meshes: [(MeshBuilder, material_index)]；生成含 POSITION/NORMAL/TEXCOORD_0 + indices 的 GLB。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    chunks = bytearray()
    buffer_views = []
    accessors = []
    gltf_meshes = []
    nodes = []
    gltf_materials = []

    def add_view(data, target):
        nonlocal chunks
        pad = (-len(chunks)) % 4
        if pad:
            chunks.extend(b"\x00" * pad)
        offset = len(chunks)
        chunks.extend(data)
        idx = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(data), "target": target})
        return idx

    for mesh_builder, material_index in meshes:
        positions = np.asarray(mesh_builder.positions, dtype="<f4")
        normals = np.asarray(mesh_builder.normals, dtype="<f4")
        uvs = np.asarray(mesh_builder.uvs, dtype="<f4")
        indices32 = np.asarray(mesh_builder.indices, dtype=np.uint32)
        vertex_count = len(positions)
        if vertex_count == 0 or len(indices32) == 0:
            raise RuntimeError(f"网格 {mesh_builder.name} 为空")
        if vertex_count < 65536:
            index_data = indices32.astype("<u2").tobytes()
            index_component = 5123
        else:
            index_data = indices32.tobytes()
            index_component = 5125
        index_view = add_view(index_data, 34963)
        pos_view = add_view(positions.tobytes(), 34962)
        normal_view = add_view(normals.tobytes(), 34962)
        uv_view = add_view(uvs.tobytes(), 34962)

        index_accessor = len(accessors)
        accessors.append({
            "bufferView": index_view, "componentType": index_component,
            "count": int(len(indices32)), "type": "SCALAR",
        })
        pos_accessor = len(accessors)
        accessors.append({
            "bufferView": pos_view, "componentType": 5126, "count": int(vertex_count), "type": "VEC3",
            "min": [float(v) for v in positions.min(axis=0)],
            "max": [float(v) for v in positions.max(axis=0)],
        })
        normal_accessor = len(accessors)
        accessors.append({
            "bufferView": normal_view, "componentType": 5126, "count": int(vertex_count), "type": "VEC3",
        })
        uv_accessor = len(accessors)
        accessors.append({
            "bufferView": uv_view, "componentType": 5126, "count": int(vertex_count), "type": "VEC2",
        })

        gltf_meshes.append({
            "name": mesh_builder.name,
            "primitives": [{
                "attributes": {
                    "POSITION": pos_accessor,
                    "NORMAL": normal_accessor,
                    "TEXCOORD_0": uv_accessor,
                },
                "indices": index_accessor,
                "material": int(material_index),
                "mode": 4,
            }],
        })
        nodes.append({"name": mesh_builder.name, "mesh": len(gltf_meshes) - 1})

    for name in material_names:
        # 占位 PBR 系数：运行时展示模块会按 sidecar 数据重新构建材质并替换；贴图不写入 GLB。
        gltf_materials.append({
            "name": name,
            "pbrMetallicRoughness": {
                "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                "metallicFactor": 1.0,
                "roughnessFactor": 1.0,
            },
        })

    padding = (-len(chunks)) % 4
    if padding:
        chunks.extend(b"\x00" * padding)

    gltf = {
        "asset": {
            "version": "2.0",
            "generator": "Framework_1222 original procedural display asset generator",
            "copyright": "Framework_1222 contributors, MIT (see repository LICENSE)",
        },
        "scene": 0,
        "scenes": [{"name": "Specimen", "nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": gltf_meshes,
        "materials": gltf_materials,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(chunks)}],
    }
    json_bytes = json.dumps(gltf, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    json_bytes += b" " * ((-len(json_bytes)) % 4)
    bin_bytes = bytes(chunks)
    total = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
    with open(path, "wb") as handle:
        handle.write(struct.pack("<III", 0x46546C67, 2, total))
        handle.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        handle.write(json_bytes)
        handle.write(struct.pack("<II", len(bin_bytes), 0x004E4942))
        handle.write(bin_bytes)
    return total


# ---------------------------------------------------------------------------
# 贴图生成：每类贴图一个函数，返回/写出 [0,1] 浮点数据
# ---------------------------------------------------------------------------


def _glow_fields(size, seed):
    U, V = uv_grid(size)
    flow = spectral(size, size, seed + 1, beta=2.6, aniso=(1.0, 4.5))
    grain = spectral(size, size, seed + 2, beta=1.5, aniso=(0.8, 2.2), kmin=2.0)
    bands = spectral(size, size, seed + 3, beta=2.8, aniso=(1.0, 6.0), kmin=1.0)
    return U, V, flow, grain, bands


def make_lumen_crystal_textures(out_dir):
    """青蓝发光晶簇：深青→冰蓝渐变、生长纹层、细竖纹、晶尖自发光；BaseMap 全不透明（alpha=1）。"""
    seed = 100
    # ---- BaseMap（512, sRGB RGBA）----
    size = 512
    U, V, flow, grain, bn = _glow_fields(size, seed)
    stops = [
        (0.0, (0.012, 0.10, 0.17)), (0.18, (0.02, 0.32, 0.45)), (0.45, (0.03, 0.55, 0.64)),
        (0.72, (0.18, 0.84, 0.88)), (0.90, (0.58, 0.98, 0.96)), (1.0, (0.90, 1.0, 0.985)),
    ]
    col = gradient(stops, V)
    phase = V * 9.0 + 0.55 * (bn - 0.5) + 0.18 * np.sin(TWO_PI * U * 2.0 + 1.3)
    band_wave = 0.5 + 0.5 * np.sin(TWO_PI * phase)
    layers = smoothstep(0.72, 0.98, band_wave) - 0.35 * smoothstep(0.22, 0.0, band_wave)
    bright = 1.0 + 0.11 * layers + 0.16 * (flow - 0.5) + 0.07 * (grain - 0.5)
    striation = 0.5 + 0.5 * np.sin(TWO_PI * (U * 18.0 + 0.9 * flow + 0.35 * np.sin(V * 7.0)))
    col = col * (bright + 0.04 * (striation - 0.5))[..., None]
    fissure_field = spectral(size, size, seed + 7, beta=2.0, aniso=(1.0, 3.0))
    fissure = 1.0 - smoothstep(0.0, 0.018, np.abs(fissure_field - 0.5))
    col = mixc_arr(col, (0.015, 0.08, 0.13), 0.35 * fissure * smoothstep(0.1, 0.5, V))
    col = mixc_arr(col, (0.92, 1.0, 0.985), 0.35 * smoothstep(0.78, 1.0, V))
    save_rgba(out_dir / "crystal-base.png", np.clip(col, 0.0, 1.0), 1.0)

    # ---- EmissiveMap（256, sRGB RGB）----
    size = 256
    U, V, flow, grain, bn = _glow_fields(size, seed)
    e_stops = [
        (0.10, (0.0, 0.0, 0.0)), (0.34, (0.01, 0.10, 0.17)), (0.56, (0.04, 0.34, 0.48)),
        (0.78, (0.22, 0.78, 0.90)), (1.0, (0.80, 1.0, 1.0)),
    ]
    glow = gradient(e_stops, V)
    phase = V * 9.0 + 0.55 * (bn - 0.5) + 0.18 * np.sin(TWO_PI * U * 2.0 + 1.3)
    band_wave = 0.5 + 0.5 * np.sin(TWO_PI * phase)
    layers = smoothstep(0.55, 0.95, band_wave)
    glow = glow * ((0.38 + 0.85 * layers) * smoothstep(0.10, 0.55, V) + 0.15 * flow)[..., None]
    glow = glow + np.array([0.18, 0.5, 0.58], dtype=np.float32)[None, None, :] * (layers * 0.22 * smoothstep(0.28, 0.9, V))[..., None]
    save_rgb(out_dir / "crystal-emissive.png", np.clip(glow, 0.0, 1.0))

    # ---- MaskMap（256, RGBA）：R=金属度 G=AO B=细节 A=光滑度 ----
    fissure = 1.0 - smoothstep(0.0, 0.05, np.abs(spectral(size, size, seed + 9, beta=2.0, aniso=(1.0, 3.5)) - 0.5))
    metal = 0.02 + 0.10 * flow + 0.02 * grain
    ao = 0.93 - 0.28 * fissure - 0.10 * (1.0 - grain) - 0.08 * (1.0 - flow)
    smooth = 0.84 + 0.10 * (flow - 0.5) + 0.06 * (grain - 0.5) - 0.22 * fissure - 0.06 * smoothstep(0.75, 1.0, V)
    detail = 0.5 + (grain - 0.5) * 0.8
    save_mask(out_dir / "crystal-mask.png", metal, ao, detail, smooth)

    # ---- NormalMap（256, linear RGB）：生长环纹 + 细颗粒 ----
    phase = V * 9.0 + 0.55 * (bn - 0.5)
    height = 0.55 * flow + 0.28 * (0.5 + 0.5 * np.sin(TWO_PI * phase)) + 0.22 * grain
    normal = normal_from_height(height, strength=5.5, wrap_x=True, wrap_y=False)
    save_rgb(out_dir / "crystal-normal.png", normal)


def make_auric_basalt_textures(out_dir):
    """含金玄武岩：暗色多孔岩体 + 金色矿脉；MaskMap 让金属度/光滑度随矿脉显著变化。"""
    seed = 200

    def fields(size):
        U, V = uv_grid(size)
        low = spectral(size, size, seed + 1, beta=2.3)
        mid = spectral(size, size, seed + 2, beta=1.9, kmin=2.0)
        fine = spectral(size, size, seed + 3, beta=1.2, kmin=4.0)
        grain = spectral(size, size, seed + 4, beta=1.35, kmin=3.0)
        # 矿脉：低频随机场的等值线（细线）+ 第二条脉 + 零散金粒
        n_vein_a = spectral(size, size, seed + 5, beta=2.5, aniso=(1.0, 1.5))
        n_vein_b = spectral(size, size, seed + 6, beta=2.3, aniso=(1.0, 1.9), kmin=1.5)
        dist_a = np.abs(n_vein_a - 0.5)
        dist_b = np.abs(n_vein_b - 0.5)
        vein_a = 1.0 - smoothstep(0.0, 0.050, dist_a)
        vein_b = (1.0 - smoothstep(0.0, 0.032, dist_b)) * smoothstep(0.38, 0.62, low)
        vein = np.clip(np.maximum(vein_a, 0.78 * vein_b), 0.0, 1.0)
        halo = np.clip((1.0 - smoothstep(0.0, 0.12, dist_a)) - vein_a, 0.0, 1.0)
        flecks = smoothstep(0.68, 0.84, spectral(size, size, seed + 7, beta=1.4, kmin=3.0)) * (1.0 - vein)
        cavity = spectral(size, size, seed + 8, beta=2.1, kmin=1.5)
        return U, V, low, mid, fine, grain, vein, vein_b, halo, flecks, cavity

    # ---- BaseMap（512, sRGB RGBA）----
    size = 512
    U, V, low, mid, fine, grain, vein, vein_b, halo, flecks, cavity = fields(size)
    rock_mix = np.clip(0.12 + 0.72 * low + 0.32 * (mid - 0.5), 0.0, 1.0)
    rock = mixc((0.030, 0.032, 0.042), (0.205, 0.175, 0.150), rock_mix)
    rock = rock * (0.86 + 0.30 * fine)[..., None]
    # 轻微蓝灰与暖褐斑驳
    rock = rock + (grain - 0.5)[..., None] * np.array([0.02, 0.018, 0.016], dtype=np.float32)[None, None, :]
    gold = mixc((0.55, 0.27, 0.06), (1.0, 0.84, 0.40), np.clip(0.20 + 0.70 * mid + 0.40 * fine, 0.0, 1.0))
    col = mixc_arr(rock, gold, np.clip(vein * 0.97 + flecks * 0.34, 0.0, 1.0))
    col = col * (1.0 - 0.38 * halo)[..., None]
    col = col + np.array([0.25, 0.17, 0.07], dtype=np.float32)[None, None, :] * (0.22 * vein_b * (1.0 - vein))[..., None]
    save_rgba(out_dir / "basalt-base.png", np.clip(col, 0.0, 1.0), 1.0)

    # ---- EmissiveMap（256, sRGB RGB）：矿脉缝隙的微弱暖光 ----
    size = 256
    U, V, low, mid, fine, grain, vein, vein_b, halo, flecks, cavity = fields(size)
    em = (vein * (0.35 + 0.45 * mid) + flecks * 0.45)[..., None] * np.array([1.0, 0.42, 0.12], dtype=np.float32)[None, None, :]
    em = em + (vein * vein)[..., None] * np.array([0.20, 0.15, 0.06], dtype=np.float32)[None, None, :]
    save_rgb(out_dir / "basalt-emissive.png", np.clip(em, 0.0, 1.0))

    # ---- MaskMap（256, RGBA）----
    metal = np.clip(0.035 + 0.025 * mid + (0.93 - 0.035) * np.clip(vein + 0.8 * flecks, 0.0, 1.0), 0.0, 1.0)
    ao = np.clip(0.94 - 0.34 * smoothstep(0.55, 0.9, cavity) - 0.22 * halo - 0.06 * (1.0 - mid), 0.0, 1.0)
    smooth = np.clip(0.17 + 0.09 * mid + 0.05 * fine - 0.06 * smoothstep(0.6, 0.9, cavity) + (0.70 - 0.17) * np.clip(vein + flecks, 0.0, 1.0), 0.0, 1.0)
    detail = np.clip(0.5 + (fine - 0.5) * 0.9, 0.0, 1.0)
    save_mask(out_dir / "basalt-mask.png", metal, ao, detail, smooth)

    # ---- NormalMap（256, linear RGB）----
    height = 0.50 * mid + 0.32 * fine + 0.20 * grain + 0.55 * vein - 0.20 * smoothstep(0.55, 0.9, cavity)
    normal = normal_from_height(height, strength=6.0, wrap_x=True, wrap_y=False)
    save_rgb(out_dir / "basalt-normal.png", normal)


def make_ember_crystal_textures(out_dir):
    """橙红余烬晶簇：酒红→橙黄渐变、顶端半透明（BaseMap.a 渐降）、生长纹与炽热晶尖自发光。"""
    seed = 300
    # ---- BaseMap（512, sRGB RGBA）----
    size = 512
    U, V, flow, grain, bn = _glow_fields(size, seed)
    stops = [
        (0.0, (0.12, 0.012, 0.020)), (0.20, (0.38, 0.035, 0.030)), (0.45, (0.78, 0.14, 0.035)),
        (0.70, (0.98, 0.38, 0.06)), (0.88, (1.0, 0.66, 0.22)), (1.0, (1.0, 0.90, 0.58)),
    ]
    col = gradient(stops, V)
    phase = V * 8.0 + 0.6 * (bn - 0.5) + 0.2 * np.sin(TWO_PI * U * 2.0 + 0.4)
    band_wave = 0.5 + 0.5 * np.sin(TWO_PI * phase)
    layers = smoothstep(0.72, 0.98, band_wave) - 0.35 * smoothstep(0.22, 0.0, band_wave)
    bright = 1.0 + 0.12 * layers + 0.16 * (flow - 0.5) + 0.08 * (grain - 0.5)
    striation = 0.5 + 0.5 * np.sin(TWO_PI * (U * 16.0 + 1.0 * flow + 0.4 * np.sin(V * 6.5 + 0.7)))
    col = col * (bright + 0.05 * (striation - 0.5))[..., None]
    fissure_field = spectral(size, size, seed + 7, beta=2.0, aniso=(1.0, 3.0))
    fissure = 1.0 - smoothstep(0.0, 0.02, np.abs(fissure_field - 0.5))
    col = mixc_arr(col, (0.20, 0.015, 0.01), 0.40 * fissure * smoothstep(0.08, 0.5, V))
    col = mixc_arr(col, (1.0, 0.94, 0.66), 0.30 * smoothstep(0.80, 1.0, V))
    # BaseMap.a：根部 1.0 → 晶尖半透明；仅顶部 70% 开始渐降，保留 alpha 语义供运行时开启透明混合
    alpha = np.clip(1.0 - (0.30 + 0.08 * (flow - 0.5)) * smoothstep(0.18, 1.0, V), 0.0, 1.0)
    save_rgba(out_dir / "ember-base.png", np.clip(col, 0.0, 1.0), alpha)

    # ---- EmissiveMap（256, sRGB RGB）----
    size = 256
    U, V, flow, grain, bn = _glow_fields(size, seed)
    e_stops = [
        (0.12, (0.0, 0.0, 0.0)), (0.34, (0.19, 0.03, 0.0)), (0.56, (0.66, 0.17, 0.02)),
        (0.78, (1.0, 0.52, 0.13)), (1.0, (1.0, 0.90, 0.52)),
    ]
    glow = gradient(e_stops, V)
    phase = V * 8.0 + 0.6 * (bn - 0.5) + 0.2 * np.sin(TWO_PI * U * 2.0 + 0.4)
    band_wave = 0.5 + 0.5 * np.sin(TWO_PI * phase)
    layers = smoothstep(0.55, 0.95, band_wave)
    glow = glow * ((0.40 + 0.82 * layers) * smoothstep(0.10, 0.55, V) + 0.15 * flow)[..., None]
    glow = glow + np.array([0.75, 0.32, 0.07], dtype=np.float32)[None, None, :] * (layers * 0.20 * smoothstep(0.28, 0.9, V))[..., None]
    save_rgb(out_dir / "ember-emissive.png", np.clip(glow, 0.0, 1.6) / 1.0)

    # ---- MaskMap（256, RGBA）----
    fissure = 1.0 - smoothstep(0.0, 0.045, np.abs(spectral(size, size, seed + 9, beta=2.0, aniso=(1.0, 3.2)) - 0.5))
    metal = 0.015 + 0.07 * flow + 0.015 * grain
    ao = 0.92 - 0.24 * fissure - 0.08 * (1.0 - grain) - 0.07 * (1.0 - flow)
    smooth = 0.83 + 0.10 * (flow - 0.5) + 0.05 * (grain - 0.5) - 0.16 * fissure - 0.05 * smoothstep(0.8, 1.0, V)
    detail = 0.5 + (grain - 0.5) * 0.8
    save_mask(out_dir / "ember-mask.png", metal, ao, detail, smooth)

    # ---- NormalMap（256, linear RGB）----
    phase = V * 8.0 + 0.6 * (bn - 0.5)
    height = 0.50 * flow + 0.30 * (0.5 + 0.5 * np.sin(TWO_PI * phase)) + 0.24 * grain
    normal = normal_from_height(height, strength=5.2, wrap_x=True, wrap_y=False)
    save_rgb(out_dir / "ember-normal.png", normal)


def make_chalk_base_textures(out_dir):
    """白垩岩基座：象牙白/米色斑驳、微孔与细裂纹、稀疏暖色荧光尘点；非金属、粗糙（低光滑度）。"""
    seed = 400

    def fields(size):
        U, V = uv_grid(size)
        low = spectral(size, size, seed + 1, beta=2.3)
        mid = spectral(size, size, seed + 2, beta=1.9, kmin=2.0)
        fine = spectral(size, size, seed + 3, beta=1.2, kmin=4.0)
        grain = spectral(size, size, seed + 4, beta=1.4, kmin=3.0)
        pores = spectral(size, size, seed + 5, beta=1.0, kmin=10.0)
        cavity = spectral(size, size, seed + 6, beta=2.0, kmin=1.5)
        crack_field = spectral(size, size, seed + 7, beta=2.4, aniso=(1.0, 1.4))
        cracks = (1.0 - smoothstep(0.0, 0.035, np.abs(crack_field - 0.5))) * smoothstep(0.32, 0.6, low)
        flecks = smoothstep(0.66, 0.84, spectral(size, size, seed + 8, beta=1.4, kmin=3.0)) * (1.0 - cracks)
        return U, V, low, mid, fine, grain, pores, cavity, cracks, flecks

    # ---- BaseMap（512, sRGB RGBA）----
    size = 512
    U, V, low, mid, fine, grain, pores, cavity, cracks, flecks = fields(size)
    col = mixc((0.76, 0.70, 0.60), (0.93, 0.89, 0.80), np.clip(0.10 + 0.8 * low + 0.25 * (mid - 0.5), 0.0, 1.0))
    col = mixc_arr(col, (0.66, 0.55, 0.42), 0.38 * smoothstep(0.50, 0.86, mid))
    col = col * (0.92 + 0.14 * fine)[..., None]
    col = mixc_arr(col, (0.40, 0.33, 0.26), 0.42 * cracks)
    col = col - (0.10 * smoothstep(0.62, 0.9, pores))[..., None]
    col = mixc_arr(col, (0.99, 0.92, 0.76), 0.35 * flecks)
    col = col * (0.94 + 0.10 * grain)[..., None]
    save_rgba(out_dir / "chalk-base.png", np.clip(col, 0.0, 1.0), 1.0)

    # ---- EmissiveMap（256, sRGB RGB）：裂隙与尘点的微弱暖光 ----
    size = 256
    U, V, low, mid, fine, grain, pores, cavity, cracks, flecks = fields(size)
    em = (cracks * 0.55 + flecks * 0.35 + smoothstep(0.62, 0.9, pores) * 0.08)[..., None] * np.array([1.0, 0.68, 0.32], dtype=np.float32)[None, None, :]
    save_rgb(out_dir / "chalk-emissive.png", np.clip(em, 0.0, 1.0))

    # ---- MaskMap（256, RGBA）----
    metal = 0.012 + 0.03 * mid + 0.025 * fine
    ao = np.clip(0.94 - 0.35 * smoothstep(0.50, 0.86, cavity) - 0.26 * cracks - 0.12 * smoothstep(0.6, 0.9, pores), 0.0, 1.0)
    smooth = np.clip(0.10 + 0.15 * low + 0.10 * smoothstep(0.50, 0.82, mid) - 0.05 * cracks + 0.03 * fine, 0.0, 1.0)
    detail = np.clip(0.5 + (fine - 0.5) * 0.8, 0.0, 1.0)
    save_mask(out_dir / "chalk-mask.png", metal, ao, detail, smooth)

    # ---- NormalMap（256, linear RGB）----
    height = 0.38 * mid + 0.34 * fine + 0.22 * grain + 0.16 * smoothstep(0.55, 0.95, pores) - 0.30 * cracks
    normal = normal_from_height(height, strength=6.2, wrap_x=True, wrap_y=False)
    save_rgb(out_dir / "chalk-normal.png", normal)


# ---------------------------------------------------------------------------
# 展示条目数据（display-items.json，schemaVersion 1）
# ---------------------------------------------------------------------------


def material_entry(name, folder, prefix, params):
    return {
        "name": name,
        "maps": {
            "baseMap": f"Display/textures/{folder}/{prefix}-base.png",
            "maskMap": f"Display/textures/{folder}/{prefix}-mask.png",
            "normalMap": f"Display/textures/{folder}/{prefix}-normal.png",
            "emissiveMap": f"Display/textures/{folder}/{prefix}-emissive.png",
        },
        "params": params,
    }


def build_items():
    lumen_params = {
        "normalStrength": 1.2,
        "metalness": {"min": 0.0, "max": 0.34},
        "smoothness": {"min": 0.55, "max": 0.98},
        "ao": {"min": 0.35, "max": 1.0},
        "tint": {"color": [0.55, 1.0, 0.95], "blend": 0.08},
        "saturation": 1.16,
        "brightness": 1.06,
        "emissive": {"color": [0.35, 0.92, 1.0], "intensity": 2.6},
    }
    basalt_params = {
        "normalStrength": 1.35,
        "metalness": {"min": 0.02, "max": 0.90},
        "smoothness": {"min": 0.08, "max": 0.80},
        "ao": {"min": 0.30, "max": 0.95},
        "tint": {"color": [0.95, 0.85, 0.72], "blend": 0.08},
        "saturation": 1.08,
        "brightness": 1.02,
        "emissive": {"color": [1.0, 0.45, 0.12], "intensity": 0.55},
    }
    ember_params = {
        "normalStrength": 1.25,
        "metalness": {"min": 0.0, "max": 0.30},
        "smoothness": {"min": 0.50, "max": 0.98},
        "ao": {"min": 0.30, "max": 1.0},
        "tint": {"color": [1.0, 0.55, 0.32], "blend": 0.10},
        "saturation": 1.15,
        "brightness": 1.04,
        "emissive": {"color": [1.0, 0.42, 0.12], "intensity": 2.4},
    }
    chalk_params = {
        "normalStrength": 1.2,
        "metalness": {"min": 0.0, "max": 0.50},
        "smoothness": {"min": 0.15, "max": 0.70},
        "ao": {"min": 0.35, "max": 0.95},
        "tint": {"color": [1.0, 0.93, 0.82], "blend": 0.06},
        "saturation": 0.95,
        "brightness": 1.02,
        "emissive": {"color": [1.0, 0.72, 0.35], "intensity": 0.55},
    }
    return {
        "schemaVersion": 1,
        "items": [
            {
                "id": "glow-crystal",
                "title": "辉光晶簇",
                "subtitle": "青蓝萤石晶簇 · 含金玄武岩基座",
                "category": "地质标本",
                "summary": "一簇向上生长的六方柱晶簇，晶尖由深青过渡到冰蓝，内部生长纹在暗处泛出冷光；脚下的玄武岩基座被细密的金色矿脉贯穿。",
                "highlights": [
                    "六方柱晶面与锥形晶尖，簇生角度逐级外倾",
                    "晶尖自发光与内部生长纹层层叠加",
                    "玄武岩中金色矿脉：金属度与光滑度随遮罩变化",
                ],
                "glb": "Display/models/glow-crystal.glb",
                "materials": [
                    material_entry("LumenCrystal", "glow-crystal", "crystal", lumen_params),
                    material_entry("AuricBasalt", "glow-crystal", "basalt", basalt_params),
                ],
                "camera": {
                    "initialFov": 38, "minFov": 20, "maxFov": 65,
                    "initialYaw": -28, "initialPitch": 12, "minPitch": -70, "maxPitch": 70,
                },
            },
            {
                "id": "ember-bloom",
                "title": "余烬晶簇",
                "subtitle": "橙红菱镁矿晶簇 · 白垩岩基座",
                "category": "地质标本",
                "summary": "扇形铺开的板状晶簇从白垩岩丘上向外倾展，酒红根部过渡到炽橙晶尖；顶端半透明的晶面让内部的橙黄生长纹像余烬一样透出。",
                "highlights": [
                    "五边与六边板状晶面，扇形外倾 30° 到 44°",
                    "BaseMap.a 由根到尖渐降至半透明",
                    "白垩岩基座的微孔、细裂纹与暖色荧光尘点",
                ],
                "glb": "Display/models/ember-bloom.glb",
                "materials": [
                    material_entry("EmberCrystal", "ember-bloom", "ember", ember_params),
                    material_entry("ChalkBase", "ember-bloom", "chalk", chalk_params),
                ],
                "camera": {
                    "initialFov": 42, "minFov": 24, "maxFov": 70,
                    "initialYaw": 32, "initialPitch": 16, "minPitch": -60, "maxPitch": 72,
                },
            },
        ],
    }


# ---------------------------------------------------------------------------
# 主流程
# ---------------------------------------------------------------------------


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    for folder in ("glow-crystal", "ember-bloom"):
        (TEXTURES_DIR / folder).mkdir(parents=True, exist_ok=True)

    # ---- 模型 ----
    glow_crystals, glow_base = build_glow_crystal_model()
    glow_names = ["LumenCrystal", "AuricBasalt"]
    glow_size = write_glb(MODELS_DIR / "glow-crystal.glb", [(glow_crystals, 0), (glow_base, 1)], glow_names)

    ember_crystals, ember_base = build_ember_crystal_model()
    ember_names = ["EmberCrystal", "ChalkBase"]
    ember_size = write_glb(MODELS_DIR / "ember-bloom.glb", [(ember_crystals, 0), (ember_base, 1)], ember_names)

    # ---- 贴图 ----
    make_lumen_crystal_textures(TEXTURES_DIR / "glow-crystal")
    make_auric_basalt_textures(TEXTURES_DIR / "glow-crystal")
    make_ember_crystal_textures(TEXTURES_DIR / "ember-bloom")
    make_chalk_base_textures(TEXTURES_DIR / "ember-bloom")

    # ---- 条目数据（UTF-8 无 BOM、LF）----
    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    data = build_items()
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    DATA_PATH.write_bytes(text.encode("utf-8"))

    # ---- 摘要 ----
    print("[display-assets] 生成完成（原创程序化资产；许可随仓库 LICENSE）")
    for builder, label in ((glow_crystals, "glow-crystal/LumenCrystal"), (glow_base, "glow-crystal/AuricBasalt"),
                           (ember_crystals, "ember-bloom/EmberCrystal"), (ember_base, "ember-bloom/ChalkBase")):
        lo, hi = builder.bounds()
        print(f"  mesh {label}: vertices={builder.vertex_count()} triangles={builder.triangle_count()} "
              f"y=[{lo[1]:.3f},{hi[1]:.3f}]")
    print(f"  models: glow-crystal.glb={glow_size} bytes, ember-bloom.glb={ember_size} bytes")
    total = 0
    for path in sorted(DISPLAY_ROOT.rglob("*")):
        if path.is_file():
            size = path.stat().st_size
            total += size
            print(f"  {path.relative_to(ROOT).as_posix()}  {size} bytes")
    print(f"  Display assets total: {total} bytes ({total / (1024 * 1024):.2f} MiB)")
    print(f"  data: {DATA_PATH.relative_to(ROOT).as_posix()}  {DATA_PATH.stat().st_size} bytes")


if __name__ == "__main__":
    main()

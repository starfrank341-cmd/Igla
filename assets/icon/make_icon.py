#!/usr/bin/env python3
"""Генератор иконки «Игла в стоге»: пишет icon.svg, foreground.svg, background.svg.
PNG нужных размеров затем рендерит Playwright (см. CLAUDE.md, раздел про иконку)."""
import math
import random
import os

random.seed(11)
OUT = os.path.dirname(os.path.abspath(__file__))
cx, base_y, R, H = 256, 404, 196, 262


def dome_top(x):
    k = (x - cx) / R
    return base_y - H * max(0.0, 1 - k * k) ** 0.85


dome = (f'M {cx - R} {base_y} C {cx - R} {base_y - 100}, {cx - 128} {base_y - H}, {cx} {base_y - H} '
        f'C {cx + 128} {base_y - H}, {cx + R} {base_y - 100}, {cx + R} {base_y} Z')


def straw_layer(n, light, width, length, alpha=1.0):
    out = []
    for _ in range(n):
        x = cx + (random.random() * 2 - 1) * R * 0.97
        top = dome_top(x)
        y = top + random.random() * (base_y - top)
        a = math.radians(random.uniform(195, 345) if random.random() < 0.75 else random.uniform(15, 165))
        L = random.uniform(*length)
        x2, y2 = x + math.cos(a) * L, y + math.sin(a) * L * 0.55
        # чуть изогнутые стебли
        mx, my = (x + x2) / 2 + random.uniform(-4, 4), (y + y2) / 2 + random.uniform(-3, 3)
        hue = random.uniform(38, 50)
        out.append(f'<path d="M{x:.1f} {y:.1f} Q{mx:.1f} {my:.1f} {x2:.1f} {y2:.1f}" fill="none" '
                   f'stroke="hsl({hue:.0f},{random.uniform(62, 92):.0f}%,{random.uniform(*light):.0f}%)" '
                   f'stroke-width="{random.uniform(*width):.1f}" stroke-linecap="round" opacity="{alpha}"/>')
    return ''.join(out)


def edge_straws(n):
    out = []
    for _ in range(n):
        k = random.uniform(-1, 1)
        x = cx + k * R * 0.98
        top = dome_top(x)
        nx, ny = k * 1.1, -(1 - abs(k)) * 1.3 - 0.25
        l = math.hypot(nx, ny)
        nx, ny = nx / l, ny / l
        L = random.uniform(16, 40)
        ang = random.uniform(-0.55, 0.55)
        dx = nx * math.cos(ang) - ny * math.sin(ang)
        dy = nx * math.sin(ang) + ny * math.cos(ang)
        out.append(f'<line x1="{x - dx * 8:.1f}" y1="{top - dy * 8 + 5:.1f}" x2="{x + dx * L:.1f}" y2="{top + dy * L:.1f}" '
                   f'stroke="hsl({random.uniform(40, 50):.0f},88%,{random.uniform(56, 80):.0f}%)" '
                   f'stroke-width="{random.uniform(1.8, 3.4):.1f}" stroke-linecap="round"/>')
    return ''.join(out)


APEX = (cx, base_y - H)


def clump(x, y):
    """«пучковость» — плавный шум из синусоид: соседние соломинки светлее/темнее вместе."""
    return (math.sin(x * 0.045 + y * 0.02) * 0.5 + math.sin(x * 0.021 - y * 0.05 + 1.7) * 0.35
            + math.sin(x * 0.09 + y * 0.07 + 4.1) * 0.25)


def hay_strands(n, depth):
    """depth 0 — глубокий тёмный слой, 1 — верхний светлый. Соломинки лежат вдоль «меридианов» стога."""
    out = []
    for _ in range(n):
        x = cx + (random.random() * 2 - 1) * R * 1.02
        top = dome_top(x)
        y = top + random.random() ** 0.8 * (base_y - top + 6)
        # направление: от макушки вниз по склону + разброс
        dx, dy = x - APEX[0], y - APEX[1] + 30
        l = math.hypot(dx, dy) or 1
        dx, dy = dx / l, dy / l
        ang = math.atan2(dy, dx) + random.gauss(0, 0.32)
        L = random.uniform(16, 44) * (1.0 - 0.35 * depth)
        x2, y2 = x + math.cos(ang) * L, y + math.sin(ang) * L
        bend = random.uniform(-5, 5)
        mx, my = (x + x2) / 2 - math.sin(ang) * bend, (y + y2) / 2 + math.cos(ang) * bend
        # освещение: свет сверху-слева, тень справа и у земли, плюс пучки
        k = (x - cx) / R
        hgt = (base_y - y) / H
        light = 52 + 15 * hgt - 12 * k + 7 * clump(x, y) + 18 * depth + random.uniform(-7, 7)
        light = max(18, min(88, light))
        sat = random.uniform(70, 95) - 8 * depth
        hue = random.uniform(37, 48) + 3 * depth
        w = random.uniform(1.3, 3.0) * (1.15 - 0.4 * depth)
        out.append(f'<path d="M{x:.1f} {y:.1f} Q{mx:.1f} {my:.1f} {x2:.1f} {y2:.1f}" fill="none" '
                   f'stroke="hsl({hue:.0f},{sat:.0f}%,{light:.0f}%)" stroke-width="{w:.1f}" stroke-linecap="round"/>')
    return ''.join(out)


def hay_fringe(n):
    """рваный край: соломинки торчат за контур и свисают «юбкой» у земли."""
    out = []
    for _ in range(n):
        t = random.random()
        if t < 0.72:  # по куполу
            k = random.uniform(-1.0, 1.0)
            x = cx + k * R
            y = dome_top(x) + random.uniform(-2, 8)
            nx, ny = k * 0.9, -(1 - abs(k) ** 1.5) - 0.15
            nl = math.hypot(nx, ny)
            nx, ny = nx / nl, ny / nl
            # к склонам соломинки свешиваются вниз
            ang = math.atan2(ny, nx) + random.gauss(0, 0.45) + (0.5 * k if abs(k) > 0.4 else 0)
            L = random.uniform(10, 30)
        else:  # «юбка» у основания
            x = cx + random.uniform(-1.04, 1.04) * R
            y = base_y - random.uniform(4, 22)
            ang = math.pi / 2 + random.gauss(0, 0.35) + (0.5 if x > cx else -0.5) * random.random()
            L = random.uniform(10, 26)
        x2, y2 = x + math.cos(ang) * L, y + math.sin(ang) * L
        bend = random.uniform(-4, 4)
        mx, my = (x + x2) / 2 - math.sin(ang) * bend, (y + y2) / 2 + math.cos(ang) * bend
        k = (x - cx) / R
        light = max(30, min(84, 60 - 12 * k + random.uniform(-12, 14)))
        out.append(f'<path d="M{x:.1f} {y:.1f} Q{mx:.1f} {my:.1f} {x2:.1f} {y2:.1f}" fill="none" '
                   f'stroke="hsl({random.uniform(38, 49):.0f},{random.uniform(65, 90):.0f}%,{light:.0f}%)" '
                   f'stroke-width="{random.uniform(1.3, 2.6):.1f}" stroke-linecap="round"/>')
    return ''.join(out)


def grass(n, y0, y1):
    out = []
    for _ in range(n):
        x = random.uniform(-10, 522)
        y = random.uniform(y0, y1)
        h = random.uniform(10, 26)
        lean = random.uniform(-6, 6)
        out.append(f'<path d="M{x - 2.5:.1f} {y:.1f} Q{x + lean * 0.5:.1f} {y - h * 0.6:.1f} {x + lean:.1f} {y - h:.1f} '
                   f'Q{x + lean * 0.4 + 1:.1f} {y - h * 0.5:.1f} {x + 2.5:.1f} {y:.1f} Z" '
                   f'fill="hsl({random.uniform(90, 115):.0f},{random.uniform(45, 65):.0f}%,{random.uniform(30, 46):.0f}%)"/>')
    return ''.join(out)


def cloud(x, y, s):
    parts = [(0, 0, 34), (30, -14, 30), (60, 0, 30), (-30, 4, 24), (88, 8, 22)]
    c = ''.join(f'<circle cx="{x + dx * s:.1f}" cy="{y + dy * s:.1f}" r="{r * s:.1f}"/>' for dx, dy, r in parts)
    return (f'<g fill="#ffffff" opacity="0.95">{c}<rect x="{x - 40 * s:.1f}" y="{y:.1f}" width="{140 * s:.1f}" '
            f'height="{24 * s:.1f}" rx="{12 * s:.1f}"/></g>')


background = f'''
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1f6fd0"/><stop offset="0.55" stop-color="#7cc0f2"/><stop offset="1" stop-color="#dff3ff"/>
    </linearGradient>
    <radialGradient id="sun" cx="0.2" cy="0.17" r="0.4">
      <stop offset="0" stop-color="#fffbe6"/><stop offset="0.12" stop-color="#fff0b0" stop-opacity="0.95"/><stop offset="1" stop-color="#fff0b0" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#86cf52"/><stop offset="1" stop-color="#357d22"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#sky)"/>
  <rect width="512" height="512" fill="url(#sun)"/>
  {cloud(330, 92, 0.75)}
  {cloud(60, 190, 0.5)}
  <path d="M0 338 Q 90 300 190 330 T 400 318 T 512 326 V 512 H 0 Z" fill="#6aa9d0" opacity="0.35"/>
  <path d="M0 366 Q 130 336 260 356 T 512 344 V 512 H 0 Z" fill="#5fae3c"/>
  <path d="M0 396 Q 170 376 310 392 T 512 384 V 512 H 0 Z" fill="url(#grass)"/>
'''

foreground = f'''
  <defs>
    <linearGradient id="hay" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffe27a"/><stop offset="0.5" stop-color="#e8ae34"/><stop offset="1" stop-color="#9a6614"/>
    </linearGradient>
    <linearGradient id="side" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fff2b0" stop-opacity="0.35"/><stop offset="0.45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#4a2800" stop-opacity="0.38"/>
    </linearGradient>
    <radialGradient id="hl" cx="0.34" cy="0.22" r="0.5">
      <stop offset="0" stop-color="#fff6c8" stop-opacity="0.45"/><stop offset="1" stop-color="#fff6c8" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="steel" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#7d8a96"/><stop offset="0.38" stop-color="#ffffff"/><stop offset="0.6" stop-color="#d7dee6"/><stop offset="1" stop-color="#5b6874"/>
    </linearGradient>
    <radialGradient id="spark" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#ffffff"/><stop offset="0.3" stop-color="#fffbe0" stop-opacity="0.9"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="aura" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#fff3a0" stop-opacity="0.75"/><stop offset="1" stop-color="#fff3a0" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ao" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3a2000" stop-opacity="0"/><stop offset="0.6" stop-color="#3a2000" stop-opacity="0.45"/><stop offset="1" stop-color="#3a2000" stop-opacity="0.6"/>
    </linearGradient>
    <clipPath id="domeClip"><path d="{dome}"/></clipPath>
  </defs>
  <ellipse cx="{cx}" cy="{base_y + 8}" rx="{R + 26}" ry="26" fill="#1f3a10" opacity="0.4"/>
  <!-- сияние вокруг иглы -->
  <circle cx="352" cy="124" r="96" fill="url(#aura)"/>
  <!-- игла: нижняя часть уходит в сено -->
  <g transform="rotate(24 286 330)">
    <rect x="276" y="22" width="20" height="320" rx="10" fill="url(#steel)" stroke="#47525c" stroke-width="3"/>
    <ellipse cx="286" cy="54" rx="4.5" ry="18" fill="#1f6fd0" stroke="#47525c" stroke-width="2"/>
    <rect x="281" y="86" width="4" height="220" rx="2" fill="#ffffff" opacity="0.8"/>
  </g>
  <!-- красная нитка из ушка -->
  <path d="M368 88 C 410 60, 452 92, 432 132 S 380 168, 404 206 S 470 214, 476 250" fill="none" stroke="#d8262c" stroke-width="7" stroke-linecap="round"/>
  <path d="M368 88 C 410 60, 452 92, 432 132 S 380 168, 404 206 S 470 214, 476 250" fill="none" stroke="#ff7a7a" stroke-width="2.5" stroke-linecap="round" opacity="0.8"/>
  <path d="{dome}" fill="#5a3a0c"/>
  <g clip-path="url(#domeClip)">
    {hay_strands(1100, 0.0)}
    {hay_strands(1100, 0.35)}
    {hay_strands(900, 0.65)}
    {hay_strands(500, 1.0)}
    <rect width="512" height="512" fill="url(#side)"/>
    <rect x="0" y="{base_y - 40}" width="512" height="60" fill="url(#ao)"/>
  </g>
  <path d="{dome}" fill="url(#hl)"/>
  {hay_fringe(520)}
  <!-- искры -->
  <g transform="translate(352 124)">
    <circle r="50" fill="url(#spark)"/>
    <path d="M0 -46 L8 -8 L46 0 L8 8 L0 46 L-8 8 L-46 0 L-8 -8 Z" fill="#ffffff"/>
  </g>
  <path d="M424 60 l3 11 l11 3 l-11 3 l-3 11 l-3 -11 l-11 -3 l11 -3 Z" fill="#ffffff" opacity="0.95"/>
  <path d="M300 70 l2 7 l7 2 l-7 2 l-2 7 l-2 -7 l-7 -2 l7 -2 Z" fill="#ffffff" opacity="0.85"/>
'''

front_grass = grass(70, 470, 520)

with open(os.path.join(OUT, 'icon.svg'), 'w') as f:
    f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{background}{foreground}{front_grass}</svg>')
with open(os.path.join(OUT, 'background.svg'), 'w') as f:
    f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{background}{front_grass}</svg>')
# передний план адаптивной иконки Android: рисунок в безопасной зоне (66%)
with open(os.path.join(OUT, 'foreground.svg'), 'w') as f:
    f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            f'<g transform="translate(256 262) scale(0.64) translate(-256 -236)">{foreground}</g></svg>')
print('icon svg written')

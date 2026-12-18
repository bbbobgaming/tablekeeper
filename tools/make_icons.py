"""Generate the app icons (PNG + SVG) with no third-party libraries.

Run from the project folder:  python tools/make_icons.py
"""
import math
import os
import struct
import zlib

BG = (28, 23, 36)
BG_CENTER = (52, 40, 66)
GOLD = (232, 182, 92)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'icons')


def shape(size):
    """d20 outline: hexagon, inner triangle and connecting edges, in pixel coords."""
    cx = cy = size / 2
    r = size * 0.31
    hexv = [(cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a)))
            for a in (-90, -30, 30, 90, 150, 210)]
    A = (cx, cy - 0.5 * r)
    B = (cx + 0.48 * r, cy + 0.33 * r)
    C = (cx - 0.48 * r, cy + 0.33 * r)
    V = hexv
    segs = [(V[i], V[(i + 1) % 6]) for i in range(6)]
    segs += [(A, B), (B, C), (C, A)]
    segs += [(V[0], A), (A, V[1]), (A, V[5]), (B, V[1]), (B, V[2]), (B, V[3]), (C, V[5]), (C, V[4]), (C, V[3])]
    return segs, size * 0.028


def seg_dist(px, py, a, b):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    qx, qy = ax + t * dx, ay + t * dy
    return math.hypot(px - qx, py - qy)


def render_png(size, path):
    segs, half_w = shape(size)
    cx = cy = size / 2
    lo, hi = size * 0.15, size * 0.85
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            px, py = x + 0.5, y + 0.5
            # soft radial background
            t = min(1.0, math.hypot(px - cx, py - cy) / (size * 0.7))
            col = [BG_CENTER[i] + (BG[i] - BG_CENTER[i]) * t for i in range(3)]
            if lo <= px <= hi and lo <= py <= hi:
                d = min(seg_dist(px, py, a, b) for a, b in segs)
                cov = max(0.0, min(1.0, half_w - d + 0.5))
                if cov:
                    col = [col[i] + (GOLD[i] - col[i]) * cov for i in range(3)]
            row += bytes(int(round(c)) for c in col)
        rows.append(bytes(row))
    raw = b''.join(rows)

    def chunk(tag, data):
        c = struct.pack('>I', len(data)) + tag + data
        return c + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9))
    png += chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)


def write_svg(path):
    size = 512
    segs, half_w = shape(size)
    lines = ''.join(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}"/>' for a, b in segs)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}">'
           '<defs><radialGradient id="g"><stop offset="0" stop-color="rgb%s"/><stop offset="1" stop-color="rgb%s"/></radialGradient></defs>'
           f'<rect width="{size}" height="{size}" rx="96" fill="url(#g)"/>'
           f'<g stroke="rgb{GOLD}" stroke-width="{half_w * 2:.1f}" stroke-linecap="round">{lines}</g></svg>') % (BG_CENTER, BG)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(svg)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    render_png(192, os.path.join(OUT, 'icon-192.png'))
    render_png(512, os.path.join(OUT, 'icon-512.png'))
    write_svg(os.path.join(OUT, 'icon.svg'))
    print('Icons written to', os.path.abspath(OUT))

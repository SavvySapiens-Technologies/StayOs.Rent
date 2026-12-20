#!/usr/bin/env python3
"""Draws the neighbourhood sketches: assets/hoods/<slug>.svg, ink on a transparent ground.

Each one is a small hand-drawn street scene of that area's own landmarks. The lines are jittered
with a fixed seed, so they look drawn by hand and come out the same on every run.
Run from the repo root: python3 tools/build_sketches.py
"""
import math
import os
import random

W, H = 280, 210
INK, PAPER, RED = '#14140F', '#FBF7EC', '#A3201C'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'hoods')


class Sketch:
    def __init__(self, slug):
        self.r = random.Random(slug)
        self.parts = []

    def j(self, v, a=0.7):
        return round(v + self.r.uniform(-a, a), 1)

    def raw(self, s):
        self.parts.append(s)

    def path(self, pts, fill='none', close=False, sw=1.3, wobble=0.7, dash=None):
        """A line through the points, each long edge bent slightly so it reads as a pen stroke."""
        d = [f'M{self.j(pts[0][0], wobble)} {self.j(pts[0][1], wobble)}']
        seq = pts[1:] + ([pts[0]] if close else [])
        prev = pts[0]
        for p in seq:
            mx, my = (prev[0] + p[0]) / 2, (prev[1] + p[1]) / 2
            d.append(f'Q{self.j(mx, wobble)} {self.j(my, wobble)} {self.j(p[0], wobble)} {self.j(p[1], wobble)}')
            prev = p
        extra = f' stroke-dasharray="{dash}"' if dash else ''
        self.raw(f'<path d="{"".join(d)}{"Z" if close else ""}" fill="{fill}" stroke="{INK}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"{extra}/>')

    def line(self, x1, y1, x2, y2, **k):
        self.path([(x1, y1), (x2, y2)], **k)

    def box(self, x, y, w, h, fill=PAPER, sw=1.3):
        self.path([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], fill=fill, close=True, sw=sw)

    def blob(self, cx, cy, rx, ry, fill=PAPER, n=12, sw=1.3, wob=1.4):
        pts = [(cx + rx * math.cos(i / n * 2 * math.pi) + self.r.uniform(-wob, wob),
                cy + ry * math.sin(i / n * 2 * math.pi) + self.r.uniform(-wob, wob)) for i in range(n)]
        d = f'M{(pts[0][0] + pts[-1][0]) / 2:.1f} {(pts[0][1] + pts[-1][1]) / 2:.1f}'
        for i, p in enumerate(pts):
            q = pts[(i + 1) % n]
            d += f'Q{p[0]:.1f} {p[1]:.1f} {(p[0] + q[0]) / 2:.1f} {(p[1] + q[1]) / 2:.1f}'
        self.raw(f'<path d="{d}Z" fill="{fill}" stroke="{INK}" stroke-width="{sw}"/>')

    def windows(self, x, y, w, h, cols, rows, lit=0):
        """A grid of small hand-drawn windows inside a building; `lit` of them are red."""
        gx, gy = w / cols, h / rows
        cells = [(c, r) for c in range(cols) for r in range(rows)]
        red = set(self.r.sample(cells, min(lit, len(cells))))
        for c, r in cells:
            self.box(x + c * gx + gx * .2, y + r * gy + gy * .2, gx * .6, gy * .6,
                     fill=RED if (c, r) in red else 'none', sw=.9)

    def block(self, x, ground, w, h, cols=3, rows=4, lit=1, roof=True):
        self.box(x, ground - h, w, h)
        if roof:
            self.line(x + w * .2, ground - h, x + w * .2, ground - h - 5)
        self.windows(x + 3, ground - h + 4, w - 6, h - 8, cols, rows, lit)

    def floors(self, x, ground, w, h, n=8):
        """A tower drawn only with its floor lines: the glass-office look."""
        self.box(x, ground - h, w, h)
        for i in range(1, n):
            yy = ground - h + i * h / n
            self.line(x + 2, yy, x + w - 2, yy, sw=.9, wobble=.4)

    def glass(self, x, ground, w, h, cols=4, rows=7):
        self.box(x, ground - h, w, h)
        for i in range(1, cols):
            self.line(x + i * w / cols, ground - h + 1, x + i * w / cols, ground - 1, sw=.8, wobble=.4)
        for i in range(1, rows):
            self.line(x + 1, ground - h + i * h / rows, x + w - 1, ground - h + i * h / rows, sw=.8, wobble=.4)

    def tree(self, x, ground, r=11):
        self.line(x, ground, x, ground - r * 1.2, sw=1.6)
        self.blob(x, ground - r * 1.7, r, r * .95)
        self.path([(x - r * .45, ground - r * 1.4), (x - r * .1, ground - r * 2), (x + r * .4, ground - r * 2.15)], sw=.8, wobble=.3)

    def rain_tree(self, x, ground, r=26):
        """The wide umbrella canopy of a Bengaluru avenue tree."""
        self.path([(x - 2, ground), (x - 1, ground - r * .7), (x - 9, ground - r * .95)], sw=1.5)
        self.path([(x + 2, ground), (x + 1, ground - r * .7), (x + 10, ground - r * .95)], sw=1.5)
        self.blob(x, ground - r * 1.2, r, r * .5, n=14, wob=2)
        self.path([(x - r * .7, ground - r * 1.15), (x - r * .2, ground - r * 1.42), (x + r * .55, ground - r * 1.38)], sw=.8, wobble=.5)

    def car(self, x, y, s=1.0, fill=PAPER):
        self.path([(x, y), (x, y - 6 * s), (x + 5 * s, y - 6 * s), (x + 9 * s, y - 12 * s), (x + 20 * s, y - 12 * s),
                   (x + 25 * s, y - 6 * s), (x + 31 * s, y - 5 * s), (x + 31 * s, y)], fill=fill, close=True)
        self.line(x + 14.5 * s, y - 12 * s, x + 14.5 * s, y - 6 * s, sw=.9)
        for cx in (x + 7 * s, x + 24 * s):
            self.blob(cx, y, 3.2 * s, 3.2 * s, fill=INK, n=8, wob=.2, sw=1)

    def bus(self, x, y, s=1.0, fill=RED):
        self.box(x, y - 18 * s, 52 * s, 18 * s, fill=fill)
        for i in range(5):
            self.box(x + 3 * s + i * 9.6 * s, y - 15 * s, 7 * s, 7 * s, sw=.9)
        for cx in (x + 11 * s, x + 41 * s):
            self.blob(cx, y, 3.6 * s, 3.6 * s, fill=INK, n=8, wob=.2, sw=1)

    def auto(self, x, y, s=1.0):
        """An autorickshaw."""
        self.path([(x, y - 3), (x + 2 * s, y - 15 * s), (x + 8 * s, y - 19 * s), (x + 19 * s, y - 19 * s), (x + 24 * s, y - 12 * s), (x + 24 * s, y - 3)], fill='#DEF46E', close=True)
        self.line(x + 13 * s, y - 19 * s, x + 13 * s, y - 3, sw=.9)
        for cx in (x + 5 * s, x + 20 * s):
            self.blob(cx, y - 1, 2.6 * s, 2.6 * s, fill=INK, n=8, wob=.2, sw=1)

    def cloud(self, x, y, s=1.0):
        self.path([(x, y), (x + 4 * s, y - 7 * s), (x + 12 * s, y - 6 * s), (x + 17 * s, y - 13 * s), (x + 27 * s, y - 8 * s),
                   (x + 34 * s, y - 6 * s), (x + 38 * s, y)], fill=PAPER, close=True, sw=1.1)

    def birds(self, pts):
        for x, y in pts:
            self.path([(x - 5, y), (x - 2, y - 3), (x, y), (x + 2, y - 3), (x + 5, y)], sw=1, wobble=.2)

    def water(self, y, x1=0, x2=W, rows=4, gap=7):
        for i in range(rows):
            yy = y + i * gap
            x = x1 + self.r.uniform(0, 16)
            while x < x2 - 12:
                ln = self.r.uniform(14, 34)
                self.line(x, yy, min(x + ln, x2), yy, sw=.9, wobble=.8)
                x += ln + self.r.uniform(7, 20)

    def viaduct(self, x1, y1, x2, y2, pier=4, ground=H, train=True):
        """An elevated metro line: deck, piers and, if asked, a train on top."""
        for i in range(pier):
            t = (i + .5) / pier
            px, py = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t
            self.box(px - 3.5, py + 8, 7, ground - py - 8)
        self.path([(x1, y1), (x2, y2), (x2, y2 + 8), (x1, y1 + 8)], fill=PAPER, close=True)
        self.line(x1, y1 + 3, x2, y2 + 3, sw=.8)
        if train:
            for t0, t1 in ((.12, .36), (.37, .61), (.62, .86)):
                ax, ay = x1 + (x2 - x1) * t0, y1 + (y2 - y1) * t0
                bx, by = x1 + (x2 - x1) * t1, y1 + (y2 - y1) * t1
                self.path([(ax, ay - 1), (ax, ay - 13), (bx, by - 13), (bx, by - 1)], fill='#DEF46E', close=True)
                for k in range(1, 5):
                    wx = ax + (bx - ax) * k / 5
                    wy = ay + (by - ay) * k / 5
                    self.box(wx - 2.5, wy - 10.5, 5, 5, sw=.8)

    def road(self, ground=178):
        """A straight street across the foot of the drawing."""
        self.path([(-4, ground), (W + 4, ground), (W + 4, H + 4), (-4, H + 4)], fill=PAPER, close=True)
        self.line(-4, ground + 16, W + 4, ground + 16, sw=1, dash='9 8', wobble=.3)

    def perspective(self, vx=150, vy=128):
        """A road running away to a vanishing point, the way the area cards draw it."""
        self.line(-4, 178, vx - 34, 178, sw=1.2); self.line(vx + 34, 178, W + 4, 178, sw=1.2)
        self.path([(vx - 3, vy), (vx + 3, vy), (vx + 82, H + 4), (vx - 82, H + 4)], fill=PAPER, close=True)
        for t0, t1 in ((.1, .2), (.3, .46), (.6, .86)):
            self.line(vx, vy + (H - vy) * t0, vx, vy + (H - vy) * t1, sw=1.2, wobble=.3)

    def save(self, slug):
        body = '\n'.join(self.parts)
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img">\n{body}\n</svg>\n'
        with open(os.path.join(OUT, slug + '.svg'), 'w', encoding='utf-8') as f:
            f.write(svg)


def koramangala(s):
    # Numbered blocks: low offices and flats either side of a road to Sony World junction
    s.cloud(44, 50); s.cloud(190, 38, .8)
    s.block(6, 178, 42, 92, 3, 6, 1); s.floors(46, 178, 36, 118, 10); s.block(80, 178, 30, 66, 2, 4, 1)
    s.block(196, 178, 34, 74, 2, 5, 1); s.floors(228, 178, 46, 106, 9)
    s.tree(116, 172, 10); s.tree(186, 172, 10)
    s.perspective(150, 128)
    s.car(92, 200, .8); s.auto(160, 202, 1.0)


def indiranagar(s):
    # 100 Feet Road: the metro above, rain trees, cafes with striped awnings
    s.cloud(30, 34, .9)
    s.floors(190, 150, 44, 92, 7); s.block(6, 150, 40, 70, 3, 4, 1)
    s.viaduct(-6, 92, 286, 92, pier=4, ground=178)
    s.block(50, 178, 56, 52, 4, 2, 1, roof=False)
    for i in range(7):
        s.path([(50 + i * 8, 142), (58 + i * 8, 142), (58 + i * 8, 152), (50 + i * 8, 152)], fill=RED if i % 2 else PAPER, close=True, sw=.9)
    s.rain_tree(136, 178, 28); s.rain_tree(248, 178, 28)
    s.road(178); s.car(22, 200); s.auto(196, 202, 1.1)


def hsr(s):
    # Sectors of low homes, wide streets and a park, Agara Lake just behind
    s.cloud(180, 36, .9); s.birds([(62, 40), (80, 32), (96, 44)])
    s.path([(-4, 104), (70, 94), (150, 100), (210, 92), (284, 102), (284, 124), (-4, 124)], fill=PAPER, close=True)
    s.water(106, 6, 270, rows=2, gap=7)
    for i, (x, w, h) in enumerate(((6, 44, 62), (54, 38, 48), (96, 46, 68), (176, 42, 56), (222, 52, 70))):
        s.box(x, 178 - h, w, h)
        s.path([(x - 2, 178 - h), (x + w + 2, 178 - h), (x + w + 2, 178 - h - 5), (x - 2, 178 - h - 5)], fill=PAPER, close=True, sw=1)
        s.windows(x + 4, 178 - h + 6, w - 8, h - 24, 3, 2, 1 if i % 2 == 0 else 0)
        s.box(x + w / 2 - 5, 162, 10, 16, fill=PAPER, sw=1)
    s.tree(160, 178, 13); s.tree(146, 178, 9)
    s.road(178); s.auto(40, 200, 1.1); s.car(186, 202)


def whitefield(s):
    # Glass tech parks and the Purple Line climbing past them
    s.floors(6, 130, 46, 76, 7); s.floors(56, 130, 40, 96, 9); s.floors(232, 130, 44, 88, 8); s.floors(186, 130, 42, 62, 6)
    s.glass(100, 148, 84, 104, 6, 8)
    s.viaduct(-6, 118, 286, 164, pier=4, ground=H)
    s.tree(36, 204, 12); s.tree(246, 208, 10)


def bellandur(s):
    # The lake in front, the Outer Ring Road's offices across the water
    s.cloud(208, 36, .8); s.birds([(38, 44), (56, 36), (72, 48)])
    s.glass(10, 126, 50, 72, 4, 6); s.floors(64, 126, 34, 92, 9); s.glass(102, 126, 62, 56, 5, 4)
    s.floors(170, 126, 38, 80, 8); s.glass(212, 126, 60, 66, 5, 5)
    s.line(-4, 126, 284, 126, sw=2.2)
    s.water(138, 6, 274, rows=9, gap=8)
    s.path([(0, 186), (20, 176), (46, 182), (60, 196), (58, 214), (0, 214)], fill=PAPER, close=True)
    s.tree(26, 182, 13)


def sarjapura(s):
    # New apartment towers rising either side of one long road, and a crane still at work
    s.path([(212, 28), (212, 112)], sw=1.6)
    s.path([(180, 34), (262, 34)], sw=1.6); s.path([(212, 28), (180, 34)], sw=.9); s.path([(212, 28), (262, 34)], sw=.9)
    s.line(190, 34, 190, 58, sw=.9); s.box(185, 58, 10, 7, fill=RED, sw=1)
    s.block(6, 170, 42, 128, 3, 9, 2); s.block(50, 170, 36, 96, 3, 7, 1); s.block(88, 170, 28, 64, 2, 5, 1)
    s.block(196, 170, 28, 70, 2, 5, 1); s.block(226, 170, 48, 112, 3, 8, 2)
    s.perspective(155, 122)
    s.bus(102, 202, .75); s.car(164, 204, .7)


def mg_road(s):
    # The boulevard: colonial arcade and clock tower, a city tower behind, metro overhead
    s.glass(208, 150, 44, 122, 4, 10)
    s.path([(208, 28), (230, 12), (252, 28)], fill=PAPER, close=True)
    s.box(36, 56, 22, 60); s.blob(47, 72, 7, 7, fill=PAPER, wob=.2)
    s.line(47, 72, 47, 67, sw=1); s.line(47, 72, 51, 72, sw=1)
    s.path([(34, 56), (47, 40), (60, 56)], fill=RED, close=True)
    s.box(6, 116, 138, 62)
    for i in range(6):
        x = 12 + i * 22
        s.path([(x, 176), (x, 142), (x + 8, 132), (x + 16, 142), (x + 16, 176)], close=False, sw=1.1)
    s.line(6, 124, 144, 124, sw=1)
    s.viaduct(-6, 96, 286, 96, pier=3, ground=178)
    s.tree(172, 178, 13); s.road(178); s.car(30, 200); s.auto(180, 202, 1.1)


def btm(s):
    # Silk Board: the double-decker flyover, with buses below and the lake's trees behind
    s.cloud(40, 34, .9); s.block(186, 112, 44, 62, 3, 4, 1); s.floors(232, 112, 42, 78, 7); s.block(8, 112, 40, 46, 3, 3, 1)
    s.tree(70, 112, 12); s.tree(100, 112, 9)
    # The upper deck carries the metro, the lower deck the road
    for x in (40, 130, 220):
        s.box(x - 6, 74, 12, 104)
    s.path([(-4, 66), (284, 66), (284, 76), (-4, 76)], fill=PAPER, close=True)
    s.viaduct(-6, 54, 286, 54, pier=1, ground=66)
    s.path([(-4, 118), (284, 118), (284, 130), (-4, 130)], fill=PAPER, close=True)
    s.line(-4, 124, 284, 124, sw=.8)
    s.car(70, 118, .8); s.car(176, 118, .8)
    s.road(178); s.bus(18, 200); s.auto(120, 202, 1.1); s.car(192, 202)


def electronic_city(s):
    # The elevated expressway, and a glass pyramid in a campus of offices
    s.floors(8, 128, 44, 74, 7); s.floors(224, 128, 48, 88, 9); s.glass(176, 128, 44, 50, 4, 4)
    tip = (108, 26)
    s.path([tip, (170, 128), (54, 128)], fill=PAPER, close=True, sw=1.5)
    for t in (.2, .4, .6, .8):
        s.line(tip[0] - 54 * t, tip[1] + 102 * t, tip[0] + 62 * t, tip[1] + 102 * t, sw=.8, wobble=.3)
    for t in (.25, .5, .75):
        s.line(tip[0], tip[1], 54 + 116 * t, 128, sw=.8, wobble=.3)
    s.line(-4, 128, 284, 128, sw=1.6)
    s.tree(30, 128, 8); s.tree(198, 128, 7)
    for x in (34, 118, 202):
        s.box(x - 7, 152, 14, 60)
    s.path([(-4, 138), (284, 138), (284, 154), (-4, 154)], fill=PAPER, close=True)
    s.line(-4, 146, 284, 146, sw=.9, dash='8 7', wobble=.2)
    s.car(40, 138, .85); s.bus(160, 138, .75)


def jayanagar(s):
    # Old south Bengaluru: the Ashoka Pillar under big trees, and the shopping complex behind it
    s.cloud(204, 34, .8)
    s.box(120, 110, 150, 68)
    s.windows(126, 116, 138, 26, 8, 1, 1)
    for i in range(7):
        x = 126 + i * 20
        s.path([(x, 178), (x, 152), (x + 7, 146), (x + 14, 152), (x + 14, 178)], sw=1)
    s.rain_tree(30, 178, 28); s.rain_tree(254, 112, 18)
    # The Ashoka Pillar: plinth, tall shaft, capital
    s.box(70, 170, 40, 8); s.box(76, 162, 28, 8)
    s.path([(86, 162), (87, 72), (93, 72), (94, 162)], fill=PAPER, close=True)
    s.path([(82, 72), (98, 72), (96, 64), (84, 64)], fill=PAPER, close=True)
    s.blob(90, 56, 9, 8, fill=RED, wob=.4)
    s.road(178); s.auto(26, 202, 1.1); s.car(178, 202)


def marathahalli(s):
    # The bridge over the Outer Ring Road: towers behind, a hoarding, and always a bus
    s.floors(8, 124, 44, 88, 9); s.glass(56, 124, 52, 62, 4, 5); s.floors(212, 124, 58, 94, 9); s.glass(164, 124, 44, 54, 4, 4)
    # The hoarding
    s.box(114, 58, 44, 26, fill='#DEF46E'); s.line(136, 84, 136, 124, sw=1.6)
    s.line(120, 66, 152, 66, sw=1); s.line(120, 74, 144, 74, sw=1)
    s.line(-4, 124, 284, 124, sw=1.4)
    s.path([(-4, 158), (70, 136), (210, 136), (284, 158), (284, 172), (210, 150), (70, 150), (-4, 172)], fill=PAPER, close=True)
    s.box(84, 150, 10, 28); s.box(186, 150, 10, 28)
    s.bus(108, 136, .85); s.car(216, 148, .7)
    s.road(178); s.auto(30, 202, 1.1); s.car(186, 202)


def hebbal(s):
    # The flyover's loops above Hebbal Lake, with its birds
    s.birds([(178, 34), (198, 26), (216, 38), (238, 30)]); s.cloud(26, 40, .9)
    s.floors(214, 108, 54, 54, 6); s.block(10, 108, 44, 46, 3, 3, 1)
    # A sweeping ramp from the left, a curving loop to the right
    for x in (54, 112, 170):
        s.box(x - 5, 104, 10, 46)
    s.path([(-4, 96), (60, 88), (120, 82), (180, 88), (240, 104), (286, 122), (286, 134), (240, 116), (180, 100), (120, 94), (60, 100), (-4, 108)], fill=PAPER, close=True)
    s.car(84, 90, .75, fill=RED)
    s.path([(-4, 152), (284, 146), (284, 214), (-4, 214)], fill=PAPER, close=True, sw=1.2)
    s.water(160, 6, 274, rows=6, gap=8)
    s.path([(214, 174), (232, 170), (246, 174), (240, 180), (222, 180)], fill=PAPER, close=True, sw=1)
    s.path([(240, 173), (246, 164), (250, 164)], sw=1.2, wobble=.2)
    s.tree(30, 170, 12)


def kadubeesanahalli(s):
    # Glass tech parks along the Outer Ring Road, traffic at their feet
    s.cloud(40, 34, .8)
    s.glass(8, 140, 58, 92, 5, 7); s.glass(70, 140, 46, 70, 4, 5); s.floors(122, 140, 40, 104, 10); s.glass(168, 140, 56, 80, 5, 6); s.floors(228, 140, 46, 60, 6)
    s.road(178); s.bus(40, 200, .8); s.car(150, 204, .75); s.auto(222, 204, 1)


def kasavanahalli(s):
    # Gated towers behind a compound wall, trees at the gate
    s.block(10, 160, 50, 118, 3, 9, 2); s.block(64, 160, 40, 86, 3, 6, 1); s.block(176, 160, 44, 104, 3, 8, 1); s.block(224, 160, 48, 76, 3, 5, 1)
    s.line(-4, 160, 284, 160, sw=1.8); s.box(120, 136, 40, 24); s.line(140, 136, 140, 160, sw=1)
    s.tree(112, 184, 12); s.tree(170, 186, 11); s.road(196); s.car(60, 208, .7)


def haralur(s):
    # One long road of apartment blocks running to the horizon
    s.block(6, 168, 40, 104, 3, 8, 1); s.block(48, 168, 32, 76, 2, 6, 1); s.block(84, 168, 24, 52, 2, 4, 0)
    s.block(176, 168, 26, 58, 2, 4, 1); s.block(204, 168, 32, 84, 2, 6, 1); s.block(238, 168, 38, 110, 3, 8, 2)
    s.perspective(142, 120); s.auto(118, 200, .9); s.car(170, 204, .7)


def varthur(s):
    # Varthur Lake in front, new apartment towers across the water
    s.birds([(196, 40), (214, 32), (232, 44)]); s.cloud(40, 36, .8)
    s.block(10, 124, 44, 84, 3, 7, 1); s.block(58, 124, 34, 60, 2, 5, 1); s.block(170, 124, 40, 96, 3, 8, 2); s.block(214, 124, 56, 70, 4, 5, 1)
    s.line(-4, 124, 284, 124, sw=2); s.water(136, 6, 274, rows=9, gap=8); s.tree(250, 196, 13)


def mahadevapura(s):
    # A big mall front and office towers beside the main road
    s.floors(8, 132, 44, 96, 9); s.glass(214, 132, 58, 84, 5, 6)
    s.box(62, 92, 146, 40); s.line(62, 104, 208, 104, sw=1); s.box(118, 112, 34, 20, fill=RED, sw=1)
    s.road(176); s.bus(30, 198, .8); s.car(176, 202, .75)


def doddanekkundi(s):
    # Offices and apartments where the Outer Ring Road curves past
    s.glass(10, 130, 54, 76, 4, 6); s.block(70, 130, 40, 92, 3, 7, 1); s.floors(164, 130, 44, 84, 8); s.block(214, 130, 58, 64, 4, 4, 1)
    s.path([(-4, 170), (120, 150), (284, 156), (284, 172), (120, 166), (-4, 186)], fill=PAPER, close=True)
    s.car(70, 160, .7); s.tree(130, 196, 12); s.auto(200, 206, 1)


def hoodi(s):
    # The Purple Line on its viaduct above homes and a few towers
    s.block(10, 150, 46, 74, 3, 5, 1); s.floors(60, 150, 38, 98, 9); s.block(200, 150, 40, 64, 3, 4, 1); s.floors(244, 150, 32, 84, 8)
    s.viaduct(-6, 104, 286, 112, pier=4, ground=H)
    s.tree(130, 196, 12); s.road(200)


def kadugodi(s):
    # The end of the metro line, with low homes and trees on the city's edge
    s.cloud(200, 34, .9)
    s.viaduct(-6, 96, 200, 102, pier=3, ground=H)
    s.box(196, 84, 40, 24); s.line(196, 92, 236, 92, sw=1)
    s.block(14, 172, 40, 46, 3, 3, 1); s.block(60, 172, 34, 36, 2, 2, 0); s.block(214, 172, 52, 54, 3, 3, 1)
    s.tree(120, 176, 14); s.tree(160, 178, 11); s.road(184)


def bannerghatta_road(s):
    # A long arterial road south, apartments on both sides, a bus heading out
    s.block(8, 164, 44, 96, 3, 7, 1); s.block(54, 164, 30, 64, 2, 5, 1); s.block(196, 164, 32, 70, 2, 5, 1); s.block(232, 164, 42, 102, 3, 8, 2)
    s.perspective(140, 120); s.tree(96, 168, 10); s.tree(186, 170, 10); s.bus(100, 204, .75)


def jp_nagar(s):
    # Tree-lined residential streets with a metro line at the edge
    s.viaduct(-6, 86, 286, 92, pier=4, ground=120)
    s.block(10, 170, 44, 50, 3, 3, 1); s.block(58, 170, 40, 40, 3, 2, 1); s.block(178, 170, 44, 56, 3, 4, 1); s.block(226, 170, 48, 44, 3, 3, 0)
    s.rain_tree(130, 176, 26); s.road(190); s.auto(40, 210, 1)


SCENES = {
    'koramangala': koramangala, 'indiranagar': indiranagar, 'hsr-layout': hsr, 'whitefield': whitefield,
    'bellandur': bellandur, 'sarjapura-road': sarjapura, 'mg-road': mg_road, 'btm-layout': btm,
    'electronic-city': electronic_city, 'jayanagar': jayanagar, 'marathahalli': marathahalli, 'hebbal': hebbal,
    'kadubeesanahalli': kadubeesanahalli, 'kasavanahalli': kasavanahalli, 'haralur': haralur, 'varthur': varthur,
    'mahadevapura': mahadevapura, 'doddanekkundi': doddanekkundi, 'hoodi': hoodi, 'kadugodi': kadugodi,
    'bannerghatta-road': bannerghatta_road, 'jp-nagar': jp_nagar,
}

if __name__ == '__main__':
    for slug, draw in SCENES.items():
        s = Sketch(slug)
        draw(s)
        s.save(slug)
    print(f'Drew {len(SCENES)} sketches in assets/hoods/')

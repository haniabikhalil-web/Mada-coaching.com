#!/usr/bin/env python3
"""Draws one illustration for each of the 45 Mada Academy videos into assets/img/academy/wv-NN.svg.

Run:  python _src/video_art.py
One visual language: flat business diagrams on a pale ground, brand colours only, no words, 320 x 180 (16:9).
The bottom-left corner is kept clear: the page puts the video number there.
"""
import os, math

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets', 'img', 'academy')
BG, NAVY, BLUE, TINT, DAWN, DTINT, WHITE, GREY = '#EEF1FB', '#0F1F4B', '#2B4BEE', '#C9D3FB', '#FF7A45', '#FFD9C8', '#FFFFFF', '#9AA3C0'


def rect(x, y, w, h, fill=WHITE, r=5, stroke=None, sw=2, dash=False):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ''
    d = ' stroke-dasharray="5 4"' if dash else ''
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"{s}{d}/>'


def circ(x, y, r, fill=WHITE, stroke=None, sw=2):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ''
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}"{s}/>'


def path(d, stroke=NAVY, sw=3, fill='none', dash=False):
    da = ' stroke-dasharray="6 5"' if dash else ''
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"{da}/>'


def line(x1, y1, x2, y2, stroke=NAVY, sw=3, dash=False):
    return path(f'M{x1} {y1}L{x2} {y2}', stroke, sw, dash=dash)


def person(x, y, c=NAVY, s=1.0):
    """Head and shoulders; (x, y) is the middle of the base."""
    return circ(x, y - 34 * s, 11 * s, c) + path(f'M{x-20*s} {y}v{-4*s}c0 {-12*s} {9*s} {-18*s} {20*s} {-18*s}s{20*s} {6*s} {20*s} {18*s}v{4*s}z', c, 1, c)


def doc(x, y, w=56, h=72, accent=BLUE, lines=4):
    out = rect(x, y, w, h, WHITE, 6, NAVY) + rect(x + 8, y + 9, w * .45, 6, accent, 3)
    for i in range(lines):
        out += line(x + 8, y + 24 + i * 11, x + w - 8 - (i % 2) * 10, y + 24 + i * 11, GREY, 3)
    return out


def check(x, y, c=BLUE, s=1.0):
    return path(f'M{x} {y}l{6*s} {6*s}l{11*s} {-12*s}', c, 4 * s)


def cross(x, y, c=DAWN, s=7):
    return line(x - s, y - s, x + s, y + s, c, 4) + line(x + s, y - s, x - s, y + s, c, 4)


def bars(x, base, heights, w=18, gap=10, colours=None):
    return ''.join(rect(x + i * (w + gap), base - h, w, h, (colours or [BLUE] * len(heights))[i], 3) for i, h in enumerate(heights))


def axes(x, y, w, h):
    return path(f'M{x} {y}v{h}h{w}', NAVY, 3)


def arrow(x1, y1, x2, y2, c=NAVY, sw=3):
    a = math.atan2(y2 - y1, x2 - x1)
    p = [(x2 - 9 * math.cos(a + d), y2 - 9 * math.sin(a + d)) for d in (0.5, -0.5)]
    return line(x1, y1, x2, y2, c, sw) + path(f'M{p[0][0]:.0f} {p[0][1]:.0f}L{x2} {y2}L{p[1][0]:.0f} {p[1][1]:.0f}', c, sw)


def tree(rx, ry, kids, leaves=0, colours=None, top=NAVY, spread=170, gap=48):
    """A top-down tree: root, `kids` branches, each with `leaves` leaves."""
    out = ''
    xs = [rx - spread / 2 + i * spread / max(1, kids - 1) for i in range(kids)] if kids > 1 else [rx]
    out += rect(rx - 28, ry, 56, 22, top, 5)
    for i, x in enumerate(xs):
        c = (colours or [BLUE] * kids)[i]
        out += path(f'M{rx} {ry+22}v12H{x}v14', NAVY, 2) + rect(x - 24, ry + gap, 48, 20, c, 5)
        for j in range(leaves):
            lx = x - 13 + j * 26 if leaves == 2 else x
            out += path(f'M{x} {ry+gap+20}v8H{lx}v10', GREY, 2) + rect(lx - 10, ry + gap + 38, 20, 16, WHITE, 4, c)
    return out


def pie(cx, cy, r, parts):
    out, a = '', -math.pi / 2
    for frac, c in parts:
        b = a + frac * 2 * math.pi
        out += (f'<path d="M{cx} {cy}L{cx+r*math.cos(a):.1f} {cy+r*math.sin(a):.1f}A{r} {r} 0 {1 if frac > .5 else 0} 1 '
                f'{cx+r*math.cos(b):.1f} {cy+r*math.sin(b):.1f}Z" fill="{c}" stroke="{BG}" stroke-width="2"/>')
        a = b
    return out


def coin(x, y, c=DAWN):
    return circ(x, y, 13, c) + circ(x, y, 7, 'none', WHITE, 2.5)


def building(x, base, w, h, c=NAVY):
    out = rect(x, base - h, w, h, c, 3)
    for r in range(int((h - 10) // 16)):
        for k in range(int((w - 6) // 14)):
            out += rect(x + 7 + k * 14, base - h + 8 + r * 16, 7, 8, TINT, 1)
    return out


def globe(x, y, r, c=NAVY):
    return circ(x, y, r, WHITE, c, 3) + path(f'M{x-r} {y}h{2*r}M{x} {y-r}c{-r*.7} {r*.6} {-r*.7} {r*1.4} 0 {2*r}c{r*.7} {-r*.6} {r*.7} {-r*1.4} 0 {-2*r}', c, 2)


def pin(x, y, c=DAWN):
    return path(f'M{x} {y}c-8-10-12-16-12-22a12 12 0 0 1 24 0c0 6-4 12-12 22z', c, 1, c) + circ(x, y - 22, 4.5, WHITE)


def gear(x, y, r, c=BLUE):
    out = ''.join(line(x + r * .7 * math.cos(i * math.pi / 4), y + r * .7 * math.sin(i * math.pi / 4),
                       x + (r + 5) * math.cos(i * math.pi / 4), y + (r + 5) * math.sin(i * math.pi / 4), c, 8) for i in range(8))
    return out + circ(x, y, r, c) + circ(x, y, r * .4, BG)


def magnifier(x, y, r=24, c=NAVY):
    return circ(x, y, r, 'none', c, 5) + line(x + r * .72, y + r * .72, x + r * 1.55, y + r * 1.55, c, 7)


def bubble(x, y, w, h, fill=WHITE, tail='left'):
    tx = x + 14 if tail == 'left' else x + w - 14
    d = -8 if tail == 'left' else 8
    return rect(x, y, w, h, fill, 10, NAVY) + path(f'M{tx} {y+h-1}l{d} 12l{-d+(6 if tail=="left" else -6)} -12', NAVY, 2, fill)


def question(x, y, c=BLUE):
    return path(f'M{x-6} {y-8}a7 7 0 1 1 9 7c-2 1-3 2-3 5', c, 4) + circ(x, y + 11, 2.5, c)


def box_plus(x, y, w, c):
    return rect(x, y, w, 24, c, 5)


S = {}
# ---- Module 1: Introduction to Case Solving
S[1] = (person(86, 128) + person(236, 128, BLUE) + rect(66, 126, 188, 12, NAVY, 6) + line(92, 138, 92, 164) + line(228, 138, 228, 164)
        + doc(142, 84, 36, 42, DAWN, 2) + bubble(104, 30, 46, 30) + question(127, 44) + bubble(172, 18, 46, 30, DTINT, 'right') + line(184, 33, 206, 33, DAWN, 4))
S[2] = (path('M34 120C70 40 108 40 128 90S196 150 214 90S262 40 288 62', GREY, 3, dash=True)
        + ''.join(circ(x, y, 19, c) for x, y, c in [(40, 110, NAVY), (90, 58, BLUE), (142, 112, BLUE), (214, 90, BLUE), (282, 62, DAWN)])
        + question(40, 108, WHITE) + line(82, 52, 98, 52, WHITE) + line(82, 62, 94, 62, WHITE) + bars(134, 120, [10, 17, 13], 4, 3, [WHITE] * 3)
        + magnifier(212, 88, 7, WHITE) + check(274, 60, WHITE))
S[3] = (doc(64, 30, 92, 122, BLUE, 7) + person(228, 150, NAVY, 1.4) + magnifier(142, 106, 22, DAWN) + bubble(214, 22, 62, 36) + line(228, 35, 262, 35, BLUE, 4) + line(228, 46, 250, 46, GREY, 4))
S[4] = (person(70, 150) + bubble(102, 38, 84, 52) + question(144, 62) + bubble(196, 24, 56, 40, TINT, 'right') + question(224, 42, NAVY)
        + bubble(212, 90, 58, 40, DTINT, 'right') + question(241, 108, DAWN))
S[5] = (''.join(rect(x, y, 74, 54, c, 8) for x, y, c in [(84, 32, NAVY), (162, 32, BLUE), (84, 90, TINT), (162, 90, DAWN)])
        + check(263, 55) + check(263, 112))
S[6] = tree(160, 20, 3, 2, spread=190)
S[7] = (circ(92, 76, 30, DTINT, DAWN, 3) + path('M82 106h20M85 114h14', DAWN, 4) + path('M92 62v18m-8-10h16', DAWN, 3)
        + arrow(130, 80, 168, 80) + magnifier(204, 76, 24) + arrow(204, 122, 204, 138) + check(236, 140) + path('M180 150c-60 20-110 0-110-24', GREY, 3, dash=True))
S[8] = (axes(76, 24, 190, 128) + line(171, 28, 171, 152, GREY, 2, True) + line(80, 90, 262, 90, GREY, 2, True)
        + circ(216, 52, 20, DAWN) + circ(122, 62, 12, BLUE) + circ(222, 122, 10, BLUE) + circ(118, 124, 7, GREY) + path('M209 52l5 6l10-11', WHITE, 3.5))
# ---- Module 2: Quantitative skills and data
S[9] = (rect(100, 18, 120, 144, NAVY, 12) + rect(112, 30, 96, 34, TINT, 6) + line(160, 47, 196, 47, NAVY, 5)
        + ''.join(rect(112 + c * 34, 74 + r * 28, 28, 20, DAWN if c == 2 else WHITE, 5) for r in range(3) for c in range(3))
        + path('M252 48l-14 26h14l-8 26', DAWN, 5))
S[10] = (pie(106, 90, 52, [(.25, DAWN), (.75, TINT)]) + axes(184, 38, 100, 104) + bars(194, 140, [34, 56, 84], 20, 12, [TINT, BLUE, NAVY]) + arrow(190, 86, 276, 40, DAWN))
S[11] = (path('M160 66v80M130 150h60', NAVY, 5) + line(70, 80, 250, 54, NAVY, 5) + circ(160, 66, 7, DAWN)
         + rect(52, 82, 36, 42, BLUE, 4) + rect(228, 40, 44, 14, TINT, 3) + rect(232, 24, 36, 16, TINT, 3) + line(70, 80, 70, 84) + circ(70, 140, 3, GREY))
S[12] = (rect(60, 22, 204, 136, WHITE, 10, NAVY) + axes(80, 40, 164, 100) + path('M88 124L120 104L150 112L184 76L214 84L238 52', BLUE, 4)
         + circ(184, 76, 6, DAWN) + magnifier(222, 62, 24, DAWN))
S[13] = (axes(56, 52, 86, 90) + bars(66, 140, [26, 44, 70], 16, 8, [TINT, TINT, BLUE]) + arrow(156, 96, 190, 96)
         + circ(236, 74, 32, DAWN) + path('M226 106h20M229 115h14', NAVY, 4) + path('M226 76l8 8l14-17', WHITE, 5))
S[14] = (path('M84 28h160l-44 56H128z', NAVY, 1, NAVY) + path('M132 90h64l-18 32h-28z', BLUE, 1, BLUE) + rect(148, 128, 32, 26, DAWN, 4)
         + ''.join(circ(112 + i * 26, 44, 6, TINT) for i in range(5)) + arrow(262, 34, 262, 146, GREY))
S[15] = (''.join(rect(70 + c * 38 + (3 - r) * 0, 130 - r * 34, 32, 28, [NAVY, BLUE, DAWN][r], 4) for r, n in enumerate([5, 3, 1]) for c in range(n))
         + arrow(276, 150, 276, 40, GREY) + person(224, 74, NAVY, .8))
S[16] = (magnifier(128, 80, 40) + path('M112 80l12 12l22-26', BLUE, 6) + path('M214 142a46 46 0 0 1 80 0', NAVY, 8) + line(254, 140, 276, 106, DAWN, 5) + circ(254, 140, 7, NAVY))
# ---- Module 3: Profitability and business economics
S[17] = (path('M122 44h76l-6-22h-64z', DAWN, 1, DAWN) + ''.join(circ(129 + i * 12.6, 44, 6.3, DTINT) for i in range(6))
         + rect(132, 48, 56, 26, WHITE, 2, NAVY) + rect(154, 56, 12, 18, NAVY, 1)
         + path('M160 74v12H94v10M160 86h66v10', NAVY, 2.5) + rect(66, 96, 56, 22, BLUE, 5) + rect(198, 96, 56, 22, NAVY, 5)
         + path('M94 118v10H76v8M94 128h18v8M226 118v10h-18v8M226 128h18v8', GREY, 2)
         + coin(76, 150, BLUE) + coin(112, 150, BLUE) + coin(208, 150, NAVY) + coin(244, 150, NAVY))
S[18] = (rect(46, 46, 66, 88, WHITE, 8, NAVY) + coin(79, 90) + rect(127, 46, 66, 88, WHITE, 8, NAVY) + ''.join(rect(139 + c * 15, 70 + r * 15, 11, 11, BLUE, 2) for r in range(3) for c in range(3))
         + rect(208, 46, 66, 88, WHITE, 8, NAVY) + pie(241, 90, 23, [(.5, NAVY), (.3, BLUE), (.2, DAWN)]) + path('M115 90h9M196 90h9', NAVY, 3))
S[19] = (axes(80, 26, 190, 122) + rect(83, 112, 184, 33, NAVY, 0) + path('M83 112L267 44V112Z', BLUE, 1, BLUE) + line(83, 112, 267, 44, DAWN, 4)
         + line(83, 112, 267, 112, WHITE, 2, True))
S[20] = (axes(74, 24, 200, 130) + line(78, 118, 266, 96, NAVY, 4) + line(78, 150, 266, 40, BLUE, 5) + line(188, 96, 188, 154, GREY, 2, True)
         + circ(188, 105, 9, DAWN, WHITE, 3))
S[21] = (axes(60, 28, 222, 124) + rect(76, 52, 30, 100, NAVY, 3) + rect(118, 52, 30, 26, DAWN, 3) + rect(160, 78, 30, 34, DAWN, 3)
         + rect(202, 100, 30, 12, BLUE, 3) + rect(244, 100, 30, 52, NAVY, 3) + path('M106 52h12M148 78h12M190 112h12M232 100h12', GREY, 2))
S[22] = (path('M66 150h46v-30h46V90h46V60h50', NAVY, 5) + arrow(82, 112, 228, 28, DAWN, 5) + coin(246, 36) + check(130, 62) + check(176, 40))
# ---- Module 4: Main case types
S[23] = (globe(98, 88, 48) + arrow(128, 66, 206, 50, DAWN, 4) + rect(214, 44, 54, 108, WHITE, 4, NAVY) + path('M214 44l34 14v80l-34 14z', BLUE, 1, BLUE) + circ(240, 98, 3.5, WHITE) + pin(238, 36))
S[24] = (circ(130, 88, 62, TINT) + circ(130, 88, 42, WHITE) + circ(130, 88, 21, BLUE) + circ(130, 88, 6, DAWN)
         + path('M214 62l8 8l14-17M214 102l8 8l14-17', BLUE, 4) + cross(224, 142, DAWN, 6) + line(246, 66, 284, 66, GREY, 4) + line(246, 106, 276, 106, GREY, 4) + line(246, 142, 270, 142, GREY, 4))
S[25] = (rect(42, 70, 52, 48, NAVY, 8) + arrow(100, 94, 130, 48, GREY) + arrow(100, 94, 130, 94, GREY) + arrow(100, 94, 130, 140, GREY)
         + rect(138, 34, 50, 28, BLUE) + rect(138, 80, 50, 28, DAWN) + rect(138, 126, 50, 28, BLUE)
         + arrow(194, 48, 230, 82, GREY) + arrow(194, 94, 230, 94, GREY) + arrow(194, 140, 230, 108, GREY) + person(264, 112))
S[26] = (path('M160 152V84', NAVY, 6) + path('M160 120c-32 0-52-14-56-42c30-2 52 12 56 42z', BLUE, 1, BLUE) + path('M160 100c30 0 50-16 54-46c-30 0-50 16-54 46z', DAWN, 1, DAWN)
         + path('M160 86c-8-24-2-46 18-60c12 22 6 44-18 60z', NAVY, 1, NAVY) + line(116, 154, 204, 154, NAVY, 5))
S[27] = (path('M84 42h62l56 56a8 8 0 0 1 0 12l-46 46a8 8 0 0 1-12 0L84 96z', NAVY, 1, NAVY) + circ(108, 66, 9, BG) + coin(150, 108)
         + axes(226, 40, 60, 100) + path('M230 62c24 4 36 40 52 70', BLUE, 4) + circ(250, 80, 6, DAWN))
S[28] = (path('M160 20c28 18 34 54 22 96h-44c-12-42-6-78 22-96z', NAVY, 1, NAVY) + circ(160, 66, 13, TINT, BLUE, 4) + path('M138 96l-24 28v12l28-14M182 96l24 28v12l-28-14', BLUE, 1, BLUE)
         + path('M148 122c0 18 6 28 12 36c6-8 12-18 12-36z', DAWN, 1, DAWN) + circ(82, 56, 4, DAWN) + circ(236, 42, 5, BLUE) + circ(250, 96, 3, NAVY))
S[29] = (rect(34, 80, 46, 36, BLUE, 6) + arrow(84, 98, 108, 98) + rect(112, 80, 46, 36, BLUE, 6) + arrow(162, 98, 180, 98)
         + path('M184 84l20 10v8l-20 10z', DAWN, 3, DTINT) + arrow(208, 98, 226, 98) + rect(232, 80, 46, 36, BLUE, 6) + gear(194, 46, 17, NAVY))
S[30] = (building(66, 150, 52, 66) + building(122, 150, 52, 96, BLUE) + rect(178, 42, 52, 108, 'none', 3, DAWN, 3, True) + arrow(256, 120, 256, 50, DAWN, 5) + line(54, 152, 276, 152))
S[31] = (circ(130, 88, 50, NAVY) + f'<circle cx="190" cy="88" r="50" fill="{BLUE}" fill-opacity=".78"/>' + arrow(46, 88, 76, 88, DAWN, 4) + arrow(274, 88, 244, 88, DAWN, 4) + check(151, 88, WHITE, 1.2))
S[32] = (rect(62, 60, 52, 52, NAVY, 8) + path('M130 86h20M140 76v20', DAWN, 5) + rect(166, 60, 52, 52, BLUE, 8) + path('M232 80h18M232 92h18', NAVY, 4)
         + coin(276, 70) + coin(276, 98) + coin(276, 126) + path('M62 132h156', GREY, 3, dash=True))
S[33] = (rect(46, 76, 28, 28, NAVY, 3) + line(74, 90, 136, 46) + line(74, 90, 136, 134) + circ(146, 44, 11, BLUE) + circ(146, 136, 11, BLUE)
         + line(156, 40, 230, 22, GREY) + line(156, 48, 230, 66, GREY) + line(156, 132, 230, 112, GREY) + line(156, 140, 230, 156, GREY)
         + rect(234, 12, 44, 20, TINT) + rect(234, 56, 44, 20, TINT) + rect(234, 102, 44, 20, DAWN) + rect(234, 146, 44, 20, TINT))
S[34] = (path('M80 42h18v-8h24v8h18l-6 30h-48z', NAVY, 1, NAVY) + line(110, 72, 110, 118, NAVY, 6) + rect(84, 118, 52, 14, NAVY, 3)
         + path('M200 62h14v-8h20v8h14l-5 24h-38z', DAWN, 1, DAWN) + line(224, 86, 224, 118, DAWN, 6) + rect(200, 118, 48, 14, DAWN, 3)
         + arrow(178, 40, 150, 40, DAWN) + arrow(150, 56, 178, 56, NAVY) + line(66, 146, 266, 146, GREY))
S[35] = (path('M90 68l70-40l70 40z', NAVY, 1, NAVY) + ''.join(rect(100 + i * 34, 76, 14, 58, BLUE, 3) for i in range(4)) + rect(86, 138, 148, 14, NAVY, 3)
         + path('M268 70c-10-12-26 2-14 14l14 12l14-12c12-12-4-26-14-14z', DAWN, 1, DAWN) + person(52, 150, BLUE, .8))
# ---- Module 5: Judgment and communication
S[36] = (circ(160, 90, 24, DAWN) + path('M150 90h20M160 80v20', WHITE, 4)
         + ''.join(line(160 + 26 * dx, 90 + 26 * dy, 160 + 62 * dx, 90 + 62 * dy, NAVY, 2) for dx, dy in [(-1, -.55), (1, -.55), (-1, .55), (1, .55)])
         + ''.join(rect(x, y, 52, 32, c, 5) + line(x + 10, y + 16, x + 40, y + 16, WHITE, 3) for x, y, c in [(58, 28, NAVY), (210, 28, BLUE), (96, 134, BLUE), (214, 124, NAVY)]))
S[37] = (path('M160 36v112M124 152h72', NAVY, 5) + line(76, 50, 244, 50, NAVY, 5) + path('M76 50l-28 52h56zM244 50l-28 52h56z', NAVY, 2)
         + path('M46 102a30 16 0 0 0 60 0z', BLUE, 1, BLUE) + path('M214 102a30 16 0 0 0 60 0z', DAWN, 1, DAWN) + coin(76, 88) + circ(244, 88, 13, NAVY) + path('M244 82v7h6', WHITE, 2.5))
S[38] = (doc(48, 24, 46, 54, BLUE, 3) + doc(48, 96, 46, 54, BLUE, 3) + doc(104, 60, 46, 54, BLUE, 3)
         + path('M102 40C150 40 160 88 196 88M102 128C150 128 160 88 196 88M154 88h42', GREY, 3) + rect(200, 58, 78, 60, NAVY, 10) + circ(218, 88, 7, DAWN) + line(232, 80, 264, 80, WHITE, 4) + line(232, 96, 256, 96, WHITE, 4))
S[39] = (rect(92, 22, 150, 92, WHITE, 8, NAVY) + circ(114, 46, 9, DAWN) + line(132, 46, 222, 46, NAVY, 5) + line(132, 68, 212, 68, GREY, 4) + line(132, 82, 220, 82, GREY, 4) + line(132, 96, 196, 96, GREY, 4)
         + person(268, 160, NAVY, 1.1) + ''.join(circ(112 + i * 38, 144, 11, BLUE) for i in range(3)))
S[40] = (path('M160 26l82 130H78z', DAWN, 1, DAWN) + line(160, 70, 160, 112, WHITE, 9) + circ(160, 133, 6, WHITE)
         + cross(58, 54, NAVY) + cross(266, 62, NAVY) + cross(44, 104, GREY, 5))
# ---- Module 6: Complete walkthroughs
def folder(inner):
    return (path('M58 42h64l14 16h124a8 8 0 0 1 8 8v82a8 8 0 0 1-8 8H66a8 8 0 0 1-8-8z', NAVY, 1, NAVY)
            + rect(68, 70, 180, 76, WHITE, 6) + inner + circ(268, 42, 18, DAWN) + check(260, 42, WHITE, .9))


S[41] = folder(axes(92, 82, 130, 52) + path('M98 92l30 8l28 12l30-2l30 18', DAWN, 4) + coin(208, 94, BLUE))
S[42] = folder(person(100, 134, NAVY, .8) + person(138, 134, BLUE, .8) + person(176, 134, NAVY, .8) + pie(220, 108, 24, [(.35, DAWN), (.65, TINT)]))
S[43] = folder(globe(120, 108, 28) + arrow(154, 108, 196, 108, DAWN, 4) + pin(220, 124))
S[44] = folder(circ(138, 108, 28, NAVY) + f'<circle cx="176" cy="108" r="28" fill="{BLUE}" fill-opacity=".75"/>' + arrow(86, 108, 104, 108, DAWN) + arrow(230, 108, 212, 108, DAWN))
S[45] = folder(gear(112, 100, 15, NAVY) + gear(148, 122, 11, BLUE) + path('M174 94h22v18h24v18h18', DAWN, 4) + circ(174, 94, 5, NAVY) + circ(238, 130, 5, NAVY))


def build():
    os.makedirs(OUT, exist_ok=True)
    for n in range(1, 46):
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="320" height="180">'
               f'<rect width="320" height="180" fill="{BG}"/>{S[n]}</svg>\n')
        with open(os.path.join(OUT, f'wv-{n:02d}.svg'), 'w', encoding='utf-8') as f:
            f.write(svg)
    return len(S)


if __name__ == '__main__':
    print('Drew', build(), 'illustrations')

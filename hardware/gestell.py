#!/usr/bin/env python3
"""Holo Stage – iPhone prototype stand ("Gestell"), parametric cut files.

The iPhone lies screen up in a slide-in pocket. Its rear camera looks down at the
table through the open bottom of the pocket. The 4-sided Pepper's ghost pyramid
(small end on the screen) is held by two slotted plates: the X plate just above
the display and the top plate at the height of the wide edges. Everything
structural sits on the diagonals, so all four viewing sides stay free.

    python3 gestell.py            # writes out/*.svg, out/*.dxf
Needs: pip install shapely

Coordinates: mm, plan view, origin = centre of the display (= centre of the
stage), +y = top end of the phone (Dynamic Island / camera end).
"""
import math
import os

from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

# ---------------------------------------------------------------- measure these
CASE_L = 150.5       # phone in case: outer length (mm)
CASE_W = 75.0        # phone in case: outer width
CASE_T = 10.5        # phone in case: thickness from case back to case front lip
CASE_R = 10.0        # phone in case: corner radius (plan view)
LIP = 0.8            # how far the case's front lip stands above the display glass
SCREEN_SHORT = 65.1  # short side of the lit picture (iPhone 15 Pro: 1179 px / 460 ppi)
TILE = 1 / 3         # app: Pyramid > Tile size
HOLE = 1 / 3         # app: Pyramid > Center hole
STAGE_DY = 0.0       # stage centre minus phone centre along the phone (+ = towards the camera end).
                     # Check with the app's "Show alignment guides" before cutting (status bar offset).

SHEET_T = 3.0        # plywood (Multiplex) thickness
PS_T = 2.0           # polystyrene thickness
DOWEL = 8.0          # round sticks

# ---------------------------------------------------------------- fits
FIT = 0.5            # pocket clearance per side
HOLE_FIT = 8.1       # dowel sockets (glue or snug)
HOLE_TIGHT = 7.9     # friction layers in the leg connectors (holds the height)
HOLE_SLIDE = 8.4     # top plate: lifts off easily
CHANNEL = 8.2        # horizontal dowel channels
SLOT_CLEAR = 0.15    # extra width per side of every PS slot
FACE_CLEAR = 0.2     # PS face notch clearance to the plywood bridges
KERF = 0.0           # laser kerf (e.g. 0.15): outlines grow, holes shrink by KERF/2
LEDGE = 4.5          # the phone's back rests on ledges this wide
BR_BOTTOM = 7.0      # bridge width on the X plate diagonals
BR_TOP = 4.0         # bridge width on the top plate diagonals
ARM_W = 9.0          # width of the X arms over the display
GUIDE_WIDTH = 22.0   # width across each diagonal where it carries the slot jaws
CASE_CLEAR = 0.5     # clearance above the moving case lip at the lowest reflector edge
XPLATE_T = SHEET_T   # X plate thickness
SIDE_TRIM = 2.0      # PS faces: trim along the slanted edges so corners don't collide

BED = (280, 170)     # usable sheet / bed for nesting (CNC 3018: 300 x 180 minus margin)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')

# ---------------------------------------------------------------- derived geometry
S2 = math.sqrt(2)
b = SCREEN_SHORT * HOLE                                # narrow edge (on the screen)
T = min(SCREEN_SHORT * TILE, (SCREEN_SHORT - b) / 2)  # pyramid height = tile size
HW = PS_T / S2                                         # horizontal half-width of a 45° sheet: (t/2)/sin45
TILT = PS_T / 2 / S2                                   # vertical spread of the sheet around its mid-plane
n_rings = math.ceil((CASE_T + 0.4) / SHEET_T)
glass_z = CASE_T - LIP                                 # glass height above the ledges
gap = n_rings * SHEET_T - glass_z                      # X plate underside above the glass
assert n_rings >= 3, 'case too thin for the 9 mm dowel channels'
assert gap - LIP >= 0.3, 'insufficient clearance above the case lip'

pw = CASE_W / 2 + FIT
pl = CASE_L / 2 + FIT
P = math.ceil(pw + 1.5 + 3 + HOLE_FIT / 2)                # post positions (±P, ±P)
HX = P + HOLE_FIT / 2 + 5                              # head half-width
Y_TOP, Y_BOT = pl + 10, -pl                            # head: closed top end, open bottom end
POST_LEN = glass_z + T + SHEET_T                       # posts stand on the bottom plate


def rrect(x0, y0, x1, y1, r):
    return box(x0 + r, y0 + r, x1 - r, y1 - r).buffer(r, quad_segs=16) if r > 0 else box(x0, y0, x1, y1)


def fillet(g, concave=2.0, convex=2.0):
    g = g.buffer(concave, quad_segs=12).buffer(-concave, quad_segs=12)
    return g.buffer(-convex, quad_segs=12).buffer(convex, quad_segs=12)


def circle(x, y, d):
    return Point(x, y).buffer(d / 2, quad_segs=24)


def strip(p, q, w):
    return LineString([p, q]).buffer(w / 2, cap_style='flat')


def rot(g, k):
    return affinity.rotate(g, 90 * k, origin=(0, 0))


def band(r_in, r_out):
    """Square ring between r_in and r_out, i.e. the 4 trapezoid slots meeting on the diagonals."""
    return box(-r_out, -r_out, r_out, r_out).difference(box(-r_in, -r_in, r_in, r_in))


def diagonals(w, L=400):
    return unary_union([strip((-L, -L), (L, L), w), strip((-L, L), (L, -L), w)])


# ---------------------------------------------------------------- head (phone pocket)
corners = [(sx * HX, y) for y in (Y_TOP, Y_BOT) for sx in (1, -1)]


def axis(c):
    return (math.copysign(1, c[0]) / S2, math.copysign(1, c[1]) / S2)


def ear(c):
    d = axis(c)
    return strip((c[0] - 8 * d[0], c[1] - 8 * d[1]), (c[0] + 24 * d[0], c[1] + 24 * d[1]), 20)


def channel(c):
    d = axis(c)
    return strip((c[0] - 4 * d[0], c[1] - 4 * d[1]), (c[0] + 40 * d[0], c[1] + 40 * d[1]), CHANNEL)


head = fillet(unary_union([rrect(-HX, Y_BOT, HX, Y_TOP, 6)] + [ear(c) for c in corners]), 3, 2)
posts = unary_union([circle(sx * P, sy * P + STAGE_DY, HOLE_FIT) for sx in (1, -1) for sy in (1, -1)])
channels = unary_union([channel(c) for c in corners]).intersection(head)

pocket = rrect(-pw, -pl, pw, pl, CASE_R + FIT)
pocket = unary_union([pocket, box(-pw, Y_BOT - 20, pw, 0)])            # open bottom end: slide in
relief = unary_union([box(sx * pw - 1.5, pl - 80, sx * pw + 1.5, pl - 18) for sx in (1, -1)])
pocket = pocket.union(relief)                                         # side buttons stay free
assert channels.distance(pocket) >= 2, 'dowel channel cuts into the pocket'

window = rrect(-pw + LEDGE, Y_BOT - 20, pw - LEDGE, pl - LEDGE, 4)     # camera looks through here
pins = unary_union([circle(c[0] + 14 * axis(c)[0], c[1] + 14 * axis(c)[1], 2.0) for c in corners])

L1 = head.difference(window).difference(pins)
ring_ch = head.difference(pocket).difference(posts).difference(channels)
ring = head.difference(pocket).difference(posts)

# Two jaws per face in each plate, cut on the diagonals. The uncut bridge
# between adjacent slots carries a shoulder of each reflector on the lower X.
def corner_guides(z, thickness, bridge):
    ri = b / 2 + z - HW - SLOT_CLEAR
    ro = b / 2 + z + thickness + HW + SLOT_CLEAR
    jaws = band(ri - 3, ro + 3).intersection(diagonals(GUIDE_WIDTH))
    # Keep the two jaws distinct on the small end, even on a phone-sized pyramid.
    tip = ri * 0.45
    jaws = jaws.difference(box(-tip, -ro-3, tip, ro+3)).difference(box(-ro-3, -tip, ro+3, tip))
    slots = band(ri, ro).difference(diagonals(bridge))
    return jaws, slots


def at_stage(g):
    return affinity.translate(g, 0, STAGE_DY)


opening = rrect(-pw + 3, Y_BOT + 3, pw - 3, pl - 3, CASE_R - 3)
# Interrupt the pocket rim as well: a continuous rim at this height would
# still obstruct horizontal rays even after removing the inner square ring.
ports = unary_union([box(-T/2, -200, T/2, 200), box(-200, -T/2, 200, T/2)])
rim = head.difference(opening).difference(at_stage(ports))
jaws, slots = corner_guides(gap, XPLATE_T, BR_BOTTOM)
xplate = rim.union(at_stage(diagonals(ARM_W).union(jaws)).intersection(head))
xplate = xplate.difference(at_stage(slots)).difference(posts)

post_ends = [(sx * P, sy * P) for sx in (-1, 1) for sy in (-1, 1)]
pads = unary_union([circle(x, y, HOLE_SLIDE + 8) for x, y in post_ends])
holes = unary_union([circle(x, y, HOLE_SLIDE) for x, y in post_ends])
jaws, slots = corner_guides(T, SHEET_T, BR_TOP)
tplate = diagonals(ARM_W, P).union(jaws).union(pads).difference(slots).difference(holes)
assert slots.distance(holes) > 2, 'top slots too close to post holes'
assert all(g.geom_type == 'Polygon' and g.is_valid for g in (xplate, tplate))
cap = circle(0, 0, 16)

# The lower narrow tongue fits through the bridge. Its two shoulders rest on
# the top of that bridge; account for the thickness in the vertical direction.
dB = TILT + HW + BR_BOTTOM / S2 + FACE_CLEAR
dT = TILT + HW + BR_TOP / S2 + FACE_CLEAR
z_low = LIP + CASE_CLEAR + TILT
z1 = gap + XPLATE_T + TILT
z2 = T - max(0, dT - SIDE_TRIM) - 0.5
zt = T + SHEET_T + TILT
seat_width = BR_BOTTOM / S2 - TILT - SIDE_TRIM
assert seat_width >= 1.5, 'insufficient shoulder bearing on lower X'
assert 0 < z_low < z1 < z2 < zt and b/2 + z_low > dB
half = [(b / 2 + z_low - dB, z_low), (b / 2 + z1 - dB, z1), (b / 2 + z1 - SIDE_TRIM, z1),
        (b / 2 + z2 - SIDE_TRIM, z2), (b / 2 + z2 - dT, z2), (b / 2 + zt - dT, zt)]
face = Polygon([(u, z * S2) for u, z in half] + [(-u, z * S2) for u, z in reversed(half)])

# ---------------------------------------------------------------- legs: connectors and feet
con_body = fillet(unary_union([circle(0, 0, 24), box(0, -10, 40, 10)]), 2, 2)
con_ch = box(HOLE_FIT / 2 + 3, -CHANNEL / 2, 50, CHANNEL / 2)
con_tight = con_body.difference(circle(0, 0, HOLE_TIGHT))
con_fit = con_body.difference(circle(0, 0, HOLE_FIT))
con_chan = con_fit.difference(con_ch)
foot_body = rrect(-22, -22, 22, 22, 8)
foot_hole = foot_body.difference(circle(0, 0, HOLE_FIT))

# ---------------------------------------------------------------- fit test strip
def fit_test():
    g = rrect(0, 0, 128, 34, 3)
    holes = [7.7, 7.8, 7.9, 8.0, 8.1, 8.2, 8.3, 8.4]
    for i, d in enumerate(holes):
        g = g.difference(circle(8 + i * 15, 24, d))
    for i, delta in enumerate([-0.7, -0.3, 0.0, 0.3]):      # PS sheet through 3 mm plate at 45°
        w = SHEET_T + PS_T * S2 + 2 * SLOT_CLEAR + delta
        g = g.difference(box(8 + i * 30, 5, 28 + i * 30, 5 + w))
    return g


# ---------------------------------------------------------------- output
def kerf(g):
    return g.buffer(KERF / 2, join_style='mitre') if KERF else g


def rings_of(g):
    polys = getattr(g, 'geoms', [g])
    for p in polys:
        yield p.exterior.coords, True
        for i in p.interiors:
            yield i.coords, False


def place(parts, gap=3):
    """Guillotine-pack (name, geom, count) onto BED-sized sheets, big parts first. Returns sheets of (name, geom)."""
    items = []
    for name, g, n in parts:
        x0, y0, x1, y1 = g.bounds
        items += [(name, affinity.translate(g, -x0, -y0), x1 - x0, y1 - y0)] * n
    items.sort(key=lambda it: -it[2] * it[3])
    sheets = []                                     # [placed, free rects]
    for name, g, w, h in items:
        done = False
        for placed, free in sheets + [(None, None)]:
            if placed is None:
                sheets.append(([], [(gap, gap, BED[0] - gap, BED[1] - gap)]))
                placed, free = sheets[-1]
            for i, (fx, fy, fw, fh) in enumerate(sorted(free, key=lambda r: r[2] * r[3])):
                for rot_, (pw_, ph_) in ((False, (w, h)), (True, (h, w))):
                    if pw_ + gap <= fw + 0.01 and ph_ + gap <= fh + 0.01:
                        gg = affinity.translate(affinity.rotate(g, 90, origin=(0, 0)), h, 0) if rot_ else g
                        placed.append((name, affinity.translate(gg, fx, fy)))
                        free.remove((fx, fy, fw, fh))
                        uw, uh = pw_ + gap, ph_ + gap
                        if fw - uw > fh - uh:   # split along the longer leftover
                            free += [(fx + uw, fy, fw - uw, fh), (fx, fy + uh, uw, fh - uh)]
                        else:
                            free += [(fx, fy + uh, fw, fh - uh), (fx + uw, fy, fw - uw, uh)]
                        done = True
                        break
                if done:
                    break
            if done:
                break
        assert done, f'{name} is larger than the bed'
    return [placed for placed, _ in sheets]


def write(fname, placed, size=BED, engrave=(), *, laser_kerf=True):
    W, H = size
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}mm" height="{H}mm" viewBox="0 0 {W} {H}">',
           f'<rect x="0" y="0" width="{W}" height="{H}" fill="none" stroke="#bbb" stroke-width="0.2" stroke-dasharray="2 2"/>']
    dxf = ['0', 'SECTION', '2', 'ENTITIES']

    def poly(coords, color, layer):
        pts = ' '.join(f'{x:.3f},{H - y:.3f}' for x, y in coords)
        out.append(f'<polygon points="{pts}" fill="none" stroke="{color}" stroke-width="0.1"/>')
        dxf.extend(['0', 'POLYLINE', '8', layer, '66', '1', '70', '1'])
        for x, y in coords[:-1]:
            dxf.extend(['0', 'VERTEX', '8', layer, '10', f'{x:.4f}', '20', f'{y:.4f}'])
        dxf.extend(['0', 'SEQEND'])

    for name, g in placed:
        for coords, outer in rings_of(kerf(g) if laser_kerf else g):
            poly(list(coords), '#000000' if outer else '#ff0000', 'OUTSIDE' if outer else 'INSIDE')
    for g in engrave:
        for coords, _ in rings_of(g):
            poly(list(coords), '#0000ff', 'ENGRAVE')
    out.append('</svg>')
    dxf.extend(['0', 'ENDSEC', '0', 'EOF'])
    with open(os.path.join(OUT, fname + '.svg'), 'w') as f:
        f.write('\n'.join(out))
    with open(os.path.join(OUT, fname + '.dxf'), 'w') as f:
        f.write('\n'.join(dxf) + '\n')


def section_svg():
    """Side section through the centre (x = 0 plane is irrelevant; we cut along y = 0)."""
    sc, W, Hh = 4, 150, 60
    z0 = 6                                             # bottom of L1 in drawing
    els = []

    def rect(x0, x1, za, zb, fill, op=1):
        els.append(f'<rect x="{(x0 + W / 2) * sc:.1f}" y="{(Hh - zb) * sc:.1f}" width="{(x1 - x0) * sc:.1f}" '
                   f'height="{(zb - za) * sc:.1f}" fill="{fill}" opacity="{op}"/>')

    zl1 = z0 + SHEET_T
    rect(-HX, -pw + LEDGE, z0, zl1, '#c9a66b'); rect(pw - LEDGE, HX, z0, zl1, '#c9a66b')
    for i in range(n_rings):
        rect(-HX, -pw, zl1 + i * SHEET_T, zl1 + (i + 1) * SHEET_T, '#d8b67a' if i % 2 else '#c9a66b')
        rect(pw, HX, zl1 + i * SHEET_T, zl1 + (i + 1) * SHEET_T, '#d8b67a' if i % 2 else '#c9a66b')
    zx = zl1 + n_rings * SHEET_T
    def cut(plate, y, z, thick):
        cross = plate.intersection(LineString([(-200, y), (200, y)]))
        for segment in getattr(cross, 'geoms', [cross]):
            rect(segment.bounds[0], segment.bounds[2], z, z + thick, '#8a6a3a')
    cut(xplate, STAGE_DY, zx, XPLATE_T)
    rect(-pw + FIT, pw - FIT, zl1, zl1 + CASE_T, '#555', 0.35)                         # phone in case
    zg = zl1 + glass_z
    rect(-SCREEN_SHORT / 2, SCREEN_SHORT / 2, zg - 0.6, zg, '#3af')                    # display
    zt0 = zg + T
    cut(tplate, 0, zt0, SHEET_T)
    for sx in (1, -1):                                                                 # posts (seen behind)
        rect(sx * P - DOWEL / 2, sx * P + DOWEL / 2, zl1, zl1 + POST_LEN, '#e8d9b5', 0.6)
        x0, x1 = sx * (b / 2 + z_low), sx * (b / 2 + zt)
        els.append(f'<line x1="{(x0 + W / 2) * sc:.1f}" y1="{(Hh - zg - z_low) * sc:.1f}" x2="{(x1 + W / 2) * sc:.1f}" '
                   f'y2="{(Hh - zg - zt) * sc:.1f}" stroke="#0a8" stroke-width="{PS_T * sc:.1f}" opacity="0.8"/>')
    els.append(f'<text x="8" y="16" font-family="sans-serif" font-size="11">Schnitt durch die Mitte, 4:1 – '
               f'Platten {SHEET_T:g} mm, PS {PS_T:g} mm, Pyramidenhöhe {T:.1f} mm über dem Glas</text>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W * sc}" height="{Hh * sc}" '
            f'viewBox="0 0 {W * sc} {Hh * sc}"><rect width="100%" height="100%" fill="#fff"/>' + ''.join(els) + '</svg>')


def iso_svg():
    """Exploded isometric view of the head, to check the idea before cutting."""
    c30, s30, ex = math.cos(math.pi / 6), 0.5, 14         # ex: extra gap between layers
    sc = 2.6

    def pr(x, y, z):
        return ((x - y) * c30, (x + y) * s30 - z)

    shapes = []                                            # (fill, opacity, [polylines])

    def layer(g, z, fill, op=1.0, t=SHEET_T):
        for zz, f in ((z, '#7a5a30'), (z + t, fill)):
            for coords, outer in rings_of(g):
                pts = [pr(x, y, zz) for x, y in coords]
                shapes.append((f if outer else '#ffffff', op if outer else 1.0, pts, outer))

    z = 0
    layer(L1, z, '#c9a66b'); z += SHEET_T + ex
    for i in range(n_rings):
        layer(ring_ch if i < 3 else ring, z, '#d8b67a' if i % 2 else '#c9a66b'); z += SHEET_T + (ex if i == n_rings - 1 else 2)
    phone_z = SHEET_T + ex
    layer(rrect(-pw + FIT, -pl + FIT, pw - FIT, pl - FIT, CASE_R), phone_z + 30, '#444', 0.5, CASE_T)
    zx = z + 45
    layer(xplate, zx, '#8a6a3a')
    zg = zx + 28
    faces3d = []
    for k in range(4):
        pts = []
        for u, v in face.exterior.coords:
            zz = v / S2
            x, y = u, b / 2 + zz
            ang = k * math.pi / 2
            xr, yr = x * math.cos(ang) - y * math.sin(ang), x * math.sin(ang) + y * math.cos(ang)
            pts.append(pr(xr, yr + STAGE_DY, zg + zz))
        faces3d.append(pts)
    for pts in faces3d:
        shapes.append(("#5fd3c0", 0.6, pts, True))
    layer(at_stage(tplate), zg + T + 62, "#8a6a3a")
    allp = [p for sh in shapes for p in sh[2]]
    x0 = min(p[0] for p in allp) - 10; y0 = min(p[1] for p in allp) - 10
    W = (max(p[0] for p in allp) - x0 + 10) * sc; H = (max(p[1] for p in allp) - y0 + 10) * sc
    els = [f'<rect width="100%" height="100%" fill="#fff"/>']
    for fill, op, pts, outer in shapes:
        d = ' '.join(f'{(x - x0) * sc:.1f},{(y - y0) * sc:.1f}' for x, y in pts)
        els.append(f'<polygon points="{d}" fill="{fill}" fill-opacity="{op}" stroke="#333" stroke-width="0.6"/>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:.0f}" height="{H:.0f}">' + ''.join(els) + '</svg>'


def main():
    os.makedirs(OUT, exist_ok=True)
    ply = [
        ('L1 Boden', L1, 1),
        ('Ring mit Kanal', ring_ch, 3),
        ('Ring', ring, n_rings - 3),
        ('Unteres X', xplate, 1),
        ('Oberes X', tplate, 1),
        ('Kappe', cap, 4),
        ('Verbinder eng', con_tight, 8),
        ('Verbinder', con_fit, 4),
        ('Verbinder Kanal', con_chan, 12),
        ('Fuss Boden', foot_body, 4),
        ('Fuss Ring', foot_hole, 12),
    ]
    ply = [p for p in ply if p[2] > 0]
    sheets = place(ply)
    for i, s in enumerate(sheets, 1):
        write(f'sperrholz-{i}', s)
    with open(os.path.join(OUT, 'teile.txt'), 'w') as f:
        for i, sh in enumerate(sheets, 1):
            names = {}
            for name, _ in sh:
                names[name] = names.get(name, 0) + 1
            f.write(f'sperrholz-{i}: ' + ', '.join(f'{n}× {k}' for k, n in names.items()) + '\n')
    faces = place([('PS Seite', face, 4)])
    for i, s in enumerate(faces, 1):
        write(f'ps-seiten-{i}', s)
    # Single nominal contour for CAM cutter compensation and a first fit trial.
    x0, y0, x1, y1 = face.bounds
    trial = affinity.translate(face, 10 - x0, 10 - y0)
    write('cnc-probescheibe', [('PS Seite', trial)], (x1-x0+20, y1-y0+20), laser_kerf=False)
    write('passungstest', [('Test', fit_test())], size=(134, 40))
    with open(os.path.join(OUT, 'explosion.svg'), 'w') as f:
        f.write(iso_svg())
    with open(os.path.join(OUT, 'schnitt.svg'), 'w') as f:
        f.write(section_svg())

    fb = face.bounds
    print(f'Pyramide: theoretisches Mittelloch {b:.1f} mm, Höhe {T:.1f} mm über dem Glas, Seite '
          f'{fb[2] - fb[0]:.1f} × {fb[3] - fb[1]:.1f} mm (mit Steckenden)')
    print(f'Kopf: {2 * HX:.0f} × {Y_TOP - Y_BOT:.0f} mm, {n_rings} Ringe, X-Platte {gap:.1f} mm über dem Glas')
    print(f'Stützen: 4 × Ø{DOWEL:g} mm, Länge {POST_LEN:.1f} mm, bei (±{P}, ±{P}) mm')
    print(f'Sperrholz: {len(sheets)} Platte(n) à {BED[0]} × {BED[1]} mm; PS: {len(faces)}')


if __name__ == '__main__':
    main()

"""Check optical paths and the continuous 45-degree slide for the configured head."""
from itertools import combinations, product
from math import radians, tan

from shapely import affinity
from shapely.geometry import LineString, MultiPoint, box
from shapely.ops import unary_union

import gestell as g


def sweep_in_slab(pair, first_shift, last_shift, bottom, top):
    """Project one swept convex portion of the thick reflector inside a plate's Z slab."""
    vertices = []
    for (w, z), side, tau, shift in product(pair, (-1, 1), (-g.TILT, g.TILT), (first_shift, last_shift)):
        vertices.append((side*w, g.b/2 + z + shift + tau, z + shift - tau))
    points = [(x, y) for x, y, z in vertices if bottom <= z <= top]
    for p, q in combinations(vertices, 2):
        for plane in (bottom, top):
            if min(p[2], q[2]) < plane < max(p[2], q[2]):
                f = (plane - p[2]) / (q[2] - p[2])
                points.append((p[0] + f*(q[0]-p[0]), p[1] + f*(q[1]-p[1])))
    return MultiPoint(points).convex_hull


def swept_face(bottom, top, start, end):
    # At a step in the contour the two neighbouring trapezoids already contain the edge.
    return unary_union([sweep_in_slab((p, q), start, end, bottom, top)
                        for p, q in zip(g.half, g.half[1:]) if q[1] > p[1]])


lower = affinity.translate(g.xplate, yoff=-g.STAGE_DY)
caps = unary_union([affinity.translate(g.cap, x, y) for x, y in g.post_ends])
posts = unary_union([g.circle(x, y, g.DOWEL) for x, y in g.post_ends])
layers = [(lower, g.gap, g.gap + g.XPLATE_T), (g.tplate, g.T, g.T + g.SHEET_T),
          (caps, g.T + g.SHEET_T, g.T + 2*g.SHEET_T), (posts, -g.glass_z, g.T + g.SHEET_T)]
for plate, bottom, top in layers:
    path = swept_face(bottom, top, 0, max(0, top - g.z_low + g.TILT) + 1)
    for side in range(4):
        assert g.rot(path, side).intersection(plate).area < 1e-7, 'obstructed insertion'
# Each face stays strictly inside its own diagonal sector, even beside installed faces.
assert min(g.b/2 + z - w - g.TILT for w, z in g.half) > 0
assert g.z_low - g.TILT >= g.LIP + g.CASE_CLEAR - 1e-8
# Attempt to slide 0.1 mm past the seat: both shoulders of every face must meet wood.
overtravel = swept_face(g.gap, g.gap + g.XPLATE_T, -0.1, -0.1)
for side in range(4):
    contact = overtravel.intersection(g.rot(lower, side))
    for limits in [(-200, 0), (0, 200)]:
        assert contact.intersection(box(limits[0], -200, limits[1], 200)).area > 0.01

# Meridional ray trace. At 45 degrees the virtual pixel lies at (a,h).
a = g.b/2
for side in range(4):
    wood = []
    for plate, bottom, top in layers:
        radial = g.rot(plate, side).intersection(LineString([(0, 0), (180, 0)]))
        for segment in getattr(radial, 'geoms', [radial]):
            if not segment.is_empty:
                wood.append(box(segment.bounds[0], bottom, segment.bounds[2], top))
    for h, angle in [(4, 0), (8.5, 0), (15, 0), (g.T/2, 15)]:
        m = tan(radians(angle))
        z = h/(1-m)
        assert g.z_low < z < g.zt
        ray = LineString([(a+h, 0), (a+z, z), (180, h+(180-a)*m)])
        assert ray.disjoint(unary_union(wood)), 'obstructed light path'
print('OK: insertion, eight shoulder stops, case clearance and four light paths on all sides.')

# Finds the curtain's 60x26 LED grid in the all-white frame (step 00).
# Bright blobs -> centroids; a homography from the four corner LEDs gives a first guess for every
# grid point, then each snaps to the nearest blob. Writes grid.json: [[x, y] * 60] * 26 (row-major).
import json
import sys

import cv2
import numpy as np

W, H = 60, 26
img = cv2.imread("frames/step00.png")
gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
_, mask = cv2.threshold(gray, 235, 255, cv2.THRESH_BINARY)
n, labels, stats, cents = cv2.connectedComponentsWithStats(mask)
keep = (stats[:, cv2.CC_STAT_AREA] >= 6) & (stats[:, cv2.CC_STAT_AREA] <= 400)
pts = cents[1:][keep[1:]]
print("blobs", len(pts))

# Corner LEDs, picked from the frame by eye and snapped to the nearest blob.
corners_guess = {
    (0, 0): (205, 165),
    (W - 1, 0): (1785, 200),
    (0, H - 1): (185, 858),
    (W - 1, H - 1): (1805, 877),
}
if len(sys.argv) > 1:
    corners_guess = json.loads(sys.argv[1])


def snap(p, r=25):
    d = np.hypot(pts[:, 0] - p[0], pts[:, 1] - p[1])
    i = d.argmin()
    return pts[i] if d[i] < r else np.array(p, float)


src = np.float32([[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]])
dst = np.float32([snap(corners_guess[k]) for k in [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)]])
print("corners", dst.tolist())
Hm = cv2.getPerspectiveTransform(src, dst)

grid = np.zeros((H, W, 2))
snapped = 0
for y in range(H):
    for x in range(W):
        g = cv2.perspectiveTransform(np.float32([[[x, y]]]), Hm)[0, 0]
        grid[y, x] = g
# Second pass: snap to blobs, then smooth each point toward its neighbours' snapped offsets, so a
# glow blob doesn't pull a single point away.
off = np.zeros_like(grid)
ok = np.zeros((H, W), bool)
for y in range(H):
    for x in range(W):
        s = snap(grid[y, x], r=11)
        d = np.hypot(*(s - grid[y, x]))
        if 0 < d < 11:
            off[y, x] = s - grid[y, x]
            ok[y, x] = True
snapped = ok.sum()
final = grid.copy()
for y in range(H):
    for x in range(W):
        ys, xs = slice(max(0, y - 2), y + 3), slice(max(0, x - 2), x + 3)
        o = off[ys, xs][ok[ys, xs]]
        if len(o):
            med = np.median(o, axis=0)
            if ok[y, x] and np.hypot(*(off[y, x] - med)) < 5:
                final[y, x] = grid[y, x] + off[y, x]
            else:
                final[y, x] = grid[y, x] + med
print("snapped", snapped, "of", W * H)
json.dump(final.round(1).tolist(), open("grid.json", "w"))

vis = img.copy()
for y in range(H):
    for x in range(W):
        cx, cy = final[y, x]
        cv2.circle(vis, (int(cx), int(cy)), 4, (0, 0, 255) if ok[y, x] else (255, 0, 255), 1)
cv2.imwrite("grid-check.jpg", vis)

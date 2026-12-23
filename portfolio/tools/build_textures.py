"""Generates the seamless surface textures. usage: build_textures.py OUT_FOLDER (needs numpy, scipy, Pillow)"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

N, OUT = 1024, sys.argv[1]
rng = np.random.default_rng(11)
yy, xx = np.mgrid[0:N, 0:N] / N


def cloud(power, lo=1):  # seamless fractal noise, 0..1
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N))
    amp = np.where(f >= lo, 1 / np.maximum(f, 1) ** power, 0)
    a = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N))) * amp).real
    return (a - a.min()) / np.ptp(a)


def cracks(count, warp, stretch=1):  # distance to the borders between random cells
    p = rng.random((count, 2))
    q = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]) * [1, stretch]
    u, v = xx + warp * (cloud(1.9, 2) - .5), yy + warp * (cloud(1.9, 2) - .5)
    d, _ = cKDTree(q).query(np.stack([u.ravel(), v.ravel() * stretch], 1), k=2)
    return ((d[:, 1] - d[:, 0]) * np.sqrt(count / stretch)).reshape(N, N)


def save_normal(h, strength, name):
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    Image.fromarray(np.uint8(n * 127 + 128)).save(f'{OUT}/{name}.webp', quality=88, method=6)


soft = lambda d, w: 1 - np.exp(-(d / w) ** 2)
# Wrinkled hide (no longer used on the page; kept because it advances the random numbers the concrete depends on)
hide = .55 * soft(cracks(70, .16, .45), .16) + .32 * soft(cracks(900, .05, .7), .22) + .16 * soft(cracks(6500, .02), .35) + .10 * cloud(1.4, 30)
save_normal(gaussian_filter(hide, .8, mode='wrap'), 7, 'hide-normal')

# Cast concrete: broad stains, fine grain, pin holes. Red = colour, green = roughness
stain, grain = cloud(1.75), cloud(.6, 60)
holes = np.zeros((N, N))
for x, y, r in zip(rng.integers(0, N, 420), rng.integers(0, N, 420), rng.gamma(2, .8, 420) + .6):
    k = int(r * 3 + 3); g = np.mgrid[-k:k + 1, -k:k + 1]
    holes[(y + g[0]) % N, (x + g[1]) % N] = np.maximum(holes[(y + g[0]) % N, (x + g[1]) % N], np.clip(r + .7 - np.hypot(*g), 0, 1))
tone = np.clip(.80 + .26 * (stain - .5) + .10 * (grain - .5) - .30 * holes, 0, 1)
rough = np.clip(.62 + .5 * (cloud(1.6, 3) - .5) + .12 * (grain - .5) + .3 * holes, 0, 1)
Image.fromarray(np.uint8(np.stack([tone, rough, tone], -1) * 255)).save(f'{OUT}/concrete.webp', quality=84, method=6)
save_normal(gaussian_filter(.10 * grain + .5 * stain - .5 * holes, .7, mode='wrap'), 3.2, 'concrete-normal')


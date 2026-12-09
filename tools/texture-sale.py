#!/usr/bin/env python3
"""Texture delle sale (dicembre 2026): tutte procedurali, generate qui da rumore filtrato, senza foto né file esterni.
Ogni texture è ripetibile senza giunte (rumore periodico via FFT). Uscita: images/sale/*.webp.
Uso: python3 tools/texture-sale.py   (numpy + Pillow). Il seme è fisso: lo stesso comando ridà gli stessi file.
Vedi CREDITI-TEXTURE.md."""
import numpy as np
from PIL import Image
import os

OUT = os.path.join(os.path.dirname(__file__), '..', 'images', 'sale')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(20261208)


def rumore(n, f0, f1=None, pend=1.0, ani=(1.0, 1.0)):
    """Rumore periodico n×n con energia tra le frequenze f0 e f1 (cicli per lato); pend = pendenza dello spettro."""
    fx = np.fft.fftfreq(n)[None, :] * n * ani[0]
    fy = np.fft.fftfreq(n)[:, None] * n * ani[1]
    f = np.sqrt(fx ** 2 + fy ** 2) + 1e-6
    amp = f ** (-pend)
    amp[f < f0] = 0
    if f1: amp *= np.exp(-(f / f1) ** 2)
    z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * amp).real
    z -= z.mean(); z /= (z.std() + 1e-9)
    return z


def normale(h, forza):
    """Normal map (spazio tangente, convenzione OpenGL) da una mappa di altezza periodica."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * forza
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * forza
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def salva(nome, rgb, q=88, lato=None):
    a = np.clip(rgb * 255 + 0.5, 0, 255).astype(np.uint8)
    im = Image.fromarray(a if a.ndim == 3 else a, 'RGB' if a.ndim == 3 else 'L').convert('RGB')
    if lato and im.width != lato: im = im.resize((lato, lato), Image.LANCZOS)
    p = os.path.join(OUT, nome)
    im.save(p, 'WEBP', quality=q, method=6)
    print(f'{nome:28s} {im.width}×{im.height} {os.path.getsize(p):7d} byte')


def colore(hexa):
    return np.array([int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)])


# ---------- intonaco: bianco caldo, macchie larghissime e una buccia d'arancia fine ----------
N = 512
macchie = rumore(N, 1, 6, 1.2)
buccia = rumore(N, 40, 160, 0.4)
spatola = rumore(N, 2, 14, 1.0, ani=(0.35, 1.0))
v = 1 + 0.005 * macchie + 0.0025 * spatola + 0.003 * buccia
salva('intonaco-colore.webp', np.clip(v[..., None] * np.ones(3), 0, 1), q=90)
salva('intonaco-normale.webp', normale(0.55 * buccia + 1.6 * spatola * 0.15 + 0.4 * rumore(N, 120, 240, 0.2), 0.9), q=80, lato=256)

# ---------- resina cementizia: nuvole di spatola, granelli, graffi sottili; ruvidezza variabile ----------
N = 1024
nuvole = rumore(N, 1, 10, 1.4)
spatolate = rumore(N, 3, 30, 1.0, ani=(1.0, 0.45))
grana = rumore(N, 200, 480, 0.1)
punti = (rng.random((N, N)) > 0.9985).astype(float)
punti = np.maximum(punti, np.roll(punti, 1, 0) * 0.5)
graffi = np.zeros((N, N))
for _ in range(70):
    x, y = rng.random(2) * N; ang = rng.random() * np.pi; L = 40 + rng.random() * 220
    t = np.linspace(0, L, int(L * 2))
    xs = ((x + np.cos(ang) * t) % N).astype(int); ys = ((y + np.sin(ang) * t + 6 * np.sin(t / 37)) % N).astype(int)
    graffi[ys, xs] = np.maximum(graffi[ys, xs], 0.4 + 0.6 * rng.random())
base = colore('#dcd8d0')
lum = 1 + 0.016 * nuvole + 0.010 * spatolate + 0.010 * grana - 0.08 * punti + 0.015 * graffi
tinta = 1 + 0.006 * rumore(N, 2, 8, 1.0)[..., None] * np.array([1.0, 0.2, -0.8])
resina = np.clip(base * lum[..., None] * tinta, 0, 1)
salva('resina-colore.webp', resina, q=86)
salva('resina-colore-512.webp', resina, q=86, lato=512)
rugo = np.clip(0.42 + 0.03 * nuvole + 0.02 * spatolate + 0.03 * grana + 0.12 * graffi, 0.2, 0.75)
salva('resina-ruvidezza.webp', np.repeat(rugo[..., None], 3, -1), q=82, lato=512)
salva('resina-normale.webp', normale(0.25 * spatolate + 0.08 * grana - 0.6 * graffi, 1.2), q=84, lato=512)

# ---------- frassino tinto rovere: venatura lunga, raggi, pori ----------
N = 512
u = np.linspace(0, 1, N, endpoint=False)
X, Y = np.meshgrid(u, u)
deriva = 0.03 * np.sin(2 * np.pi * (Y + 0.15 * rumore(N, 1, 2, 2.0))) + 0.012 * rumore(N, 1, 3, 2.0)
anelli = np.sin((X + deriva) * 2 * np.pi * 11 + 0.8 * rumore(N, 2, 6, 1.5))
anelli = np.sign(anelli) * np.abs(anelli) ** 0.6
pori = rumore(N, 60, 220, 0.2, ani=(1.0, 0.08))
legno = np.clip(colore('#b49b78') * (1 + 0.09 * anelli + 0.05 * pori + 0.04 * rumore(N, 1, 6, 1.0))[..., None], 0, 1)
salva('legno-colore.webp', legno, q=88)
salva('legno-normale.webp', normale(0.4 * anelli + 0.6 * pori, 1.0), q=80, lato=256)

# ---------- marmo Calacatta: fondo bianco caldo, vene grigie e qualche vena dorata ----------
N = 512
campo = rumore(N, 1, 4, 1.8) + 0.25 * rumore(N, 4, 24, 1.0)
vena = np.exp(-np.abs(np.sin((X * 0.9 + Y * 0.45 + 0.07 * campo) * np.pi * 2)) * 7) * (0.6 + 0.4 * np.tanh(rumore(N, 1, 4, 1.5)))
vena2 = np.exp(-np.abs(np.sin((X * -0.35 + Y * 0.95 + 0.05 * campo) * np.pi * 4)) * 40)
fondo = 1 + 0.015 * rumore(N, 2, 30, 1.0)
marmo = colore('#f3f1ec') * fondo[..., None] - (0.26 * vena + 0.12 * vena2)[..., None] * np.array([0.9, 0.92, 1.0]) + (0.05 * vena2)[..., None] * np.array([0.6, 0.35, -0.2]) * 0.4
salva('marmo-colore.webp', np.clip(marmo, 0, 1), q=88)

# ---------- pelle e tessuto: solo rilievo ----------
N = 256
pelle = rumore(N, 18, 60, 0.6)
pelle = -np.abs(pelle) + 0.3 * rumore(N, 50, 120, 0.3)
salva('pelle-normale.webp', normale(pelle, 1.6), q=84)
u = np.arange(N)
X, Y = np.meshgrid(u, u)
trama = np.sin(X / N * 2 * np.pi * 48) * np.sign(np.sin(Y / N * 2 * np.pi * 48)) + np.sin(Y / N * 2 * np.pi * 48) * np.sign(np.sin(X / N * 2 * np.pi * 48 + np.pi / 2))
salva('tessuto-normale.webp', normale(0.5 * trama + 0.5 * rumore(N, 30, 120, 0.4), 0.8), q=84)

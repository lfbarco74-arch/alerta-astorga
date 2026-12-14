"""Gera as imagens de compartilhamento e de ícone a partir do mascote (docs/img/quero-quero.svg).

Saídas (em docs/img/):
  - capa.png            1200x630, prévia do link no WhatsApp, Instagram, Facebook e X (og:image)
  - icone-180.png       ícone da tela inicial no iPhone (apple-touch-icon)
  - icone-192.png       ícone do app (manifest)
  - icone-512.png       ícone do app (manifest, tela de abertura no Android)
  - icone-maskable-512.png  ícone recortável do Android (mascote dentro da área segura)

Uso: python ferramentas/gerar_imagens.py   (precisa do rsvg-convert instalado)
"""
import re
import subprocess
import tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
IMG = RAIZ / "docs" / "img"
MASCOTE = (IMG / "quero-quero.svg").read_text(encoding="utf-8")
MIOLO = re.sub(r"^.*?<svg[^>]*>|</svg>\s*$", "", MASCOTE, flags=re.S)  # só os desenhos, sem a tag <svg>

FONTE = "Inter, DejaVu Sans, sans-serif"


def mascote(x, y, tam):
    return f'<svg x="{x}" y="{y}" width="{tam}" height="{tam}" viewBox="0 0 200 200">{MIOLO}</svg>'


def capa():
    # pontos de relato espalhados ao fundo (verde = sem disparo, amarelo/laranja/vermelho = potencial)
    pontos = [(735, 120, "#2f8f5b"), (812, 470, "#d9a400"), (1080, 120, "#e06a12"), (1120, 520, "#2f8f5b"),
              (700, 540, "#c62828"), (1150, 300, "#d9a400"), (705, 410, "#2f8f5b")]
    bolinhas = "".join(f'<circle cx="{x}" cy="{y}" r="11" fill="{c}" opacity=".85"/>'
                       f'<circle cx="{x}" cy="{y}" r="22" fill="none" stroke="{c}" stroke-width="3" opacity=".35"/>'
                       for x, y, c in pontos)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#f4f2ee"/>
  <rect x="640" y="0" width="560" height="630" fill="#e9e4da"/>
  {bolinhas}
  {mascote(690, 95, 470)}
  <rect width="1200" height="12" fill="#1d1b18"/>
  <text x="70" y="150" font-family="{FONTE}" font-size="30" font-weight="600" fill="#6b665e" letter-spacing="2">PARANÁ E MATO GROSSO DO SUL</text>
  <text x="66" y="248" font-family="{FONTE}" font-size="92" font-weight="800" fill="#1d1b18" letter-spacing="-2">Relato do</text>
  <text x="66" y="345" font-family="{FONTE}" font-size="92" font-weight="800" fill="#1d1b18" letter-spacing="-2">Tempo</text>
  <text x="70" y="420" font-family="{FONTE}" font-size="34" font-weight="500" fill="#1d1b18">Ventou forte? Caiu granizo?</text>
  <text x="70" y="465" font-family="{FONTE}" font-size="34" font-weight="500" fill="#1d1b18">Relate em 10 segundos.</text>
  <rect x="70" y="520" width="420" height="64" rx="32" fill="#1d1b18"/>
  <text x="280" y="562" text-anchor="middle" font-family="{FONTE}" font-size="28" font-weight="700" fill="#f4f2ee">relatodotempo.com.br</text>
</svg>'''


def icone(tam, folga=0.08):
    # fundo cheio (o iPhone e o Android recortam o ícone; transparência vira preto no iPhone)
    margem = round(tam * folga)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{tam}" height="{tam}" viewBox="0 0 {tam} {tam}">
  <rect width="{tam}" height="{tam}" fill="#f4f2ee"/>
  {mascote(margem, margem, tam - 2 * margem)}
</svg>'''


def renderizar(svg, destino):
    with tempfile.NamedTemporaryFile("w", suffix=".svg", delete=False, encoding="utf-8") as f:
        f.write(svg)
    subprocess.run(["rsvg-convert", "-o", str(destino), f.name], check=True)
    print("gerado", destino.relative_to(RAIZ))


if __name__ == "__main__":
    renderizar(capa(), IMG / "capa.png")
    for t in (180, 192, 512):
        renderizar(icone(t), IMG / f"icone-{t}.png")
    # "maskable": o Android recorta em círculo ou gota, então o mascote fica dentro dos 80% centrais
    renderizar(icone(512, folga=0.2), IMG / "icone-maskable-512.png")

"""Grade de potencial de tempestade para o Paraná e o Mato Grosso do Sul (mapa do portal de relatos).

Mais simples que a análise de Astorga, de propósito: um modelo só, gatilho só no próprio ponto,
sem ensemble e sem anel regional. Serve para mostrar onde o ambiente favorece tempestades nas
próximas 24 h, em blocos de 6 h. Roda a cada 3 h (a rodada de 30 min só refaz quando a grade venceu).

Uso:  python -m motor.grade            (refaz só se a grade tiver mais de ~3 h)
      python -m motor.grade --forcar
"""
from __future__ import annotations

import json
import math
import sys
import time
import urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from . import fontes, indice

RAIZ = Path(__file__).resolve().parent.parent
CFG = json.loads((RAIZ / "config.json").read_text(encoding="utf-8"))
LIM = CFG["limiares"]
G = CFG.get("grade", {})
ARQ = RAIZ / "data" / "grade.json"
# Arquivo para a retrospectiva de 7 dias: uma linha por rodada, em blocos FIXOS de 6 h no horário de Brasília
# (0-6h, 6-12h, 12-18h, 18-24h = 3, 9, 15 e 21 UTC). A retrospectiva escolhe, para cada bloco, a última
# rodada gravada antes de o bloco começar (o que a pessoa via antes do temporal); nada é recalculado depois.
DIR_ARQ = RAIZ / "data" / "arquivo" / "grade"
ANCORA_UTC = 3        # 0h em Brasília (sem horário de verão)
HORAS_EXTRA = 6       # horizonte da consulta além das 24 h exibidas, para cobrir os blocos fixos
MUNICIPIOS = RAIZ / "docs" / "data" / "municipios.json"

VARS = ["cape", "precipitation", "weather_code", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m"] + \
    [f"wind_{t}_{n}hPa" for n in indice.NIVEIS_CORFIDI for t in ("speed", "direction")]


def _dist_km(a, b, c, d):
    r = math.pi / 180
    h = math.sin((c - a) * r / 2) ** 2 + math.cos(a * r) * math.cos(c * r) * math.sin((d - b) * r / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def pontos_da_grade(passo: float, raio_km: float, area: dict) -> list[tuple[float, float]]:
    """Nós de uma grade regular que ficam a até raio_km de alguma sede de município (PR e MS)."""
    sedes = [(m[2], m[3]) for m in json.loads(MUNICIPIOS.read_text(encoding="utf-8"))["municipios"]]
    pts, nlat = [], int(round((area["lat_max"] - area["lat_min"]) / passo))
    nlon = int(round((area["lon_max"] - area["lon_min"]) / passo))
    for i in range(nlat + 1):
        lat = round(area["lat_min"] + i * passo, 3)
        for j in range(nlon + 1):
            lon = round(area["lon_min"] + j * passo, 3)
            if any(_dist_km(lat, lon, a, b) <= raio_km for a, b in sedes):
                pts.append((lat, lon))
    return pts


def _consultar(pts, modelo, horas):
    q = {"latitude": ",".join(str(p[0]) for p in pts), "longitude": ",".join(str(p[1]) for p in pts),
         "hourly": ",".join(VARS), "models": modelo, "forecast_hours": horas, "timezone": "GMT"}
    d = json.loads(fontes._get("https://api.open-meteo.com/v1/forecast?" + urllib.parse.urlencode(q), timeout=90))
    if isinstance(d, dict):
        if d.get("error"):
            raise RuntimeError(d.get("reason"))
        d = [d]
    return d


def blocos_fixos(inicio_utc: datetime, n_horas: int, horas_bloco: int = 6) -> list[int]:
    """Índices (horas desde o início da série) dos blocos fixos de Brasília que cabem inteiros na série."""
    ini = (ANCORA_UTC - inicio_utc.hour) % horas_bloco
    out = []
    while ini + horas_bloco <= n_horas:
        out.append(ini)
        ini += horas_bloco
    return out


def avaliar_fixos(h: dict, inis: list[int], horas_bloco: int):
    """Nível, WMAXSHEAR de pico e gatilho (0/1) em cada bloco fixo."""
    s = indice.SerieModelo(cape=h.get("cape", []), v10=h.get("wind_speed_10m", []),
                           d10=h.get("wind_direction_10m", []), v500=h.get("wind_speed_500hPa", []),
                           d500=h.get("wind_direction_500hPa", []), precip=h.get("precipitation", []),
                           wcode=h.get("weather_code", []))
    niveis, ws, gats = [], [], []
    for ini in inis:
        amb = indice.ambiente_na_janela(s, ini, ini + horas_bloco, LIM)
        gat = indice.gatilho_na_janela(s, ini, ini + horas_bloco, LIM)
        niveis.append(indice.nivel_do_modelo(amb["ws"], gat, LIM))
        ws.append(int(round(amb["ws"])))
        gats.append(int(gat))
    return niveis, ws, gats


def arquivar(agora: datetime, modelo: str, blocos_ini: list[str], hb: int, pontos: list) -> Path | None:
    """Acrescenta a rodada em data/arquivo/grade/AAAA-MM-DD.jsonl (data de Brasília). Falha não derruba a grade."""
    if not pontos or not blocos_ini:
        return None
    reg = {"rodada": agora.isoformat(timespec="seconds"), "modelo": modelo, "horas_bloco": hb,
           "blocos": blocos_ini, "campos": ["lat", "lon", "nivel", "wmaxshear", "gatilho"], "pontos": pontos}
    dia = agora.astimezone(ZoneInfo(CFG.get("fuso", "America/Sao_Paulo"))).strftime("%Y-%m-%d")
    DIR_ARQ.mkdir(parents=True, exist_ok=True)
    arq = DIR_ARQ / f"{dia}.jsonl"
    with arq.open("a", encoding="utf-8") as f:
        f.write(json.dumps(reg, ensure_ascii=False, separators=(",", ":")) + "\n")
    return arq


def avaliar_ponto(h: dict, blocos: int, horas_bloco: int):
    """Nível (0-3) por bloco de horas, WMAXSHEAR de pico, índice da hora de pico e, nos blocos com
    potencial, a direção de onde a linha de tempestades tende a vir (vetor de Corfidi em torno do pico do bloco)."""
    s = indice.SerieModelo(cape=h.get("cape", []), v10=h.get("wind_speed_10m", []),
                           d10=h.get("wind_direction_10m", []), v500=h.get("wind_speed_500hPa", []),
                           d500=h.get("wind_direction_500hPa", []), precip=h.get("precipitation", []),
                           wcode=h.get("weather_code", []))
    perfil = {f"{c}{n}": h.get(f"wind_{t}_{n}hPa", []) for n in indice.NIVEIS_CORFIDI
              for c, t in (("v", "speed"), ("d", "direction"))}
    niveis, direcoes, ambientes, ventos, pico, hora_pico = [], [], [], [], 0.0, None
    rajada, d10 = h.get("wind_gusts_10m", []), h.get("wind_direction_10m", [])
    for b in range(blocos):
        ini, fim = b * horas_bloco, (b + 1) * horas_bloco
        amb = indice.ambiente_na_janela(s, ini, fim, LIM)
        gat = indice.gatilho_na_janela(s, ini, fim, LIM)
        n = indice.nivel_do_modelo(amb["ws"], gat, LIM)
        niveis.append(n)
        ambientes.append(int(round(amb["ws"])))
        # rajada máxima prevista no bloco (km/h) e a direção de onde o vento sopra nessa hora
        hs = [(rajada[i], i) for i in range(ini, min(fim, len(rajada))) if rajada[i] is not None]
        if hs:
            g, i = max(hs)
            dd = d10[i] if i < len(d10) and d10[i] is not None else None
            ventos.append([int(round(g)), None if dd is None else int(round(dd)) % 360])
        else:
            ventos.append(None)
        d = None
        if n and amb["hora"] is not None:
            d = indice.direcao_linha({"m": perfil}, amb["hora"] - 2, amb["hora"] + 3)
        direcoes.append(None if d is None else int(round(d)) % 360)
        if amb["ws"] > pico:
            pico, hora_pico = amb["ws"], amb["hora"]
    return niveis, int(round(pico)), hora_pico, direcoes, ambientes, ventos


def rodar(forcar: bool = False) -> dict | None:
    agora = datetime.now(timezone.utc)
    validade = G.get("refazer_apos_min", 170)
    try:
        ant = json.loads(ARQ.read_text(encoding="utf-8"))
        idade = (agora - datetime.fromisoformat(ant["gerado_em"])).total_seconds() / 60
        if not forcar and idade < validade:
            print(f"grade: anterior tem {idade:.0f} min (refaz após {validade}); mantida")
            return None
    except Exception:  # noqa: BLE001
        pass

    modelo = G.get("modelo", "ecmwf_ifs025")
    blocos, hb = G.get("blocos", 4), G.get("horas_bloco", 6)
    area = G.get("area", {"lat_min": -27.0, "lat_max": -17.0, "lon_min": -58.5, "lon_max": -47.5})
    pts = pontos_da_grade(G.get("passo_graus", 0.5), G.get("raio_km", 40), area)
    lote = G.get("pontos_por_consulta", 60)

    saida, fixos, falhas, horas = [], [], [], None
    for k in range(0, len(pts), lote):
        if k:
            time.sleep(3)
        parte = pts[k:k + lote]
        try:
            dados = _consultar(parte, modelo, blocos * hb + 1 + HORAS_EXTRA)
        except Exception as e:  # noqa: BLE001
            falhas.append(f"pontos {k}-{k + len(parte) - 1}: {e}")
            continue
        for (lat, lon), d in zip(parte, dados):
            h = d.get("hourly", {})
            horas = horas or h.get("time")
            if not any(x is not None for x in h.get("cape", [])):
                continue
            niveis, pico, ip, dirs, ambs, ventos = avaliar_ponto(h, blocos, hb)
            saida.append([lat, lon, niveis, pico, ip, dirs, ambs, ventos])
            if horas:
                inis = blocos_fixos(datetime.fromisoformat(horas[0]), len(h.get("time", [])), hb)
                fixos.append([lat, lon, *avaliar_fixos(h, inis, hb)])

    if not saida:
        print("grade: nenhum ponto avaliado; anterior mantida. " + "; ".join(falhas), file=sys.stderr)
        return None
    inicio = datetime.fromisoformat(horas[0]).replace(tzinfo=timezone.utc) if horas else agora
    grade = {
        "gerado_em": agora.isoformat(timespec="seconds"),
        "modelo": modelo,
        "passo_graus": G.get("passo_graus", 0.5),
        "inicio_utc": inicio.isoformat(timespec="minutes"),
        "blocos": [{"ini": (inicio + timedelta(hours=b * hb)).isoformat(timespec="minutes"),
                    "fim": (inicio + timedelta(hours=(b + 1) * hb)).isoformat(timespec="minutes")}
                   for b in range(blocos)],
        "campos": ["lat", "lon", "niveis_por_bloco", "wmaxshear_pico", "hora_pico_desde_inicio", "linha_vem_de_graus_por_bloco", "wmaxshear_por_bloco", "rajada_kmh_e_vento_de_graus_por_bloco"],
        "ambiente_sem_disparo_min": LIM["wmaxshear_alerta"],  # 500 pintava ~60% da área; 800 separa melhor
        "pontos": saida,
        "falhas": falhas,
        "nota": "Potencial do ambiente (um modelo, gatilho local). Não é alerta: avisos oficiais são da Defesa Civil e do INMET.",
    }
    ARQ.parent.mkdir(parents=True, exist_ok=True)
    ARQ.write_text(json.dumps(grade, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    try:
        inis = blocos_fixos(inicio, len(horas or []), hb)
        arq = arquivar(agora, modelo, [(inicio + timedelta(hours=i)).isoformat(timespec="minutes") for i in inis], hb, fixos)
        if arq:
            print(f"grade: arquivada em {arq.relative_to(RAIZ)} ({len(inis)} blocos fixos)")
    except Exception as e:  # noqa: BLE001
        print(f"grade: arquivo falhou: {e}", file=sys.stderr)
    cont = [sum(1 for p in saida if max(p[2]) == n) for n in range(4)]
    print(f"grade: {len(saida)}/{len(pts)} pontos, {modelo}; potencial máx. 24 h por nível {cont}; falhas {len(falhas)}")
    return grade


if __name__ == "__main__":
    rodar(forcar="--forcar" in sys.argv)

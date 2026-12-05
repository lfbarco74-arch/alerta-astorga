import json
import unittest
from unittest import mock

from motor import grade


def _hora(n, cape, prec=0.0, wc=3, v500=60.0, d500=270.0):
    return {"time": [f"2026-12-02T{h:02d}:00" if h < 24 else f"2026-12-03T{h-24:02d}:00" for h in range(18, 18 + n)],
            "cape": [cape] * n, "precipitation": [prec] * n, "weather_code": [wc] * n,
            "wind_speed_10m": [10.0] * n, "wind_direction_10m": [90.0] * n,
            "wind_gusts_10m": [20.0 + (h % 7) for h in range(n)],
            "wind_speed_500hPa": [v500] * n, "wind_direction_500hPa": [d500] * n,
            "wind_speed_850hPa": [30.0] * n, "wind_direction_850hPa": [0.0] * n,
            "wind_speed_700hPa": [40.0] * n, "wind_direction_700hPa": [270.0] * n,
            "wind_speed_300hPa": [90.0] * n, "wind_direction_300hPa": [260.0] * n}


class TestGrade(unittest.TestCase):
    def test_pontos_cobrem_pr_e_ms(self):
        pts = grade.pontos_da_grade(0.5, 40, {"lat_min": -27, "lat_max": -17, "lon_min": -58.5, "lon_max": -47.5})
        self.assertTrue(150 <= len(pts) <= 220, len(pts))
        perto = lambda la, lo: any(abs(a - la) <= 0.5 and abs(b - lo) <= 0.5 for a, b in pts)  # noqa: E731
        self.assertTrue(perto(-23.23, -51.67))   # Astorga
        self.assertTrue(perto(-20.46, -54.62))   # Campo Grande
        self.assertFalse(perto(-21.0, -48.0))    # interior de SP: fora

    def test_niveis_por_bloco(self):
        h = _hora(25, 0)
        for i in range(12, 18):  # bloco 3: ambiente forte com gatilho
            h["cape"][i], h["precipitation"][i] = 2500.0, 12.0
        niveis, pico, ip, dirs, ambs, ventos = grade.avaliar_ponto(h, 4, 6)
        self.assertEqual(ventos[0], [25, 90])  # rajadas 20..25 no bloco 0
        self.assertEqual(ambs[0], 0)
        self.assertGreater(ambs[2], 800)
        self.assertIsNone(dirs[0])
        self.assertTrue(200 <= dirs[2] <= 260, dirs)  # 850 de norte + médio de oeste: linha vem de sudoeste
        self.assertEqual(niveis[:2], [0, 0])
        self.assertGreaterEqual(niveis[2], 2)
        self.assertEqual(niveis[3], 0)
        self.assertGreater(pico, 800)
        self.assertTrue(12 <= ip < 18)

    def test_rodada_com_resposta_simulada(self):
        def falso(pts, modelo, horas):
            return [{"hourly": _hora(horas, 3000.0 if p[0] > -24 else 100.0, prec=8.0)} for p in pts]
        with mock.patch.object(grade, "_consultar", falso), mock.patch.object(grade.time, "sleep", lambda s: None), \
             mock.patch.object(grade, "ARQ", grade.RAIZ / "tests" / "_grade_sim.json"):
            g = grade.rodar(forcar=True)
            self.assertIsNotNone(g)
            self.assertEqual(len(g["blocos"]), 4)
            self.assertTrue(g["inicio_utc"].startswith("2026-12-02T18:00"))
            norte = [p for p in g["pontos"] if p[0] > -24]
            sul = [p for p in g["pontos"] if p[0] <= -24]
            self.assertTrue(all(max(p[2]) == 3 for p in norte))
            self.assertTrue(all(max(p[2]) == 0 for p in sul))
            json.loads((grade.RAIZ / "tests" / "_grade_sim.json").read_text())
            # refeita há pouco: não repete
            self.assertIsNone(grade.rodar())


if __name__ == "__main__":
    unittest.main()

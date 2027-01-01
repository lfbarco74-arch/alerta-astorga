"""Falha do feed do INMET não pode derrubar o piso oficial (revisão de 01/01/2027: em dezembro, 63 de 68
rodadas com timeout do RSS tiveram o nível rebaixado por meia hora, inclusive com aviso laranja vigente)."""
import unittest
from datetime import datetime
from zoneinfo import ZoneInfo

from motor import alerta, fontes

BR = ZoneInfo("America/Sao_Paulo")


def _entrada(aid, sev, inclui, fim="2026-12-16T12:00:00-03:00"):
    return {"aviso": {"id": aid, "titulo": "t", "evento": "Tempestade", "severidade": sev,
                      "inicio": "2026-12-15T10:00:00-03:00", "fim": fim, "descricao": "",
                      "link": f"https://avisos.inmet.gov.br/{aid}"},
            "inclui": inclui, "poligonos": [[[-23.0, -51.0], [-23.5, -51.0], [-23.5, -51.5]]]}


class TestInmetReserva(unittest.TestCase):
    def setUp(self):
        self.estado = {"inmet_ok_em": "2026-12-15T22:37-03:00",
                       "cache_inmet_v3": {"1": _entrada("1", "Severe", True), "2": _entrada("2", "Moderate", False),
                                          "3": None}}

    def test_reaproveita_avisos_da_ultima_leitura(self):
        mun, est, base = alerta.avisos_reserva(self.estado, datetime(2026, 12, 15, 23, 7, tzinfo=BR))
        self.assertEqual(base, "2026-12-15T22:37-03:00")
        self.assertEqual([a["id"] for a in mun], ["1"])
        self.assertEqual(sorted(a["id"] for a in est), ["1", "2"])
        self.assertEqual(len(est[0]["poligonos"][0]), 3)
        self.assertEqual(fontes.aviso_na_janela(mun, datetime(2026, 12, 15, 23, 0, tzinfo=BR),
                                                datetime(2026, 12, 16, 5, 0, tzinfo=BR))["severidade"], "Severe")

    def test_leitura_velha_nao_vale(self):
        mun, est, base = alerta.avisos_reserva(self.estado, datetime(2026, 12, 16, 11, 0, tzinfo=BR))
        self.assertEqual((mun, est, base), ([], [], None))

    def test_sem_leitura_boa(self):
        self.assertEqual(alerta.avisos_reserva({}, datetime(2026, 12, 15, 23, 7, tzinfo=BR)), ([], [], None))

    def test_vencido_sai_pelo_filtro_de_vigencia(self):
        self.estado["cache_inmet_v3"]["1"] = _entrada("1", "Severe", True, fim="2026-12-15T23:00:00-03:00")
        mun, _, _ = alerta.avisos_reserva(self.estado, datetime(2026, 12, 15, 23, 7, tzinfo=BR))
        agora = datetime(2026, 12, 15, 23, 7, tzinfo=BR)
        self.assertEqual([a for a in mun if alerta._vigente(a, agora)], [])


if __name__ == "__main__":
    unittest.main()

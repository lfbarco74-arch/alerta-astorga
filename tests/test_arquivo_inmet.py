import json
import shutil
import unittest
from datetime import datetime
from unittest import mock

from motor import alerta


class TestArquivoInmet(unittest.TestCase):
    def test_guarda_cada_aviso_uma_vez(self):
        pasta = alerta.RAIZ / "tests" / "_arquivo"
        shutil.rmtree(pasta, ignore_errors=True)
        av = [{"id": "123", "evento": "Tempestade", "severidade": "Perigo", "inicio": "2026-12-14T10:00:00-03:00",
               "fim": "2026-12-15T10:00:00-03:00", "link": "https://avisos.inmet.gov.br/123",
               "poligonos": [[[-23.0, -51.0], [-23.5, -51.0], [-23.5, -51.5]]], "titulo": "x"}]
        with mock.patch.object(alerta, "DIR_ARQUIVO", pasta):
            agora = datetime(2026, 12, 14, 16, 0)
            self.assertEqual(alerta.arquivar_avisos(av, agora), 1)
            self.assertEqual(alerta.arquivar_avisos(av, agora), 0)  # mesmo aviso na rodada seguinte
            self.assertEqual(alerta.arquivar_avisos([], agora), 0)
            linhas = (pasta / "inmet" / "2026-12.jsonl").read_text().splitlines()
        self.assertEqual(len(linhas), 1)
        reg = json.loads(linhas[0])
        self.assertEqual(reg["severidade"], "Perigo")
        self.assertEqual(len(reg["poligonos"][0]), 3)
        self.assertNotIn("titulo", reg)
        shutil.rmtree(pasta, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()

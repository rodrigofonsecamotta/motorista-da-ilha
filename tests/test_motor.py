"""Testes do interpretador e das fases. Rode com: python -m unittest discover tests"""
import os
import sys
import unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, "api"))

from _dados import carregar_fases  # noqa: E402
from _motor import ProgramaInvalido, cenarios, contar_blocos, executar  # noqa: E402

FASES = carregar_fases()


def b(tipo, i="x"):
    return {"id": i, "tipo": tipo}


class TestFases(unittest.TestCase):
    def test_sao_22_fases(self):
        self.assertEqual(len(FASES), 22)
        self.assertEqual(sum(1 for f in FASES.values() if f["nivel"] == 3), 6)

    def test_solucao_de_cada_fase_ganha_3_estrelas(self):
        for fid, fase in FASES.items():
            with self.subTest(fase=fid):
                r = executar(fase, fase["solucao"])
                self.assertTrue(r["sucesso"], r.get("mensagem"))
                self.assertEqual(r["estrelas"], 3, r["mensagem"])
                self.assertLessEqual(contar_blocos(fase["solucao"]), fase["blocos_ideais"])

    def test_elementos_estao_na_rua(self):
        for fid, fase_base in FASES.items():
            for fase in cenarios(fase_base):
                mapa = fase["mapa"]
                pontos = [fase["inicio"]["pos"]]
                for p in fase["passageiros"]:
                    pontos.append(p["destino"])
                    if p["origem"]:
                        pontos.append(p["origem"])
                pontos += [s["pos"] for s in fase["semaforos"]]
                for x, y in pontos:
                    with self.subTest(fase=fid, dia=fase.get("dia"), pos=(x, y)):
                        self.assertEqual(mapa[y][x], ".")

    def test_cada_dia_tem_passageiro(self):
        for fid, fase_base in FASES.items():
            for fase in cenarios(fase_base):
                with self.subTest(fase=fid, dia=fase.get("dia")):
                    self.assertTrue(fase["passageiros"])


class TestMotor(unittest.TestCase):
    def setUp(self):
        self.fase = FASES["1.3"]

    def test_bater_fora_da_rua(self):
        r = executar(self.fase, [b("virar_esquerda", "a"), b("seguir", "b")])
        self.assertFalse(r["sucesso"])
        self.assertEqual(r["motivo"], "fora_da_rua")
        self.assertEqual(r["bloco"], "b")

    def test_missao_incompleta(self):
        r = executar(self.fase, [b("seguir"), b("seguir")])
        self.assertEqual(r["motivo"], "incompleto")
        self.assertIn("Ana", r["mensagem"])

    def test_parada_errada_tira_estrela(self):
        prog = [b("parar_no_ponto")] + self.fase["solucao"]
        r = executar(self.fase, prog)
        self.assertTrue(r["sucesso"])
        self.assertEqual(r["estrelas"], 1)

    def test_furar_sinal(self):
        fase = FASES["2.2"]
        prog = [{"id": "r", "tipo": "repetir", "n": 4, "corpo": [b("seguir")]}, b("parar_no_ponto")]
        r = executar(fase, prog)
        self.assertTrue(r["sucesso"])
        self.assertEqual(r["estrelas"], 1)
        self.assertEqual(r["infracoes"][0]["tipo"], "furou_sinal")

    def test_solucao_longa_ganha_2_estrelas(self):
        fase = FASES["2.4"]
        prog = [b("seguir")] * 6 + [b("parar_no_ponto")]
        r = executar(fase, prog)
        self.assertEqual(r["estrelas"], 2)

    def test_bloco_nao_liberado(self):
        with self.assertRaises(ProgramaInvalido):
            executar(self.fase, [b("esperar")])

    def test_limite_de_blocos(self):
        fase = FASES["2.3"]
        with self.assertRaises(ProgramaInvalido):
            executar(fase, [b("seguir")] * 9)

    def test_repetir_invalido(self):
        fase = FASES["2.1"]
        with self.assertRaises(ProgramaInvalido):
            executar(fase, [{"id": "r", "tipo": "repetir", "n": 999, "corpo": []}])

    def test_limite_de_passos(self):
        fase = FASES["2.1"]
        giro = {"id": "g", "tipo": "repetir", "n": 20, "corpo": [b("virar_direita")]}
        prog = [{"id": "r1", "tipo": "repetir", "n": 20, "corpo": [giro]}, b("seguir")]
        r = executar(fase, prog)
        self.assertEqual(r["motivo"], "limite")

    def test_laco_vazio_nao_trava_o_servidor(self):
        fase = FASES["2.1"]
        laco = []
        for i in range(4):  # 4 repetir um dentro do outro = 160 mil voltas cada
            laco = [{"id": f"r{i}", "tipo": "repetir", "n": 20, "corpo": laco}]
        r = executar(fase, laco * 15)
        self.assertEqual(r["motivo"], "limite")

    def test_entradas_estranhas_viram_erro_amigavel(self):
        fase = FASES["2.1"]
        for prog in ([{"id": "a", "tipo": ["x"]}],
                     [{"id": "a", "tipo": "seguir", "corpo": "abc"}, b("parar_no_ponto")],
                     [{"id": "a", "tipo": "repetir", "n": 2, "corpo": "abc"}],
                     "nada", [b("seguir")] * 200):
            with self.subTest(prog=str(prog)[:40]):
                try:
                    executar(fase, prog)
                except ProgramaInvalido:
                    pass

    def test_esperar_no_verde_tira_estrela(self):
        fase = FASES["2.2"]
        # chega ao lado do sinal no turno 1, espera 2 (vermelho) e mais 1 já com o verde
        prog = [b("seguir")] + [b("esperar")] * 3 + [b("seguir")] * 3 + [b("parar_no_ponto")]
        r = executar(fase, prog)
        self.assertTrue(r["sucesso"])
        self.assertIn("esperou_verde", [i["tipo"] for i in r["infracoes"]])


class TestNivel3(unittest.TestCase):
    def test_se_so_executa_quando_verdade(self):
        fase = FASES["3.1"]
        r = executar(fase, fase["solucao"])
        conds = [p for p in r["passos"] if p["acao"] == "condicao"]
        self.assertTrue(any(p["valor"] for p in conds))
        self.assertTrue(any(not p["valor"] for p in conds))
        self.assertEqual(len(r["dias"]), 3)

    def test_programa_sem_se_falha_em_algum_dia(self):
        fase = FASES["3.1"]
        prog = [b("seguir"), b("seguir"), b("parar_no_ponto")] + [b("seguir")] * 4 + [b("parar_no_ponto")]
        r = executar(fase, prog)
        self.assertFalse(r["sucesso"])
        self.assertIn("Terça", r["mensagem"])
        self.assertEqual(r["dia_mostrado"], 1)
        self.assertEqual([d["sucesso"] for d in r["dias"]], [True, False, False])

    def test_mostra_o_dia_pedido_quando_tudo_certo(self):
        fase = FASES["3.1"]
        r = executar(fase, fase["solucao"], dia=2)
        self.assertEqual(r["dia_mostrado"], 2)

    def test_previa_mostra_o_dia_pedido_mesmo_se_outro_falhar(self):
        fase = FASES["3.1"]
        prog = [b("seguir"), b("seguir"), b("parar_no_ponto")] + [b("seguir")] * 4 + [b("parar_no_ponto")]
        r = executar(fase, prog, dia=0, previa=True)
        self.assertEqual(r["dia_mostrado"], 0)
        self.assertNotIn("estrelas", r)   # a prévia não entrega o resultado
        self.assertEqual(len(r["passos"]), 8)

    def test_condicao_invalida(self):
        with self.assertRaises(ProgramaInvalido):
            executar(FASES["3.1"], [{"id": "s", "tipo": "se", "cond": "chover", "corpo": []}])

    def test_se_bloqueado_antes_do_nivel_3(self):
        with self.assertRaises(ProgramaInvalido):
            executar(FASES["2.1"], [{"id": "s", "tipo": "se", "cond": "tem_passageiro", "corpo": []}])


if __name__ == "__main__":
    unittest.main()

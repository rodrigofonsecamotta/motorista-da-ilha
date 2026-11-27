"""Carregador de fases, níveis e itens da loja (arquivos JSON nesta pasta)."""
import json
import os

PASTA = os.path.dirname(os.path.abspath(__file__))

# Campos que ficam só no servidor (não vão para o navegador).
CAMPOS_PRIVADOS = {"solucao", "dicas"}


def _ler(caminho):
    with open(caminho, encoding="utf-8") as f:
        return json.load(f)


def _chave_fase(fase):
    return tuple(int(p) for p in fase["id"].split("."))


def carregar_fases():
    pasta = os.path.join(PASTA, "fases")
    fases = [_ler(os.path.join(pasta, nome)) for nome in os.listdir(pasta) if nome.endswith(".json")]
    fases.sort(key=_chave_fase)
    return {f["id"]: f for f in fases}


def carregar_niveis():
    return _ler(os.path.join(PASTA, "niveis.json"))


def carregar_loja():
    return _ler(os.path.join(PASTA, "loja.json"))


def fase_publica(fase):
    return {k: v for k, v in fase.items() if k not in CAMPOS_PRIVADOS}

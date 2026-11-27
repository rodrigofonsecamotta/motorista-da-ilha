"""API do Motorista da Ilha (Flask).

Na Vercel, todas as rotas /api/* chegam aqui (veja vercel.json).
Localmente, rode `python api/index.py` e abra http://localhost:5000 —
o mesmo servidor entrega o front que está em /public.
"""
import os
import sys

from flask import Flask, jsonify, request, send_from_directory

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)

from _dados import carregar_fases, carregar_loja, carregar_niveis, fase_publica  # noqa: E402
from _motor import ProgramaInvalido, executar  # noqa: E402

FASES = carregar_fases()
NIVEIS = carregar_niveis()
LOJA = carregar_loja()

NOMES_BLOCOS = {
    "seguir": "seguir()",
    "virar_esquerda": "virar_esquerda()",
    "virar_direita": "virar_direita()",
    "parar_no_ponto": "parar_no_ponto()",
    "esperar": "esperar()",
    "repetir": "repetir(n)",
    "se": "se(...)",
}

app = Flask(__name__, static_folder=None)
app.json.ensure_ascii = False


def erro(mensagem, status=400):
    return jsonify({"erro": mensagem}), status


@app.get("/api/saude")
def saude():
    return jsonify({"ok": True, "fases": len(FASES)})


@app.get("/api/fases")
def listar_fases():
    resumo = [
        {
            "id": f["id"],
            "nivel": f["nivel"],
            "nome": f["nome"],
            "blocos_ideais": f["blocos_ideais"],
        }
        for f in FASES.values()
    ]
    return jsonify({"niveis": NIVEIS, "fases": resumo})


@app.get("/api/fases/<fase_id>")
def obter_fase(fase_id):
    fase = FASES.get(fase_id)
    if not fase:
        return erro("Fase não encontrada.", 404)
    return jsonify(fase_publica(fase))


@app.post("/api/executar")
def executar_programa():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        return erro("Envie um JSON com a fase e o programa.")
    fase_id = dados.get("fase")
    fase = FASES.get(fase_id) if isinstance(fase_id, str) else None
    if not fase:
        return erro("Fase não encontrada.", 404)
    try:
        resultado = executar(fase, dados.get("programa"), dia=dados.get("dia", 0), previa=dados.get("previa") is True)
    except ProgramaInvalido as e:
        return erro(str(e))
    return jsonify(resultado)


@app.get("/api/dica/<fase_id>")
def dica(fase_id):
    """Dicas progressivas: 1 = empurrãozinho, 2 = primeiro bloco certo, 3+ = outra dica.
    Nunca devolve a solução inteira."""
    fase = FASES.get(fase_id)
    if not fase:
        return erro("Fase não encontrada.", 404)
    try:
        n = max(1, int(request.args.get("n", 1)))
    except ValueError:
        n = 1
    dicas = fase.get("dicas", [])
    if n == 2:
        primeiro = fase["solucao"][0]
        nome = NOMES_BLOCOS[primeiro["tipo"]]
        if primeiro["tipo"] == "repetir":
            nome = f"repetir({primeiro['n']})"
        elif primeiro["tipo"] == "se":
            nome = f"se({primeiro['cond']})"
        return jsonify({"nivel": 2, "texto": f"O primeiro bloco do programa é {nome}.", "bloco": primeiro["tipo"]})
    indice = 0 if n == 1 else min(len(dicas) - 1, 1)
    return jsonify({"nivel": n, "texto": dicas[indice] if dicas else "Tente o Passo a passo!"})


@app.get("/api/loja")
def loja():
    return jsonify(LOJA)


# ---------- Desenvolvimento local: servir o front ----------
PUBLICO = os.path.join(os.path.dirname(AQUI), "public")


@app.get("/")
def inicio_local():
    return send_from_directory(PUBLICO, "index.html")


@app.get("/<path:caminho>")
def arquivos_locais(caminho):
    if caminho.startswith("api/"):
        return erro("Rota não encontrada.", 404)
    return send_from_directory(PUBLICO, caminho)


if __name__ == "__main__":
    porta = int(os.environ.get("PORT", 5000))
    app.run(host="127.0.0.1", port=porta, debug=True)

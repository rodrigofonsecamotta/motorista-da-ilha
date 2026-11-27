"""Interpretador de blocos do Motorista da Ilha.

Recebe uma fase (dict carregado do JSON) e um programa (lista de blocos) e
simula o ônibus passo a passo. Devolve a lista de passos para o front animar,
o resultado da missão e as estrelas conquistadas.

Formato de um bloco:
    {"id": "b1", "tipo": "seguir"}
    {"id": "b2", "tipo": "repetir", "n": 3, "corpo": [ ...blocos... ]}
"""

DIRECOES = ["N", "L", "S", "O"]  # norte, leste, sul, oeste
DELTA = {"N": (0, -1), "L": (1, 0), "S": (0, 1), "O": (-1, 0)}

BLOCOS_CONHECIDOS = {
    "seguir",
    "virar_esquerda",
    "virar_direita",
    "parar_no_ponto",
    "esperar",
    "repetir",
}

MAX_PASSOS = 300
MAX_BLOCOS = 80
MAX_PROFUNDIDADE = 4
MAX_REPETIR = 20


class ProgramaInvalido(ValueError):
    """O programa enviado não pode ser executado nesta fase."""


class _FimDaExecucao(Exception):
    """Interrompe a simulação (batida ou limite de passos)."""


def contar_blocos(programa):
    """Cada bloco conta 1, inclusive o repetir e os blocos dentro dele."""
    return sum(1 + contar_blocos(b.get("corpo", [])) for b in programa)


def validar(programa, liberados, profundidade=0):
    if not isinstance(programa, list):
        raise ProgramaInvalido("O programa precisa ser uma lista de blocos.")
    if profundidade > MAX_PROFUNDIDADE:
        raise ProgramaInvalido("Tem repetir demais um dentro do outro.")
    for bloco in programa:
        if not isinstance(bloco, dict):
            raise ProgramaInvalido("Bloco inválido.")
        tipo = bloco.get("tipo")
        if tipo not in BLOCOS_CONHECIDOS:
            raise ProgramaInvalido(f"Bloco desconhecido: {tipo}")
        if tipo not in liberados:
            raise ProgramaInvalido(f"O bloco {tipo} ainda não foi liberado nesta fase.")
        if not isinstance(bloco.get("id"), str):
            raise ProgramaInvalido("Todo bloco precisa de um id.")
        if tipo == "repetir":
            n = bloco.get("n")
            if isinstance(n, bool) or not isinstance(n, int) or not 1 <= n <= MAX_REPETIR:
                raise ProgramaInvalido(f"O repetir aceita de 1 a {MAX_REPETIR} vezes.")
            validar(bloco.get("corpo", []), liberados, profundidade + 1)


class Simulacao:
    def __init__(self, fase):
        self.mapa = fase["mapa"]
        self.x, self.y = fase["inicio"]["pos"]
        self.dir = fase["inicio"]["dir"]
        self.turno = 0
        self.semaforos = fase.get("semaforos", [])
        self.passageiros = []
        for p in fase["passageiros"]:
            estado = "a_bordo" if p.get("origem") is None else "esperando"
            self.passageiros.append({**p, "estado": estado})
        self.passos = []
        self.infracoes = []
        self.falha = None

    # ----- consultas ao mapa -----
    def eh_rua(self, x, y):
        return 0 <= y < len(self.mapa) and 0 <= x < len(self.mapa[y]) and self.mapa[y][x] == "."

    def sinal_vermelho(self, x, y):
        return any(
            s["pos"] == [x, y] and self.turno < s["vermelho_ate"] for s in self.semaforos
        )

    # ----- registro -----
    def registrar(self, bloco, acao, **extra):
        passo = {
            "bloco": bloco["id"],
            "acao": acao,
            "x": self.x,
            "y": self.y,
            "dir": self.dir,
            "turno": self.turno,
            "passageiros": [p["estado"] for p in self.passageiros],
        }
        passo.update(extra)
        self.passos.append(passo)

    def falhar(self, bloco, motivo, mensagem, **extra):
        self.falha = {"motivo": motivo, "mensagem": mensagem, "bloco": bloco["id"]}
        self.registrar(bloco, "batida", motivo=motivo, **extra)
        raise _FimDaExecucao()

    # ----- execução -----
    def executar_lista(self, blocos):
        for bloco in blocos:
            self.executar_bloco(bloco)

    def executar_bloco(self, bloco):
        tipo = bloco["tipo"]
        if tipo == "repetir":
            for _ in range(bloco["n"]):
                self.executar_lista(bloco.get("corpo", []))
            return

        if len(self.passos) >= MAX_PASSOS:
            self.falhar(bloco, "limite", "O ônibus andou demais e ficou sem combustível!")

        extra = {}
        if tipo == "seguir":
            dx, dy = DELTA[self.dir]
            nx, ny = self.x + dx, self.y + dy
            if not self.eh_rua(nx, ny):
                self.falhar(
                    bloco,
                    "fora_da_rua",
                    "Opa! Ali não tem rua. O Ludovico freou bem a tempo!",
                    alvo=[nx, ny],
                )
            if self.sinal_vermelho(nx, ny):
                self.infracoes.append({"tipo": "furou_sinal", "bloco": bloco["id"]})
                extra["evento"] = "furou_sinal"
            self.x, self.y = nx, ny

        elif tipo == "virar_esquerda":
            self.dir = DIRECOES[(DIRECOES.index(self.dir) - 1) % 4]

        elif tipo == "virar_direita":
            self.dir = DIRECOES[(DIRECOES.index(self.dir) + 1) % 4]

        elif tipo == "parar_no_ponto":
            aqui = [self.x, self.y]
            desceram = [p for p in self.passageiros if p["estado"] == "a_bordo" and p["destino"] == aqui]
            subiram = [p for p in self.passageiros if p["estado"] == "esperando" and p["origem"] == aqui]
            for p in desceram:
                p["estado"] = "entregue"
            for p in subiram:
                p["estado"] = "a_bordo"
            if desceram or subiram:
                extra["desceram"] = [p["nome"] for p in desceram]
                extra["subiram"] = [p["nome"] for p in subiram]
            else:
                self.infracoes.append({"tipo": "parada_errada", "bloco": bloco["id"]})
                extra["evento"] = "parada_errada"

        # "esperar" não muda nada: só passa o turno.

        self.registrar(bloco, tipo, **extra)
        self.turno += 1


MENSAGENS_INFRACAO = {
    "furou_sinal": "furou o sinal vermelho",
    "parada_errada": "parou onde não tinha ninguém",
}


def executar(fase, programa):
    """Executa o programa na fase e devolve o resultado completo."""
    liberados = set(fase["blocos_liberados"])
    validar(programa, liberados)
    total = contar_blocos(programa)
    if total == 0:
        raise ProgramaInvalido("Coloque pelo menos um bloco no programa.")
    if total > MAX_BLOCOS:
        raise ProgramaInvalido("Programa grande demais.")
    limite = fase.get("max_blocos")
    if limite and total > limite:
        raise ProgramaInvalido(f"Nesta fase você pode usar no máximo {limite} blocos.")

    sim = Simulacao(fase)
    try:
        sim.executar_lista(programa)
    except _FimDaExecucao:
        pass

    resultado = {
        "passos": sim.passos,
        "infracoes": sim.infracoes,
        "blocos": total,
        "blocos_ideais": fase["blocos_ideais"],
    }

    if sim.falha:
        resultado.update(sucesso=False, estrelas=0, **sim.falha)
        return resultado

    pendente = next((p for p in sim.passageiros if p["estado"] != "entregue"), None)
    if pendente:
        if pendente["estado"] == "esperando":
            msg = f"{pendente['nome']} ainda está esperando no ponto!"
        else:
            msg = f"{pendente['nome']} ainda não chegou em: {pendente['destino_nome']}."
        ultimo = sim.passos[-1]["bloco"] if sim.passos else None
        resultado.update(sucesso=False, estrelas=0, motivo="incompleto", mensagem=msg, bloco=ultimo)
        return resultado

    estrelas = 1
    if not sim.infracoes:
        estrelas = 2
        if total <= fase["blocos_ideais"]:
            estrelas = 3

    if estrelas == 3:
        msg = "Perfeito! Rota segura e com o menor número de blocos!"
    elif estrelas == 2:
        msg = (
            f"Muito bem! Você usou {total} blocos. "
            f"Dá para fazer com {fase['blocos_ideais']} e ganhar 3 estrelas?"
        )
    else:
        tipos = sorted({MENSAGENS_INFRACAO[i["tipo"]] for i in sim.infracoes})
        msg = "Missão cumprida, mas o ônibus " + " e ".join(tipos) + "."

    resultado.update(sucesso=True, estrelas=estrelas, motivo="ok", mensagem=msg)
    return resultado

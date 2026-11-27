// Definição visual dos blocos de comando (cor + ícone + texto).
export const BLOCOS = {
  seguir:          { rotulo: "Seguir",          codigo: "seguir()",          icone: "⬆️", cor: "azul" },
  virar_esquerda:  { rotulo: "Virar à esquerda", codigo: "virar_esquerda()",  icone: "↩️", cor: "azul" },
  virar_direita:   { rotulo: "Virar à direita",  codigo: "virar_direita()",   icone: "↪️", cor: "azul" },
  parar_no_ponto:  { rotulo: "Parar no ponto",   codigo: "parar_no_ponto()",  icone: "🚏", cor: "azul" },
  esperar:         { rotulo: "Esperar",          codigo: "esperar()",         icone: "⏳", cor: "azul" },
  repetir:         { rotulo: "Repetir",          codigo: "repetir(n)",        icone: "🔁", cor: "laranja" },
  se:              { rotulo: "Se",               codigo: "se(...)",           icone: "❓", cor: "roxo" },
};

// Blocos que guardam outros blocos dentro.
export const CONTEINERES = new Set(["repetir", "se"]);

// Perguntas que o bloco "se" sabe fazer.
export const CONDICOES = {
  tem_passageiro: { icone: "🧍", texto: "tem passageiro aqui?", codigo: "tem_passageiro()" },
  sinal_vermelho: { icone: "🚦", texto: "sinal vermelho à frente?", codigo: "sinal_vermelho()" },
};
export const ORDEM_CONDICOES = Object.keys(CONDICOES);

export function contarBlocos(programa) {
  return programa.reduce((t, b) => t + 1 + (CONTEINERES.has(b.tipo) ? contarBlocos(b.corpo || []) : 0), 0);
}

// Texto curto de um bloco do programa (usado no "fazendo agora").
export function descreverBloco(no) {
  if (!no) return "";
  if (no.tipo === "repetir") return `repetir(${no.n})`;
  if (no.tipo === "se") return `se ${CONDICOES[no.cond]?.texto || ""}`;
  return BLOCOS[no.tipo]?.codigo || no.tipo;
}

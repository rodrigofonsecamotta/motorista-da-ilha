// Definição visual dos blocos de comando (cor + ícone + texto).
export const BLOCOS = {
  seguir:          { rotulo: "Seguir",          codigo: "seguir()",          icone: "⬆️", cor: "azul" },
  virar_esquerda:  { rotulo: "Virar à esquerda", codigo: "virar_esquerda()",  icone: "↩️", cor: "azul" },
  virar_direita:   { rotulo: "Virar à direita",  codigo: "virar_direita()",   icone: "↪️", cor: "azul" },
  parar_no_ponto:  { rotulo: "Parar no ponto",   codigo: "parar_no_ponto()",  icone: "🚏", cor: "azul" },
  esperar:         { rotulo: "Esperar",          codigo: "esperar()",         icone: "⏳", cor: "azul" },
  repetir:         { rotulo: "Repetir",          codigo: "repetir(n)",        icone: "🔁", cor: "laranja" },
};

export function contarBlocos(programa) {
  return programa.reduce((t, b) => t + 1 + contarBlocos(b.corpo || []), 0);
}

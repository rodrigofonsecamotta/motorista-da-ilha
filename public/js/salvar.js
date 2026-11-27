// Progresso salvo só no navegador da criança (sem dados pessoais: apenas apelido).
const CHAVE = "motorista-da-ilha:v1";

const PADRAO = {
  apelido: "",
  passes: 0,
  estrelas: {},            // { "1.1": 3, ... }
  itens: ["camisa_azul", "onibus_amarelo", "buzina_normal"],
  equipado: {
    camisa: "camisa_azul",
    acessorio: null,
    cracha: null,
    onibus: "onibus_amarelo",
    adesivo: null,
    buzina: "buzina_normal",
  },
  visual: { pele: 2, cabelo: "curto", corCabelo: "#2b1b12", cadeira: false },
  niveisConcluidos: [],
  vistos: {},              // tutoriais e falas já mostrados
  som: true,
  velocidade: "normal",
  programas: {},           // último programa montado em cada fase: { "1.1": [...] }
};

function clonar(o) { return JSON.parse(JSON.stringify(o)); }

export function carregar() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE) || "null");
    if (salvo && typeof salvo === "object") {
      const base = clonar(PADRAO);
      return {
        ...base, ...salvo,
        equipado: { ...base.equipado, ...(salvo.equipado || {}) },
        visual: { ...base.visual, ...(salvo.visual || {}) },
        programas: salvo.programas && typeof salvo.programas === "object" ? salvo.programas : {},
      };
    }
  } catch { /* navegador sem armazenamento: começa do zero */ }
  return clonar(PADRAO);
}

export function salvar(estado) {
  try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch { /* ignora */ }
}

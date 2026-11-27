// Motorista da Ilha — telas, execução do programa, estrelas, passes e garagem.
import { carregar, salvar } from "./salvar.js";
import * as som from "./som.js";
import { Mapa } from "./mapa2d.js";
import { Editor } from "./editor.js";
import { avatarSvg, desenharOnibus, onibusMascoteSvg, PELES, CABELOS, CORES_CABELO } from "./avatar.js";
import { BLOCOS, CONDICOES, contarBlocos, descreverBloco } from "./blocos.js";

const $ = s => document.querySelector(s);
const jogo = carregar();
const VELOCIDADES = { lenta: 750, normal: 420, rapida: 160 };
const NOMES_VELOCIDADE = { lenta: ["🐢", "Devagar"], normal: ["🚌", "Normal"], rapida: ["🚀", "Rápido"] };
const NOVOS_BLOCOS = { 2: ["repetir", "esperar"], 3: ["se"] };
const telaEstreita = () => matchMedia("(max-width: 860px)").matches;

let catalogo = { niveis: [], fases: [] };
let loja = [];
let faseBase = null;   // fase como veio do servidor (com todos os dias)
let fase = null;       // fase do dia que está no mapa
let dia = 0;
let statusDias = null;
let resultado = null;
let indicePasso = 0;
let executando = false;
let nivelDica = 0;
let velocidade = VELOCIDADES[jogo.velocidade] ? jogo.velocidade : "normal";
let finalizado = false;

som.setSom(jogo.som);

// ---------------- servidor ----------------
async function api(caminho, opcoes) {
  const r = await fetch("/api" + caminho, opcoes);
  const dados = await r.json().catch(() => ({ erro: "Resposta inválida do servidor." }));
  if (!r.ok) throw new Error(dados.erro || "Erro no servidor.");
  return dados;
}

// ---------------- telas ----------------
function mostrarTela(nome) {
  if (nome !== "inicio" && !jogo.apelido) nome = "inicio";
  document.querySelectorAll(".tela").forEach(t => t.classList.toggle("ativa", t.id === "tela-" + nome));
  document.body.classList.toggle("em-fase", nome === "fase");
  if (nome !== "fase") pararExecucao();
  if (nome === "fases") renderFases();
  if (nome === "garagem") renderGaragem();
  window.scrollTo({ top: 0 });
}

document.querySelectorAll("[data-ir]").forEach(b => b.addEventListener("click", () => mostrarTela(b.dataset.ir)));

function atualizarPasses() {
  $("#contador-passes").textContent = jogo.passes;
}

function guardar() {
  salvar(jogo);
  atualizarPasses();
}

$("#botao-som").addEventListener("click", () => {
  jogo.som = !jogo.som;
  som.setSom(jogo.som);
  $("#botao-som").textContent = jogo.som ? "🔊" : "🔇";
  guardar();
});
$("#botao-som").textContent = jogo.som ? "🔊" : "🔇";

// ---------------- janelas ----------------
let aoFecharJanela = null;
function abrirJanela(html, ligar, aoFechar = null) {
  aoFecharJanela = aoFechar;
  $("#janela-conteudo").innerHTML = html;
  $("#janela").hidden = false;
  ligar?.($("#janela-conteudo"));
  $("#janela-conteudo").querySelector("button")?.focus();
}
function fecharJanela() {
  if ($("#janela").hidden) return;
  $("#janela").hidden = true;
  const f = aoFecharJanela;
  aoFecharJanela = null;
  f?.();
}

// ---------------- início ----------------
$("#campo-apelido").value = jogo.apelido;
$("#botao-comecar").addEventListener("click", () => {
  const apelido = $("#campo-apelido").value.trim().slice(0, 16) || "Motorista";
  jogo.apelido = apelido;
  guardar();
  som.buzina(jogo.equipado.buzina);
  mostrarTela("fases");
});
$("#campo-apelido").addEventListener("keydown", e => { if (e.key === "Enter") $("#botao-comecar").click(); });

// ---------------- lista de fases ----------------
// Modo de teste (só neste navegador): ?liberar abre todas as fases, ?bloquear volta ao normal.
const CHAVE_LIBERAR = "motorista-da-ilha:liberar-tudo";
{
  const q = new URLSearchParams(location.search);
  try {
    if (q.has("liberar")) localStorage.setItem(CHAVE_LIBERAR, "1");
    if (q.has("bloquear")) localStorage.removeItem(CHAVE_LIBERAR);
  } catch { /* navegador sem armazenamento */ }
}
const modoTeste = (() => { try { return localStorage.getItem(CHAVE_LIBERAR) === "1"; } catch { return false; } })();
if (modoTeste) document.body.classList.add("modo-teste");

function faseLiberada(i) {
  return modoTeste || i === 0 || (jogo.estrelas[catalogo.fases[i - 1].id] || 0) > 0;
}


// Lista de fases: cada nível é uma ilha com uma trilha ligando as fases.
const DECORACAO_ILHA = { 1: ["🏠", "🌳", "🏡", "🌻", "🌳"], 2: ["🚦", "🌴", "🛣️", "🌴", "⛽"], 3: ["🏢", "🏙️", "🏬", "🌳", "🏛️"] };
const colunasTrilha = () => (matchMedia("(max-width: 520px)").matches ? 3 : 4);
const ALTURA_LINHA = 150;

function renderFases() {
  $("#nome-motorista").textContent = jogo.apelido || "motorista";
  const caixa = $("#lista-niveis");
  caixa.innerHTML = "";
  const cols = colunasTrilha();
  let marcouProxima = false;
  for (const nivel of catalogo.niveis) {
    const fases = catalogo.fases.map((f, i) => ({ ...f, i })).filter(f => f.nivel === nivel.nivel);
    const liberado = faseLiberada(fases[0].i);
    const soma = fases.reduce((t, f) => t + (jogo.estrelas[f.id] || 0), 0);
    const concluido = jogo.niveisConcluidos.includes(nivel.nivel);
    const nos = [...fases, { trofeu: true }];
    const linhas = Math.ceil(nos.length / cols);
    const pos = nos.map((_, k) => {
      const r = Math.floor(k / cols);
      let c = k % cols;
      if (r % 2) c = cols - 1 - c;                       // trilha em zigue-zague
      return { x: ((c + 0.5) / cols) * 1000, y: r * ALTURA_LINHA + ALTURA_LINHA / 2 };
    });
    let d = `M ${pos[0].x} ${pos[0].y}`;
    for (let k = 1; k < pos.length; k++) {
      const a = pos[k - 1], b = pos[k];
      if (a.y === b.y) d += ` L ${b.x} ${b.y}`;
      else { const lado = a.x > 500 ? 1 : -1; d += ` C ${a.x + lado * 160} ${a.y}, ${b.x + lado * 160} ${b.y}, ${b.x} ${b.y}`; }
    }
    const altura = linhas * ALTURA_LINHA;
    const deco = DECORACAO_ILHA[nivel.nivel] || [];
    const sec = document.createElement("section");
    sec.className = `ilha ilha-${nivel.nivel}` + (liberado ? "" : " bloqueado");
    sec.innerHTML = `
      <div class="nivel-cabecalho">
        <span class="nivel-icone" aria-hidden="true">${nivel.icone}</span>
        <div><h3>Nível ${nivel.nivel}: ${nivel.nome}</h3><p>${nivel.regiao} · Conceito: <b>${nivel.conceito}</b></p></div>
        <span class="selo">${liberado ? "" : "🔒 "}⭐ ${soma}/${fases.length * 3}</span>
      </div>
      <div class="trilha" style="height:${altura}px">
        <svg class="caminho" viewBox="0 0 1000 ${altura}" preserveAspectRatio="none" aria-hidden="true">
          <path d="${d}" class="caminho-borda"/><path d="${d}" class="caminho-meio"/>
        </svg>
        ${deco.map((e, k) => `<span class="deco" aria-hidden="true" style="left:${[6, 88, 48, 92, 4][k]}%;top:${[8, 30, 52, 82, 70][k]}%">${e}</span>`).join("")}
      </div>
      ${liberado ? "" : `<p class="aviso-bloqueio">🔒 Termine o nível ${nivel.nivel - 1} para chegar a esta ilha!</p>`}`;
    const trilha = sec.querySelector(".trilha");
    nos.forEach((f, k) => {
      const { x, y } = pos[k];
      if (f.trofeu) {
        const t = document.createElement("div");
        t.className = "no-trofeu" + (concluido ? " ganho" : "");
        t.style.left = x / 10 + "%"; t.style.top = y + "px";
        t.innerHTML = `<span aria-hidden="true">🏆</span><small>${concluido ? "Prêmio ganho!" : "Prêmio"}</small>`;
        t.title = "Termine todas as fases do nível para ganhar o prêmio";
        trilha.appendChild(t);
        return;
      }
      const ok = faseLiberada(f.i);
      const e = jogo.estrelas[f.id] || 0;
      const b = document.createElement("button");
      b.className = "no-fase" + (e ? " feita" : "");
      b.disabled = !ok;
      b.style.left = x / 10 + "%"; b.style.top = y + "px";
      const proxima = ok && !e && !marcouProxima;
      if (proxima) { marcouProxima = true; b.classList.add("proxima"); }
      b.setAttribute("aria-label", `Fase ${f.id}: ${f.nome}. ${ok ? `${e} de 3 estrelas` : "bloqueada"}`);
      b.innerHTML = `
        ${proxima ? `<span class="aqui" aria-hidden="true">${onibusMascoteSvg(aparenciaOnibus().cor)}</span>` : ""}
        <span class="bolha"><b>${ok ? f.id : "🔒"}</b></span>
        <span class="estrelas" aria-hidden="true">${[1, 2, 3].map(n => `<i class="${n <= e ? "on" : ""}">★</i>`).join("")}</span>
        <span class="nome">${f.nome}</span>`;
      b.addEventListener("click", () => abrirFase(f.id));
      trilha.appendChild(b);
    });
    caixa.appendChild(sec);
  }
  caixa.querySelector(".proxima")?.scrollIntoView({ block: "center", behavior: "instant" });
}
matchMedia("(max-width: 520px)").addEventListener("change", () => {
  if ($("#tela-fases").classList.contains("ativa")) renderFases();
});

// ---------------- fase ----------------
// Mapa 3D quando o aparelho aguenta; senão (ou com ?2d no endereço) o mapa 2D.
async function criarMapa(canvas) {
  if (!new URLSearchParams(location.search).has("2d")) {
    try {
      const { Mapa3D } = await import("./mapa3d.js");
      return new Mapa3D(canvas);
    } catch (e) {
      console.info("3D indisponível, usando o mapa 2D:", e?.message);
      const novo = canvas.cloneNode();        // canvas limpo, sem contexto WebGL
      canvas.replaceWith(novo);
      canvas = novo;
    }
  }
  document.body.classList.add("mapa-2d");
  return new Mapa(canvas);
}
// O 3D carrega em segundo plano: a tela inicial e a trilha aparecem sem esperar.
let mapa = { carregar() {}, reiniciar() {}, mostrarPrevia() {}, animarPasso: async () => false, comemorar() {} };
const mapaPronto = criarMapa($("#mapa")).then(m => (mapa = m));

// ----- prévia do caminho (linha fantasma antes de executar) -----
let timerPrevia = null;
let pedidoPrevia = 0;
function agendarPrevia() {
  clearTimeout(timerPrevia);
  pedidoPrevia++;
  mapa.mostrarPrevia(null);
  if (!fase || !editor.programa.length) return;
  const meu = pedidoPrevia;
  timerPrevia = setTimeout(async () => {
    try {
      const r = await api("/executar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fase: fase.id, programa: editor.programa, dia, previa: true }),
      });
      if (meu === pedidoPrevia && !executando && !resultado) mapa.mostrarPrevia(r.passos);
    } catch { /* programa incompleto ou sem internet: fica sem prévia */ }
  }, 350);
}
const editor = new Editor({
  paleta: $("#paleta"),
  programa: $("#programa"),
  contador: $("#contador-blocos"),
  aviso: $("#aviso-alvo"),
  aoMudar: programa => {
    resultado = null;
    finalizado = false;
    indicePasso = 0;
    mapa.reiniciar();
    editor.destacar(null);
    atualizarInfo();
    if (faseBase) {
      jogo.programas[faseBase.id] = programa;
      guardar();
    }
    agendarPrevia();
    atualizarControles();
  },
  aoAvisar: texto => falaGraca(texto, "alerta"),
  aoAdicionar: (no, el) => {
    // No celular o programa pode estar fora da tela: confirma que o bloco entrou.
    const r = el?.getBoundingClientRect();
    const barra = document.querySelector(".controles").getBoundingClientRect().top;
    if (r && r.top > 60 && r.bottom < Math.min(innerHeight, barra)) return;
    const dentro = editor.alvo !== "raiz" && editor.alvo !== no.id ? " (dentro)" : "";
    avisoRapido(`✅ ${BLOCOS[no.tipo].rotulo} entrou no programa${dentro} · ${contarBlocos(editor.programa)} blocos ↓`);
  },
});

let timerAviso = null;
function avisoRapido(texto) {
  const el = $("#aviso-rapido");
  el.textContent = texto;
  el.classList.add("mostrar");
  clearTimeout(timerAviso);
  timerAviso = setTimeout(() => el.classList.remove("mostrar"), 1400);
}

function aparenciaOnibus() {
  const cor = loja.find(i => i.id === jogo.equipado.onibus)?.cor || "#f5c400";
  const adesivo = loja.find(i => i.id === jogo.equipado.adesivo)?.icone || null;
  return { cor, adesivo };
}

function falaGraca(texto, tipo = "") {
  const el = $("#fala-graca");
  el.textContent = texto;
  $(".missao").classList.remove("aberta");
  const missao = $(".missao");
  missao.classList.remove("alerta", "festa");
  void missao.offsetWidth;
  if (tipo) missao.classList.add(tipo);
}

function atualizarInfo(passo) {
  const turno = passo ? passo.turno + (passo.acao === "condicao" ? 0 : 1) : 0;
  $("#info-turno").textContent = `⏱️ Turno ${turno}`;
  const estados = passo ? passo.passageiros : fase.passageiros.map(p => (p.origem ? "esperando" : "a_bordo"));
  const entregues = estados.filter(s => s === "entregue").length;
  $("#info-passageiros").textContent = `🧍 Entregues: ${entregues}/${estados.length}`;
}

// ----- dias da semana (fases com cenários) -----
function montarFaseDoDia() {
  const c = faseBase.cenarios?.[dia];
  fase = c ? { ...faseBase, ...c } : faseBase;
}

function renderDias() {
  const caixa = $("#dias");
  const lista = faseBase.cenarios || [];
  caixa.hidden = lista.length < 2;
  caixa.innerHTML = lista.length < 2 ? "" : `<span class="dias-rotulo">📅</span>` + lista.map((c, i) => {
    const st = statusDias?.[i];
    const marca = st ? (st.sucesso ? (st.estrelas === 3 ? " ✅" : " ⚠️") : " ❌") : "";
    return `<button class="dia${i === dia ? " ativo" : ""}" data-dia="${i}" aria-pressed="${i === dia}">${c.dia}${marca}</button>`;
  }).join("");
  caixa.querySelectorAll("[data-dia]").forEach(b => b.addEventListener("click", () => {
    if (executando) return;
    trocarDia(Number(b.dataset.dia));
    resultado = null;
    finalizado = false;
    editor.destacar(null);
    $("#info-bloco").textContent = "";
  }));
  caixa.querySelectorAll(".dia").forEach(b => (b.disabled = executando));
}

function trocarDia(i) {
  dia = i;
  montarFaseDoDia();
  mapa.carregar(fase, aparenciaOnibus());
  renderDias();
  atualizarInfo();
  agendarPrevia();
}

async function abrirFase(id) {
  try {
    [faseBase] = await Promise.all([api("/fases/" + encodeURIComponent(id)), mapaPronto]);
  } catch (e) {
    abrirJanela(`<div class="grande-emoji">🛠️</div><h2 id="janela-titulo">Ops!</h2><p>Não consegui carregar a fase. ${e.message}</p>
      <div class="acoes"><button class="botao" id="j-ok">Voltar</button></div>`,
      c => c.querySelector("#j-ok").addEventListener("click", fecharJanela));
    return;
  }
  nivelDica = 0;
  resultado = null;
  finalizado = false;
  dia = 0;
  statusDias = null;
  montarFaseDoDia();
  $("#fase-numero").textContent = fase.id;
  $("#fase-nome").textContent = fase.nome;
  $("#info-bloco").textContent = "";
  mostrarTela("fase");
  editor.configurar(fase);
  mapa.carregar(fase, aparenciaOnibus());
  renderDias();
  if (jogo.programas[fase.id]?.length) editor.carregarPrograma(jogo.programas[fase.id]);
  editor.travar(false);
  atualizarControles();
  atualizarInfo();

  const nivel = catalogo.niveis.find(n => n.nivel === fase.nivel);
  const primeiraDoNivel = catalogo.fases.find(f => f.nivel === fase.nivel).id === fase.id;
  const chaveIntro = "intro-" + fase.nivel;
  const mostrarMissao = () => falaGraca(`${fase.fala} Missão: ${fase.missao}`);
  if (primeiraDoNivel && !jogo.vistos[chaveIntro]) {
    jogo.vistos[chaveIntro] = true;
    guardar();
    falaGraca(fase.missao);
    const novos = (NOVOS_BLOCOS[fase.nivel] || []).map(t => BLOCOS[t]);
    abrirJanela(`<div class="graca-rosto" style="margin:0 auto 8px" aria-hidden="true">👩🏾‍🔧</div>
      <h2 id="janela-titulo">Nível ${nivel.nivel}: ${nivel.nome}</h2>
      <p>${nivel.fala_intro}</p>
      ${novos.length ? `<p class="blocos-novos">Blocos novos: ${novos.map(b => `<span class="chip ${b.cor}">${b.icone} ${b.rotulo}</span>`).join(" ")}</p>` : ""}
      <div class="acoes"><button class="botao verde grande" id="j-ok">Vamos lá!</button></div>`,
      c => c.querySelector("#j-ok").addEventListener("click", fecharJanela),
      () => {
        (NOVOS_BLOCOS[fase.nivel] || []).forEach(t => editor.destacarPaleta(t));
        if (fase.id === "1.1" && !jogo.vistos.tutorial) iniciarTutorial();
        else mostrarMissao();
      });
  } else if (fase.id === "1.1" && !jogo.vistos.tutorial) {
    iniciarTutorial();
  } else {
    mostrarMissao();
  }
}

$("#fala-graca").addEventListener("click", () => $(".missao").classList.toggle("aberta"));

// ----- execução -----
function atualizarControles() {
  $("#botao-executar").classList.toggle("chamando", !executando && !resultado && editor.programa.length > 0);
  $("#botao-executar").disabled = executando;
  $("#botao-passo").disabled = executando;
  $("#botao-dica").disabled = executando;
  $("#botao-limpar").disabled = executando;
  document.querySelectorAll("#dias .dia").forEach(b => (b.disabled = executando));
}

// No celular, leva a tela até o mapa para a criança ver o ônibus andando.
function mostrarMapa() {
  if (!telaEstreita()) return;
  const r = $(".painel-mapa").getBoundingClientRect();
  const topo = $(".topo").getBoundingClientRect().height;
  if (r.top < topo || r.bottom > innerHeight - 90) {
    scrollTo({ top: scrollY + r.top - topo - 8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
}

async function obterResultado() {
  if (!editor.programa.length) {
    falaGraca("O programa está vazio! Toque nos blocos para montar o caminho do ônibus.", "alerta");
    return false;
  }
  try {
    resultado = await api("/executar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fase: fase.id, programa: editor.programa, dia }),
    });
    indicePasso = 0;
    finalizado = false;
    if (resultado.dias) {
      statusDias = null;   // as marcas ✅/❌ dos dias só aparecem no fim da animação
      if (resultado.dia_mostrado !== dia) {
        trocarDia(resultado.dia_mostrado);
        falaGraca(`Vou te mostrar a ${resultado.dias[dia].nome}, porque nesse dia algo não deu certo. 👀`);
      } else {
        renderDias();
      }
    }
    mapa.reiniciar();
    mostrarMapa();
    return true;
  } catch (e) {
    falaGraca(e.message, "alerta");
    return false;
  }
}

async function tocarPasso(p) {
  editor.destacar(p.bloco);
  const no = editor.encontrar(p.bloco)?.no;
  $("#info-bloco").textContent = no ? `▶ ${descreverBloco(no)}` : "";
  const ok = await mapa.animarPasso(p, VELOCIDADES[velocidade]);
  if (!ok) return false;
  atualizarInfo(p);
  if (p.acao === "condicao") {
    $("#info-bloco").textContent = `${CONDICOES[p.cond].icone} ${CONDICOES[p.cond].texto} ${p.valor ? "Sim ✅" : "Não ❌"}`;
    return true;
  }
  if (p.acao === "batida") { som.freio(); setTimeout(() => som.buzina(jogo.equipado.buzina), 150); }
  else if (p.subiram?.length || p.desceram?.length) {
    som.embarque();
    const partes = [];
    if (p.subiram?.length) partes.push(`${p.subiram.join(", ")} subiu no ônibus!`);
    if (p.desceram?.length) partes.push(`${p.desceram.join(", ")} chegou!`);
    falaGraca(partes.join(" "));
  } else if (p.evento === "furou_sinal") {
    falaGraca("Eita! O ônibus furou o sinal vermelho! 🚦", "alerta");
  } else if (p.evento === "parada_errada") {
    falaGraca("Hmm, não tinha ninguém para subir ou descer aqui. 🤔", "alerta");
  } else if (p.evento === "esperou_verde") {
    falaGraca("O sinal estava verde e o ônibus ficou parado! Os carros de trás buzinaram. 📯", "alerta");
  }
  return true;
}

async function executar() {
  if (executando) return;
  executando = true;
  atualizarControles();
  editor.travar(true);
  const ok = await obterResultado();
  if (!ok) return pararExecucao();
  if (!executando) return;
  for (const p of resultado.passos) {
    if (!executando) return;
    if (!(await tocarPasso(p))) return;
  }
  finalizar();
}

async function passoAPasso() {
  if (executando) return;
  executando = true;           // já trava aqui: dois toques rápidos não disparam duas execuções
  atualizarControles();
  editor.travar(true);
  if (!resultado || finalizado) {
    if (!(await obterResultado())) return pararExecucao();
    if (!executando) return;
    falaGraca("Modo passo a passo: aperte de novo para o ônibus fazer o próximo bloco.");
  }
  const p = resultado.passos[indicePasso];
  if (!p) return finalizar();
  mostrarMapa();
  const ok = await tocarPasso(p);
  executando = false;
  atualizarControles();
  editor.travar(false);
  if (!ok) return;
  indicePasso++;
  if (indicePasso >= resultado.passos.length) finalizar();
}

function pararExecucao() {
  executando = false;
  editor.travar(false);
  atualizarControles();
}

function finalizar() {
  pararExecucao();
  if (!resultado || finalizado) return;
  finalizado = true;
  if (resultado.dias) { statusDias = resultado.dias; renderDias(); }
  if (!resultado.sucesso) {
    if (resultado.bloco) editor.piscar(resultado.bloco);
    falaGraca(`${resultado.mensagem} Ajuste o programa e tente de novo. Errar faz parte de programar!`, "alerta");
    return;
  }
  editor.destacar(null);
  $("#info-bloco").textContent = "";
  mapa.comemorar();
  som.sucesso();
  const recompensa = premiar(resultado.estrelas);
  mostrarResultado(recompensa);
}

function premiar(estrelas) {
  const antes = jogo.estrelas[fase.id] || 0;
  const passes = Math.max(0, estrelas - antes) * 10;
  jogo.estrelas[fase.id] = Math.max(antes, estrelas);
  jogo.passes += passes;
  let nivelConcluido = null;
  const doNivel = catalogo.fases.filter(f => f.nivel === fase.nivel);
  if (doNivel.every(f => jogo.estrelas[f.id] > 0) && !jogo.niveisConcluidos.includes(fase.nivel)) {
    nivelConcluido = catalogo.niveis.find(n => n.nivel === fase.nivel);
    jogo.niveisConcluidos.push(fase.nivel);
    jogo.passes += 50;
    for (const item of nivelConcluido.itens_exclusivos) {
      if (!jogo.itens.includes(item)) jogo.itens.push(item);
    }
  }
  guardar();
  return { passes, nivelConcluido, melhorou: estrelas > antes };
}

function proximaFase() {
  const i = catalogo.fases.findIndex(f => f.id === fase.id);
  return catalogo.fases[i + 1] || null;
}

function mostrarResultado({ passes, nivelConcluido }) {
  const e = resultado.estrelas;
  const prox = proximaFase();
  const estrelasHtml = [1, 2, 3].map(i => `<span class="${i <= e ? "acesa" : "apagada"}" style="--i:${i}">⭐</span>`).join("");
  falaGraca(resultado.mensagem, "festa");
  abrirJanela(`
    <h2 id="janela-titulo">Missão cumprida!</h2>
    ${resultado.dias ? `<p class="dias-resumo">${resultado.dias.map(d => `${d.nome} ${d.estrelas === 3 ? "✅" : "⚠️"}`).join(" · ")}</p>` : ""}
    <div class="estrelas-grandes" aria-label="${e} de 3 estrelas">${estrelasHtml}</div>
    <p>${resultado.mensagem}</p>
    <p class="ganho">${passes ? `+${passes} passes 🎫` : "Sem passes novos desta vez (você já tinha essas estrelas)."}</p>
    <div class="acoes">
      ${e < 3 ? `<button class="botao amarelo" data-acao="repetir">↺ Buscar 3 estrelas</button>` : ""}
      ${prox && !nivelConcluido ? `<button class="botao verde grande" data-acao="proxima">Próxima fase ▶</button>` : ""}
      ${nivelConcluido ? `<button class="botao verde grande" data-acao="nivel">Ver prêmio 🏆</button>` : ""}
      <button class="botao" data-acao="fases">🗺️ Fases</button>
    </div>`, c => {
    c.querySelectorAll("[data-acao]").forEach(b => b.addEventListener("click", () => {
      fecharJanela();
      const acao = b.dataset.acao;
      if (acao === "proxima") abrirFase(prox.id);
      else if (acao === "fases") mostrarTela("fases");
      else if (acao === "nivel") mostrarNivelConcluido(nivelConcluido, prox);
      else { mapa.reiniciar(); resultado = null; finalizado = false; atualizarInfo(); }
    }));
  });
}

function mostrarNivelConcluido(nivel, prox) {
  const itens = nivel.itens_exclusivos.map(id => loja.find(i => i.id === id)).filter(Boolean);
  som.sucesso();
  abrirJanela(`
    <div class="grande-emoji">🏆</div>
    <h2 id="janela-titulo">Nível ${nivel.nome} concluído!</h2>
    <p class="ganho">+50 passes 🎫</p>
    <p><b>Itens exclusivos liberados na Garagem:</b><br>${itens.map(i => `${i.icone} ${i.nome}`).join("<br>")}</p>
    <div class="graca-fala grande"><div class="graca-rosto" aria-hidden="true">💡</div><p>${nivel.curiosidade}</p></div>
    <div class="acoes">
      <button class="botao" data-acao="garagem">🏠 Garagem</button>
      ${prox ? `<button class="botao verde grande" data-acao="proxima">Próximo nível ▶</button>` : ""}
      <button class="botao" data-acao="fases">🗺️ Fases</button>
    </div>`, c => {
    c.querySelectorAll("[data-acao]").forEach(b => b.addEventListener("click", () => {
      fecharJanela();
      if (b.dataset.acao === "proxima") abrirFase(prox.id);
      else mostrarTela(b.dataset.acao);
    }));
  });
}

$("#botao-executar").addEventListener("click", executar);
$("#botao-passo").addEventListener("click", passoAPasso);
$("#botao-reiniciar").addEventListener("click", () => {
  pararExecucao();
  resultado = null;
  finalizado = false;
  mapa.reiniciar();
  editor.destacar(null);
  $("#info-bloco").textContent = "";
  atualizarInfo();
  agendarPrevia();
});
$("#botao-limpar").addEventListener("click", () => editor.limpar());
function mostrarVelocidade() {
  const [ico, txt] = NOMES_VELOCIDADE[velocidade];
  $("#botao-velocidade .ico").textContent = ico;
  $("#botao-velocidade .txt").textContent = txt;
  $("#botao-velocidade").setAttribute("aria-label", `Velocidade: ${txt}. Toque para trocar.`);
}
$("#botao-velocidade").addEventListener("click", () => {
  const ordem = Object.keys(VELOCIDADES);
  velocidade = ordem[(ordem.indexOf(velocidade) + 1) % ordem.length];
  jogo.velocidade = velocidade;
  guardar();
  mostrarVelocidade();
  som.clique();
});
mostrarVelocidade();

$("#botao-dica").addEventListener("click", async () => {
  nivelDica = Math.min(nivelDica + 1, 3);
  try {
    const d = await api(`/dica/${encodeURIComponent(fase.id)}?n=${nivelDica}`);
    falaGraca("💡 " + d.texto);
    if (d.bloco) editor.destacarPaleta(d.bloco);
  } catch (e) {
    falaGraca(e.message, "alerta");
  }
});

// ----- tutorial da primeira fase -----
const PASSOS_TUTORIAL = [
  { alvo: ".painel-mapa", texto: "Este é o mapa da cidade. O ônibus amarelo é o Ludovico, e a criança desce no ponto tracejado, na frente da escola 🏫." },
  { alvo: ".painel-blocos", texto: "Aqui ficam os blocos de comando. Toque em um bloco (ou arraste) para colocar no programa." },
  { alvo: ".painel-programa", texto: "Esta é a área do programa. O ônibus faz os blocos na ordem, da esquerda para a direita." },
  { alvo: ".controles", texto: "Quando terminar, aperte Executar! Se quiser ver bloco por bloco, use o Passo a passo. E se travar, peça uma Dica." },
];
let passoTutorial = 0;

function iniciarTutorial() {
  passoTutorial = 0;
  $("#tutorial").hidden = false;
  mostrarPassoTutorial();
}

function mostrarPassoTutorial() {
  document.querySelectorAll(".destaque-tutorial").forEach(el => el.classList.remove("destaque-tutorial"));
  const p = PASSOS_TUTORIAL[passoTutorial];
  if (!p) {
    $("#tutorial").hidden = true;
    jogo.vistos.tutorial = true;
    guardar();
    falaGraca(`${fase.fala} Missão: ${fase.missao}`);
    return;
  }
  const alvo = $(p.alvo);
  alvo.classList.add("destaque-tutorial");
  alvo.scrollIntoView({ block: "center", behavior: "smooth" });
  $("#tutorial-texto").textContent = p.texto;
  $("#tutorial-proximo").textContent = passoTutorial === PASSOS_TUTORIAL.length - 1 ? "Vamos dirigir!" : "Entendi!";
}

$("#tutorial-proximo").addEventListener("click", () => { passoTutorial++; mostrarPassoTutorial(); });

// ---------------- garagem ----------------
const SLOT = { camisa: "camisa", acessorio: "acessorio", cracha: "cracha", onibus: "onibus", adesivo: "adesivo", buzina: "buzina" };
const OPCIONAIS = new Set(["acessorio", "cracha", "adesivo"]);
const ORDEM_CATEGORIAS = ["camisa", "acessorio", "cracha", "onibus", "adesivo", "buzina"];

function renderPreview() {
  $("#preview-avatar").innerHTML = avatarSvg(jogo.visual, jogo.equipado, loja);
  const cv = $("#preview-onibus");
  const c = cv.getContext("2d");
  c.clearRect(0, 0, cv.width, cv.height);
  c.fillStyle = "#6f7682";
  c.fillRect(0, 50, cv.width, 80);
  c.strokeStyle = "#ffd84d"; c.lineWidth = 4; c.setLineDash([18, 14]);
  c.beginPath(); c.moveTo(0, 90); c.lineTo(cv.width, 90); c.stroke(); c.setLineDash([]);
  const { cor, adesivo } = aparenciaOnibus();
  desenharOnibus(c, cv.width / 2, 90, 170, Math.PI / 2, cor, adesivo);
}

function opcoes(el, lista, atual, aoEscolher) {
  el.innerHTML = "";
  for (const o of lista) {
    const b = document.createElement("button");
    b.className = "opcao" + (o.texto ? " texto" : "") + (o.valor === atual ? " escolhida" : "");
    if (o.cor) b.style.background = o.cor;
    if (o.texto) b.textContent = o.texto;
    b.setAttribute("aria-label", o.rotulo || o.texto);
    b.addEventListener("click", () => { aoEscolher(o.valor); som.clique(); guardar(); renderGaragem(); });
    el.appendChild(b);
  }
}

function renderGaragem() {
  renderPreview();
  opcoes($("#opcoes-pele"), PELES.map((cor, i) => ({ cor, valor: i, rotulo: `Tom de pele ${i + 1}` })),
    jogo.visual.pele, v => (jogo.visual.pele = v));
  opcoes($("#opcoes-cabelo"), CABELOS.map(c => ({ texto: c.nome, valor: c.id })),
    jogo.visual.cabelo, v => (jogo.visual.cabelo = v));
  opcoes($("#opcoes-cor-cabelo"), CORES_CABELO.map((cor, i) => ({ cor, valor: cor, rotulo: `Cor de cabelo ${i + 1}` })),
    jogo.visual.corCabelo, v => (jogo.visual.corCabelo = v));
  opcoes($("#opcoes-cadeira"), [{ texto: "Não", valor: false }, { texto: "Sim ♿", valor: true }],
    jogo.visual.cadeira, v => (jogo.visual.cadeira = v));

  const caixa = $("#loja");
  caixa.innerHTML = "";
  const itens = [...loja].sort((a, b) => ORDEM_CATEGORIAS.indexOf(a.categoria) - ORDEM_CATEGORIAS.indexOf(b.categoria));
  for (const item of itens) {
    const tem = jogo.itens.includes(item.id) || (item.preco === 0 && !item.exclusivo_nivel);
    const equipado = jogo.equipado[SLOT[item.categoria]] === item.id;
    const b = document.createElement("button");
    b.className = "item-loja";
    let rodape;
    if (equipado) { b.classList.add("equipado"); rodape = OPCIONAIS.has(item.categoria) ? "Em uso (tirar)" : "Em uso"; }
    else if (tem) rodape = "Usar";
    else if (item.exclusivo_nivel) { b.classList.add("bloqueado"); rodape = `🔒 Conclua o nível ${item.exclusivo_nivel}`; }
    else { rodape = `🎫 ${item.preco}`; if (jogo.passes < item.preco) b.classList.add("caro"); }
    b.innerHTML = `<span class="icone" aria-hidden="true">${item.icone}</span><b>${item.nome}</b><span class="preco">${rodape}</span>`;
    b.addEventListener("click", () => clicarItem(item, tem, equipado));
    caixa.appendChild(b);
  }
}

function equipar(item) {
  const slot = SLOT[item.categoria];
  if (jogo.equipado[slot] === item.id && OPCIONAIS.has(item.categoria)) jogo.equipado[slot] = null;
  else jogo.equipado[slot] = item.id;
  if (item.categoria === "buzina") som.buzina(item.id);
  else som.clique();
  guardar();
  desenharMascotes();
  renderGaragem();
}

function clicarItem(item, tem, equipado) {
  if (tem) return equipar(item);
  if (item.exclusivo_nivel) {
    return abrirJanela(`<div class="grande-emoji">${item.icone}</div><h2 id="janela-titulo">${item.nome}</h2>
      <p>Este item é exclusivo! Conclua todas as fases do nível ${item.exclusivo_nivel} para ganhar.</p>
      <div class="acoes"><button class="botao" id="j-ok">Entendi</button></div>`,
      c => c.querySelector("#j-ok").addEventListener("click", fecharJanela));
  }
  if (jogo.passes < item.preco) {
    const faltam = item.preco - jogo.passes;
    return abrirJanela(`<div class="grande-emoji">${item.icone}</div><h2 id="janela-titulo">${item.nome}</h2>
      <p>Faltam <b>${faltam} passes</b>. Ganhe estrelas nas fases para juntar mais passes!</p>
      <div class="acoes"><button class="botao" id="j-ok">Vou juntar!</button></div>`,
      c => c.querySelector("#j-ok").addEventListener("click", fecharJanela));
  }
  abrirJanela(`<div class="grande-emoji">${item.icone}</div><h2 id="janela-titulo">${item.nome}</h2>
    <p>Trocar <b>${item.preco} passes</b> por este item? Você tem ${jogo.passes} passes.</p>
    <div class="acoes"><button class="botao" id="j-nao">Agora não</button><button class="botao verde" id="j-sim">Trocar 🎫</button></div>`,
    c => {
      c.querySelector("#j-nao").addEventListener("click", fecharJanela);
      c.querySelector("#j-sim").addEventListener("click", () => {
        jogo.passes -= item.preco;
        jogo.itens.push(item.id);
        fecharJanela();
        equipar(item);
      });
    });
}

$("#botao-testar-buzina").addEventListener("click", () => som.buzina(jogo.equipado.buzina));
document.addEventListener("keydown", e => { if (e.key === "Escape") fecharJanela(); });

// ---------------- partida ----------------
function desenharMascotes() {
  document.querySelectorAll("[data-mascote]").forEach(el => (el.innerHTML = onibusMascoteSvg(aparenciaOnibus().cor)));
}

async function iniciar() {
  atualizarPasses();
  desenharMascotes();
  try {
    [catalogo, loja] = await Promise.all([api("/fases"), api("/loja")]);
    desenharMascotes();
  } catch (e) {
    abrirJanela(`<div class="grande-emoji">🛠️</div><h2 id="janela-titulo">Garagem fechada</h2>
      <p>Não consegui falar com o servidor do jogo. Verifique a internet e tente de novo.</p>
      <div class="acoes"><button class="botao verde" id="j-ok">Tentar de novo</button></div>`,
      c => c.querySelector("#j-ok").addEventListener("click", () => location.reload()));
    return;
  }
  mostrarTela(jogo.apelido ? "fases" : "inicio");
}

iniciar();

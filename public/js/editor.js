// Editor de blocos: caixa de blocos (paleta) + área do programa.
// - Tocar/clicar num bloco da paleta adiciona ele ao programa.
// - Arrastar funciona com mouse (é só puxar) e com o dedo (segure um instante e arraste).
// - Arrastar um bloco do programa de volta para a caixa de blocos joga ele fora.
import { BLOCOS, CONDICOES, CONTEINERES, ORDEM_CONDICOES, contarBlocos } from "./blocos.js";

let sequencia = 0;
const novoId = () => "b" + (++sequencia);

const ATRASO_TOQUE = 220;   // ms segurando o dedo até começar a arrastar
const FOLGA_MOUSE = 6;      // px que o mouse precisa andar para virar arraste
const FOLGA_TOQUE = 10;     // px que o dedo pode tremer antes de virar rolagem

export class Editor {
  constructor({ paleta, programa, contador, aviso, aoMudar, aoAvisar, aoAdicionar }) {
    this.aoAdicionar = aoAdicionar || (() => {});
    this.elPaleta = paleta;
    this.elPrograma = programa;
    this.elContador = contador;
    this.elAviso = aviso;
    this.aoMudar = aoMudar || (() => {});
    this.aoAvisar = aoAvisar || (() => {});
    this.programa = [];
    this.alvo = "raiz";
    this.travado = false;
    this.pendente = null;        // toque/clique que ainda pode virar arraste
    this.arrastando = null;      // { novo: "seguir" } ou { mover: "b3" }
    this.ignorarCliqueAte = 0;
    this.marcador = document.createElement("div");
    this.marcador.className = "marcador";
    this.ligarArrastar();
    this.elAviso?.querySelector("button")?.addEventListener("click", () => { this.alvo = "raiz"; this.render(); });
  }

  configurar(fase) {
    this.fase = fase;
    this.programa = [];
    this.alvo = "raiz";
    this.renderPaleta();
    this.render();
  }

  // ---------------- modelo ----------------
  encontrar(id, lista = this.programa) {
    for (let i = 0; i < lista.length; i++) {
      if (lista[i].id === id) return { lista, indice: i, no: lista[i] };
      if (lista[i].corpo) {
        const r = this.encontrar(id, lista[i].corpo);
        if (r) return r;
      }
    }
    return null;
  }

  lista(id) {
    if (id === "raiz") return this.programa;
    return this.encontrar(id)?.no.corpo || this.programa;
  }

  cabeMais() {
    const max = this.fase.max_blocos;
    if (max && contarBlocos(this.programa) >= max) {
      this.aoAvisar(`Nesta fase o limite é ${max} blocos. Tente usar o repetir para economizar!`);
      return false;
    }
    return true;
  }

  adicionar(tipo, listaId = this.alvo, indice = null) {
    if (this.travado || !this.cabeMais()) return;
    const no = { id: novoId(), tipo };
    if (tipo === "repetir") no.n = 2;
    if (tipo === "se") no.cond = ORDEM_CONDICOES[0];
    if (CONTEINERES.has(tipo)) no.corpo = [];
    const lista = this.lista(listaId);
    lista.splice(indice ?? lista.length, 0, no);
    if (CONTEINERES.has(tipo)) this.alvo = no.id;
    this.mudou();
    const el = this.elPrograma.querySelector(`[data-id="${no.id}"]`);
    el?.classList.add("chegou");
    this.aoAdicionar(no, el);
  }

  remover(id) {
    if (this.travado) return;
    const r = this.encontrar(id);
    if (!r) return;
    r.lista.splice(r.indice, 1);
    if (this.alvo === id || !this.encontrar(this.alvo)) this.alvo = "raiz";
    this.mudou();
  }

  mover(id, listaId, indice) {
    if (this.travado || id === listaId) return;
    const r = this.encontrar(id);
    if (!r) return;
    if (listaId !== "raiz" && r.no.corpo && this.encontrar(listaId, r.no.corpo)) return; // não entra em si mesmo
    const destino = this.lista(listaId);
    if (destino === r.lista && r.indice < indice) indice--;
    r.lista.splice(r.indice, 1);
    destino.splice(indice, 0, r.no);
    this.mudou();
  }

  alterarN(id, delta) {
    if (this.travado) return;
    const r = this.encontrar(id);
    if (!r) return;
    r.no.n = Math.min(20, Math.max(1, r.no.n + delta));
    this.mudou();
  }

  trocarCondicao(id) {
    if (this.travado) return;
    const r = this.encontrar(id);
    if (!r) return;
    const i = ORDEM_CONDICOES.indexOf(r.no.cond);
    r.no.cond = ORDEM_CONDICOES[(i + 1) % ORDEM_CONDICOES.length];
    this.mudou();
  }

  limpar() {
    if (this.travado) return;
    this.programa = [];
    this.alvo = "raiz";
    this.mudou();
  }

  // Carrega um programa salvo, descartando o que não vale nesta fase.
  carregarPrograma(programa) {
    const liberados = new Set(this.fase.blocos_liberados);
    const copiar = l => (Array.isArray(l) ? l : [])
      .filter(b => b && liberados.has(b.tipo))
      .map(b => {
        const no = { id: novoId(), tipo: b.tipo };
        if (b.tipo === "repetir") no.n = Math.min(20, Math.max(1, Number(b.n) || 2));
        if (b.tipo === "se") no.cond = CONDICOES[b.cond] ? b.cond : ORDEM_CONDICOES[0];
        if (CONTEINERES.has(b.tipo)) no.corpo = copiar(b.corpo);
        return no;
      });
    this.programa = copiar(programa);
    this.alvo = "raiz";
    this.mudou();
  }

  mudou() {
    this.render();
    this.aoMudar(this.programa);
  }

  travar(v) {
    this.travado = v;
    this.elPrograma.classList.toggle("travado", v);
    this.elPaleta.querySelectorAll(".bloco").forEach(b => b.classList.toggle("desabilitado", v));
    if (v) this.cancelarArraste();
  }

  // ---------------- desenho ----------------
  conteudoBloco(tipo) {
    const d = BLOCOS[tipo];
    return `<span class="icone" aria-hidden="true">${d.icone}</span>
            <span class="rotulo">${d.rotulo}<span class="codigo">${d.codigo}</span></span>`;
  }

  renderPaleta() {
    this.elPaleta.innerHTML = "";
    for (const tipo of this.fase.blocos_liberados) {
      const b = document.createElement("button");
      b.className = `bloco na-paleta ${BLOCOS[tipo].cor}`;
      b.dataset.tipo = tipo;
      b.innerHTML = this.conteudoBloco(tipo);
      b.setAttribute("aria-label", `Adicionar ${BLOCOS[tipo].rotulo}`);
      b.addEventListener("click", () => {
        if (performance.now() < this.ignorarCliqueAte) return;
        this.adicionar(tipo);
      });
      this.elPaleta.appendChild(b);
    }
  }

  render() {
    this.elPrograma.innerHTML = "";
    this.renderLista(this.programa, this.elPrograma);
    this.elPrograma.classList.toggle("vazia", this.programa.length === 0);
    const total = contarBlocos(this.programa);
    const max = this.fase?.max_blocos;
    const partes = [`Blocos: ${total}${max ? ` / máx. ${max}` : ""}`];
    if (this.fase) partes.push(`⭐⭐⭐ com até ${this.fase.blocos_ideais}`);
    this.elContador.textContent = partes.join(" · ");
    this.elContador.classList.toggle("estourou", !!max && total >= max);
    if (this.elAviso) {
      const alvo = this.alvo !== "raiz" && this.encontrar(this.alvo)?.no;
      this.elAviso.hidden = !alvo;
      if (alvo) {
        this.elAviso.querySelector("span").textContent =
          `Os blocos novos vão entrar dentro do ${alvo.tipo === "se" ? "Se" : "Repetir"}.`;
      }
    }
  }

  renderLista(lista, el) {
    for (const no of lista) el.appendChild(this.renderNo(no));
  }

  botaoRemover(id) {
    const remover = document.createElement("button");
    remover.className = "remover";
    remover.textContent = "✕";
    remover.setAttribute("aria-label", "Tirar este bloco");
    remover.addEventListener("click", e => { e.stopPropagation(); this.remover(id); });
    return remover;
  }

  renderNo(no) {
    const item = document.createElement("div");
    item.className = "item-programa";
    item.dataset.id = no.id;

    if (CONTEINERES.has(no.tipo)) {
      const caixa = document.createElement("div");
      caixa.className = `conteiner-caixa ${BLOCOS[no.tipo].cor}`;
      const cab = document.createElement("div");
      cab.className = `bloco ${BLOCOS[no.tipo].cor}`;
      cab.dataset.bloco = no.id;
      if (no.tipo === "repetir") {
        cab.innerHTML = `<span class="icone" aria-hidden="true">🔁</span>
          <span class="rotulo">Repetir</span>
          <span class="contador-n"><button data-d="-1" aria-label="Menos uma vez">−</button><b>${no.n}</b><button data-d="1" aria-label="Mais uma vez">+</button></span>
          <span>vezes</span>`;
        cab.querySelectorAll("button").forEach(b =>
          b.addEventListener("click", e => { e.stopPropagation(); this.alterarN(no.id, Number(b.dataset.d)); }));
      } else {
        const c = CONDICOES[no.cond];
        cab.innerHTML = `<span class="icone" aria-hidden="true">❓</span>
          <span class="rotulo">Se</span>
          <button class="cond-botao" aria-label="Trocar a pergunta. Agora: ${c.texto}" title="Toque para trocar a pergunta">
            <span aria-hidden="true">${c.icone}</span> ${c.texto} <span class="troca" aria-hidden="true">⇄</span></button>`;
        cab.querySelector(".cond-botao").addEventListener("click", e => { e.stopPropagation(); this.trocarCondicao(no.id); });
      }
      cab.appendChild(this.botaoRemover(no.id));
      const lista = document.createElement("div");
      lista.className = "lista";
      lista.dataset.pai = no.id;
      lista.dataset.vazio = no.tipo === "se" ? "Se for sim, o ônibus faz o que estiver aqui" : "Coloque blocos aqui dentro";
      if (this.alvo === no.id) lista.classList.add("alvo");
      lista.classList.toggle("vazia", no.corpo.length === 0);
      lista.addEventListener("click", e => {
        if (e.target !== lista) return;
        e.stopPropagation();
        this.alvo = this.alvo === no.id ? "raiz" : no.id;
        this.render();
      });
      this.renderLista(no.corpo, lista);
      caixa.append(cab, lista);
      item.appendChild(caixa);
    } else {
      const b = document.createElement("div");
      b.className = `bloco ${BLOCOS[no.tipo].cor}`;
      b.dataset.bloco = no.id;
      b.innerHTML = this.conteudoBloco(no.tipo);
      b.appendChild(this.botaoRemover(no.id));
      item.appendChild(b);
    }
    return item;
  }

  // ---------------- arrastar e soltar (mouse e toque) ----------------
  ligarArrastar() {
    this.elPrograma.addEventListener("click", e => {
      if (e.target === this.elPrograma && this.alvo !== "raiz") { this.alvo = "raiz"; this.render(); }
    });

    const inicio = (e, x, y, toque) => {
      if (this.travado || this.arrastando) return;
      // Botões dentro do bloco (✕, +, −, trocar pergunta) não arrastam.
      const botao = e.target.closest("button");
      if (botao && !botao.classList.contains("na-paleta")) return;
      const daPaleta = e.target.closest(".bloco.na-paleta");
      const doPrograma = !daPaleta && e.target.closest(".item-programa");
      if (!daPaleta && !doPrograma) return;
      const origem = daPaleta || doPrograma;
      this.pendente = {
        x, y, toque, origem,
        dados: daPaleta ? { novo: daPaleta.dataset.tipo } : { mover: doPrograma.dataset.id },
        timer: toque ? setTimeout(() => this.comecarArraste(), ATRASO_TOQUE) : null,
      };
    };
    const mover = (x, y) => {
      if (this.arrastando) return this.moverArraste(x, y);
      const p = this.pendente;
      if (!p) return;
      const dist = Math.hypot(x - p.x, y - p.y);
      if (p.toque && dist > FOLGA_TOQUE) this.cancelarPendente();          // virou rolagem da página
      else if (!p.toque && dist > FOLGA_MOUSE) { this.comecarArraste(); this.moverArraste(x, y); }
    };
    const fim = (x, y) => {
      if (this.arrastando) return this.soltar(x, y);
      this.cancelarPendente();
    };

    for (const area of [this.elPaleta, this.elPrograma]) {
      area.addEventListener("mousedown", e => { if (e.button === 0) inicio(e, e.clientX, e.clientY, false); });
      area.addEventListener("touchstart", e => {
        if (e.touches.length === 1) inicio(e, e.touches[0].clientX, e.touches[0].clientY, true);
      }, { passive: true });
      area.addEventListener("contextmenu", e => { if (e.target.closest(".bloco, .item-programa")) e.preventDefault(); });
    }
    document.addEventListener("mousemove", e => {
      if (this.pendente || this.arrastando) { mover(e.clientX, e.clientY); if (this.arrastando) e.preventDefault(); }
    });
    document.addEventListener("mouseup", e => fim(e.clientX, e.clientY));
    document.addEventListener("touchmove", e => {
      if (!this.pendente && !this.arrastando) return;
      const t = e.touches[0];
      if (this.arrastando) e.preventDefault();   // enquanto arrasta, a página não rola
      mover(t.clientX, t.clientY);
    }, { passive: false });
    document.addEventListener("touchend", e => {
      if (!this.pendente && !this.arrastando) return;
      const t = e.changedTouches[0];
      if (this.arrastando) e.preventDefault();   // evita o "clique fantasma" depois do arraste
      fim(t.clientX, t.clientY);
    }, { passive: false });
    document.addEventListener("touchcancel", () => this.cancelarArraste());
    window.addEventListener("blur", () => this.cancelarArraste());
  }

  cancelarPendente() {
    if (this.pendente?.timer) clearTimeout(this.pendente.timer);
    this.pendente = null;
  }

  comecarArraste() {
    const p = this.pendente;
    if (!p || this.travado) return this.cancelarPendente();
    if (p.timer) clearTimeout(p.timer);
    this.pendente = null;
    const fonte = p.dados.novo ? p.origem : p.origem.querySelector(".bloco, .conteiner-caixa");
    const r = fonte.getBoundingClientRect();
    const fantasma = fonte.cloneNode(true);
    fantasma.classList.add("fantasma");
    fantasma.style.width = Math.min(r.width, 320) + "px";
    document.body.appendChild(fantasma);
    this.arrastando = { ...p.dados, fantasma, dx: p.x - r.left, dy: p.y - r.top, x0: p.x, y0: p.y, andou: false, toque: p.toque, origem: p.origem };
    if (p.dados.mover) p.origem.classList.add("arrastando");
    document.body.classList.add("arrastando-bloco");
    if (p.toque) navigator.vibrate?.(12);
    this.moverArraste(p.x, p.y);
    this.autoRolagem();
  }

  moverArraste(x, y) {
    const a = this.arrastando;
    if (!a) return;
    a.x = x; a.y = y;
    if (Math.hypot(x - a.x0, y - a.y0) > FOLGA_TOQUE) a.andou = true;
    a.fantasma.style.transform = `translate(${x - Math.min(a.dx, 60)}px, ${y - a.dy - (a.toque ? 40 : 0)}px) rotate(-3deg)`;

    const el = document.elementFromPoint(x, y);
    const naPaleta = !!el?.closest(".painel-blocos");
    this.elPaleta.classList.toggle("lixeira-ativa", naPaleta && !!a.mover);
    let lista = el?.closest(".lista");
    if (lista && !this.elPrograma.contains(lista)) lista = null;
    if (!lista && el?.closest(".painel-programa")) lista = this.elPrograma;
    if (lista && a.mover) {
      const arrastado = this.elPrograma.querySelector(`[data-id="${a.mover}"]`);
      if (arrastado?.contains(lista)) lista = null;
    }
    if (!lista) { this.marcador.remove(); delete this.marcador.dataset.lista; return; }
    const indice = this.indiceNaLista(lista, x, y);
    const filhos = this.filhos(lista);
    lista.insertBefore(this.marcador, filhos[indice] || null);
    this.marcador.dataset.lista = lista.dataset.pai;
    this.marcador.dataset.indice = indice;
  }

  // Rola a página quando o bloco arrastado chega perto da borda da tela.
  autoRolagem() {
    const passo = () => {
      const a = this.arrastando;
      if (!a) return;
      const barra = document.querySelector(".controles")?.getBoundingClientRect();
      const baixo = barra && getComputedStyle(document.querySelector(".controles")).position === "fixed" ? barra.top : innerHeight;
      if (a.y > baixo - 50) window.scrollBy(0, 12);
      else if (a.y < 120) window.scrollBy(0, -12);
      requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  soltar(x, y) {
    const a = this.arrastando;
    const listaId = this.marcador.isConnected ? this.marcador.dataset.lista : null;
    const indice = Number(this.marcador.dataset.indice ?? 0);
    const lixo = this.elPaleta.classList.contains("lixeira-ativa");
    this.cancelarArraste();
    this.ignorarCliqueAte = performance.now() + 400;
    if (a.novo && !a.andou) return this.adicionar(a.novo);   // segurou sem arrastar = toque normal
    if (!a.andou) return;
    if (a.mover && lixo) return this.remover(a.mover);
    if (listaId == null) return;
    if (a.novo) this.adicionar(a.novo, listaId, indice);
    else this.mover(a.mover, listaId, indice);
  }

  cancelarArraste() {
    this.cancelarPendente();
    if (this.arrastando) {
      this.arrastando.fantasma.remove();
      this.arrastando = null;
    }
    document.body.classList.remove("arrastando-bloco");
    this.marcador.remove();
    delete this.marcador.dataset.lista;
    delete this.marcador.dataset.indice;
    this.elPaleta.classList.remove("lixeira-ativa");
    this.elPrograma.querySelectorAll(".arrastando").forEach(el => el.classList.remove("arrastando"));
  }

  filhos(lista) {
    return [...lista.children].filter(el => el.classList.contains("item-programa"));
  }

  indiceNaLista(lista, x, y) {
    const filhos = this.filhos(lista);
    const horizontal = lista.classList.contains("lista-raiz");
    for (let i = 0; i < filhos.length; i++) {
      const r = filhos[i].getBoundingClientRect();
      if (horizontal) {
        if (y < r.top) return i;
        if (y <= r.bottom && x < r.left + r.width / 2) return i;
      } else if (y < r.top + r.height / 2) {
        return i;
      }
    }
    return filhos.length;
  }

  // ---------------- destaque durante a execução ----------------
  destacar(id) {
    this.elPrograma.querySelectorAll(".executando").forEach(el => el.classList.remove("executando"));
    if (!id) return;
    const el = this.elPrograma.querySelector(`[data-bloco="${id}"]`);
    if (!el) return;
    el.classList.add("executando");
    // Rola só a caixa do programa (nunca a página, para o mapa continuar à vista).
    const caixa = this.elPrograma;
    if (caixa.scrollHeight > caixa.clientHeight) {
      const r = el.getBoundingClientRect(), c = caixa.getBoundingClientRect();
      if (r.top < c.top) caixa.scrollTop -= c.top - r.top + 8;
      else if (r.bottom > c.bottom) caixa.scrollTop += r.bottom - c.bottom + 8;
    }
  }

  piscar(id) {
    const el = this.elPrograma.querySelector(`[data-bloco="${id}"]`);
    if (!el) return;
    el.classList.remove("pisca");
    void el.offsetWidth;
    el.classList.add("pisca");
  }

  destacarPaleta(tipo) {
    const el = this.elPaleta.querySelector(`[data-tipo="${tipo}"]`);
    if (!el) return;
    el.classList.remove("destaque-dica");
    void el.offsetWidth;
    el.classList.add("destaque-dica");
  }
}

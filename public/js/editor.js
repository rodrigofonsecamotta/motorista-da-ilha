// Editor de blocos: caixa de blocos (paleta) + área do programa com arrastar e soltar.
// Também funciona só com toques: tocar num bloco da paleta adiciona ele ao programa.
import { BLOCOS, contarBlocos } from "./blocos.js";

let sequencia = 0;
const novoId = () => "b" + (++sequencia);

export class Editor {
  constructor({ paleta, programa, contador, aoMudar, aoAvisar }) {
    this.elPaleta = paleta;
    this.elPrograma = programa;
    this.elContador = contador;
    this.aoMudar = aoMudar || (() => {});
    this.aoAvisar = aoAvisar || (() => {});
    this.programa = [];
    this.alvo = "raiz";
    this.travado = false;
    this.arrastando = null;      // { novo: "seguir" } ou { mover: "b3" }
    this.marcador = document.createElement("div");
    this.marcador.className = "marcador";
    this.ligarArrastar();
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
    if (tipo === "repetir") { no.n = 2; no.corpo = []; }
    const lista = this.lista(listaId);
    lista.splice(indice ?? lista.length, 0, no);
    if (tipo === "repetir") this.alvo = no.id;
    this.mudou();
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

  limpar() {
    if (this.travado) return;
    this.programa = [];
    this.alvo = "raiz";
    this.mudou();
  }

  carregarPrograma(programa) {
    const copiar = l => l.map(b => ({ ...b, id: novoId(), corpo: b.corpo ? copiar(b.corpo) : undefined }));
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
  }

  // ---------------- desenho ----------------
  conteudoBloco(tipo) {
    const d = BLOCOS[tipo];
    return `<span class="icone" aria-hidden="true">${d.icone}</span>
            <span class="rotulo">${d.rotulo}<br><span class="codigo">${d.codigo}</span></span>`;
  }

  renderPaleta() {
    this.elPaleta.innerHTML = "";
    for (const tipo of this.fase.blocos_liberados) {
      const b = document.createElement("button");
      b.className = `bloco na-paleta ${BLOCOS[tipo].cor}`;
      b.draggable = true;
      b.dataset.tipo = tipo;
      b.innerHTML = this.conteudoBloco(tipo);
      b.setAttribute("aria-label", `Adicionar ${BLOCOS[tipo].rotulo}`);
      b.addEventListener("click", () => this.adicionar(tipo));
      b.addEventListener("dragstart", e => {
        if (this.travado) return e.preventDefault();
        this.arrastando = { novo: tipo };
        e.dataTransfer.setData("text/plain", tipo);
        e.dataTransfer.effectAllowed = "copy";
      });
      b.addEventListener("dragend", () => this.fimArrastar());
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
  }

  renderLista(lista, el) {
    for (const no of lista) el.appendChild(this.renderNo(no));
  }

  renderNo(no) {
    const item = document.createElement("div");
    item.className = "item-programa";
    item.dataset.id = no.id;
    item.draggable = true;
    item.addEventListener("dragstart", e => {
      e.stopPropagation();
      if (this.travado) return e.preventDefault();
      this.arrastando = { mover: no.id };
      e.dataTransfer.setData("text/plain", no.id);
      e.dataTransfer.effectAllowed = "move";
      requestAnimationFrame(() => item.classList.add("arrastando"));
    });
    item.addEventListener("dragend", () => this.fimArrastar());

    const remover = document.createElement("button");
    remover.className = "remover";
    remover.textContent = "✕";
    remover.setAttribute("aria-label", "Tirar este bloco");
    remover.addEventListener("click", e => { e.stopPropagation(); this.remover(no.id); });

    if (no.tipo === "repetir") {
      const caixa = document.createElement("div");
      caixa.className = "repetir-caixa";
      const cab = document.createElement("div");
      cab.className = "bloco laranja";
      cab.dataset.bloco = no.id;
      cab.innerHTML = `<span class="icone" aria-hidden="true">🔁</span>
        <span class="rotulo">Repetir</span>
        <span class="contador-n"><button data-d="-1" aria-label="Menos uma vez">−</button><b>${no.n}</b><button data-d="1" aria-label="Mais uma vez">+</button></span>
        <span>vezes</span>`;
      cab.querySelectorAll("button").forEach(b =>
        b.addEventListener("click", e => { e.stopPropagation(); this.alterarN(no.id, Number(b.dataset.d)); }));
      cab.appendChild(remover);
      const lista = document.createElement("div");
      lista.className = "lista";
      lista.dataset.pai = no.id;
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
      b.appendChild(remover);
      item.appendChild(b);
    }
    return item;
  }

  // ---------------- arrastar e soltar ----------------
  ligarArrastar() {
    this.elPrograma.addEventListener("click", e => {
      if (e.target === this.elPrograma && this.alvo !== "raiz") { this.alvo = "raiz"; this.render(); }
    });
    this.elPrograma.addEventListener("dragover", e => {
      if (!this.arrastando || this.travado) return;
      const lista = e.target.closest(".lista");
      if (!lista) return;
      if (this.arrastando.mover) {
        const arrastado = this.elPrograma.querySelector(`[data-id="${this.arrastando.mover}"]`);
        if (arrastado && arrastado.contains(lista)) return;
      }
      e.preventDefault();
      const indice = this.indiceNaLista(lista, e);
      const filhos = this.filhos(lista);
      lista.insertBefore(this.marcador, filhos[indice] || null);
      this.marcador.dataset.lista = lista.dataset.pai;
      this.marcador.dataset.indice = indice;
    });
    this.elPrograma.addEventListener("drop", e => {
      if (!this.arrastando) return;
      e.preventDefault();
      const listaId = this.marcador.dataset.lista || "raiz";
      const indice = Number(this.marcador.dataset.indice ?? 0);
      const a = this.arrastando;
      this.fimArrastar();
      if (a.novo) this.adicionar(a.novo, listaId, indice);
      else this.mover(a.mover, listaId, indice);
    });
    this.elPrograma.addEventListener("dragleave", e => {
      if (!this.elPrograma.contains(e.relatedTarget)) this.marcador.remove();
    });
    // Soltar um bloco do programa na caixa de blocos = jogar fora.
    this.elPaleta.addEventListener("dragover", e => {
      if (this.arrastando?.mover) { e.preventDefault(); this.elPaleta.classList.add("lixeira-ativa"); }
    });
    this.elPaleta.addEventListener("dragleave", () => this.elPaleta.classList.remove("lixeira-ativa"));
    this.elPaleta.addEventListener("drop", e => {
      if (!this.arrastando?.mover) return;
      e.preventDefault();
      const id = this.arrastando.mover;
      this.fimArrastar();
      this.remover(id);
    });
  }

  filhos(lista) {
    return [...lista.children].filter(el => el.classList.contains("item-programa"));
  }

  indiceNaLista(lista, e) {
    const filhos = this.filhos(lista);
    const horizontal = lista.classList.contains("lista-raiz");
    for (let i = 0; i < filhos.length; i++) {
      const r = filhos[i].getBoundingClientRect();
      if (horizontal) {
        if (e.clientY < r.top) return i;
        if (e.clientY <= r.bottom && e.clientX < r.left + r.width / 2) return i;
      } else if (e.clientY < r.top + r.height / 2) {
        return i;
      }
    }
    return filhos.length;
  }

  fimArrastar() {
    this.arrastando = null;
    this.marcador.remove();
    delete this.marcador.dataset.lista;
    delete this.marcador.dataset.indice;
    this.elPaleta.classList.remove("lixeira-ativa");
    this.elPrograma.querySelectorAll(".arrastando").forEach(el => el.classList.remove("arrastando"));
  }

  // ---------------- destaque durante a execução ----------------
  destacar(id) {
    this.elPrograma.querySelectorAll(".executando").forEach(el => el.classList.remove("executando"));
    if (!id) return;
    const el = this.elPrograma.querySelector(`[data-bloco="${id}"]`);
    if (el) {
      el.classList.add("executando");
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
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

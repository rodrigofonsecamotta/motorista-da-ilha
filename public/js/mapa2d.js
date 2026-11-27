// Mapa 2D (vista de cima). É a reserva para aparelhos sem 3D (WebGL); o principal é mapa3d.js.
// Um único laço de desenho cuida de tudo: animação dos passos, efeitos (embarque,
// batida, confete) e as animações "paradas" (ponto pulsando, passageiro acenando).
import { desenharOnibus } from "./avatar.js";

const DIRS = ["N", "L", "S", "O"];
const DELTA = { N: [0, -1], L: [1, 0], S: [0, 1], O: [-1, 0] };
const FONTE_EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const CORES_CASA = ["#f27b6b", "#6bb4f2", "#f2c76b", "#b48af2", "#7fd6b0", "#f29bc9"];
const CORES_PREDIO = ["#8fa8c8", "#c8a68f", "#a8c88f", "#c88fb2", "#9d9dc2", "#d3b86a"];
const CORES_CONFETE = ["#ff5d5d", "#ffcc33", "#2fa84f", "#2f7fe0", "#8a55d8", "#f08a24"];
const QUADRO_MS = 1000 / 40;

const angulo = d => DIRS.indexOf(d) * Math.PI / 2;
const lerp = (a, b, t) => a + (b - a) * t;
const suave = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const reduzido = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export class Mapa {
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext("2d");
    this.fundo = document.createElement("canvas");
    this.fase = null;
    this.tile = 64;
    this.token = 0;
    this.anim = null;
    this.efeitos = [];
    this.previa = null;
    this.ultimoQuadro = 0;
    new ResizeObserver(() => this.ajustar()).observe(canvas.parentElement);
    const laco = agora => { this.quadro(agora); requestAnimationFrame(laco); };
    requestAnimationFrame(laco);
  }

  carregar(fase, aparencia) {
    this.fase = fase;
    this.aparencia = aparencia;
    this.reiniciar();
    this.ajustar();
  }

  reiniciar() {
    const f = this.fase;
    this.token++;
    if (this.anim) { this.anim.resolve(false); this.anim = null; }
    this.efeitos = [];
    this.estado = {
      x: f.inicio.pos[0], y: f.inicio.pos[1], ang: angulo(f.inicio.dir),
      passageiros: f.passageiros.map(p => (p.origem ? "esperando" : "a_bordo")),
      turno: 0, rosto: "🙂", tremor: 0, balao: null,
    };
    this.rastro = [[f.inicio.pos[0], f.inicio.pos[1]]];
  }

  ajustar() {
    if (!this.fase) return;
    const linhas = this.fase.mapa.length;
    const colunas = Math.max(...this.fase.mapa.map(l => l.length));
    const largura = this.canvas.parentElement.clientWidth || 400;
    const altMax = innerWidth <= 860 ? Math.max(200, Math.min(340, innerHeight * 0.36)) : 340;
    this.tile = Math.max(20, Math.floor(Math.min(largura / colunas, altMax / linhas, 92)));
    const dpr = window.devicePixelRatio || 1;
    const w = this.tile * colunas, h = this.tile * linhas;
    for (const cv of [this.canvas, this.fundo]) { cv.width = w * dpr; cv.height = h * dpr; }
    this.canvas.style.width = w + "px";
    this.canvas.style.height = h + "px";
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.desenharFundo(dpr);
    this.desenhar(performance.now());
  }

  ehRua(x, y) {
    const m = this.fase.mapa;
    return y >= 0 && y < m.length && x >= 0 && x < m[y].length && m[y][x] === ".";
  }

  mostrarPrevia(passos) { this.previa = passos; }

  // Linha fantasma do caminho que o programa vai fazer + números das casas à frente.
  desenharGuias() {
    const c = this.c, T = this.tile;
    if (this.previa?.length && !this.anim && this.rastro.length < 2) {
      c.save();
      c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = T * 0.07; c.lineCap = "round";
      c.setLineDash([T * 0.02, T * 0.14]);
      c.beginPath();
      let [x, y] = this.fase.inicio.pos;
      c.moveTo((x + 0.5) * T, (y + 0.5) * T);
      for (const p of this.previa) if (p.acao === "seguir") c.lineTo((p.x + 0.5) * T, (p.y + 0.5) * T);
      c.stroke();
      c.restore();
    }
    if (this.anim) return;
    const dir = DIRS[Math.round(this.estado.ang / (Math.PI / 2)) % 4];
    const [dx, dy] = DELTA[dir] || [0, 0];
    let x = Math.round(this.estado.x), y = Math.round(this.estado.y);
    for (let n = 1; n <= 9; n++) {
      x += dx; y += dy;
      if (!this.ehRua(x, y)) break;
      c.globalAlpha = Math.max(0.35, 1 - (n - 1) * 0.1);
      c.fillStyle = "#fff";
      c.beginPath(); c.arc((x + 0.5) * T, (y + 0.5) * T, T * 0.15, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#1f5fb0"; c.font = `800 ${T * 0.2}px sans-serif`;
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(String(n), (x + 0.5) * T, (y + 0.52) * T);
      c.globalAlpha = 1;
    }
  }

  // Anima a transição até o estado descrito pelo passo vindo do servidor.
  animarPasso(passo, duracao) {
    if (reduzido()) duracao = Math.min(duracao, 120);
    if (passo.acao === "condicao") duracao *= 0.6;   // olhar a pergunta é rapidinho
    const de = { ...this.estado };
    let dAng = angulo(passo.dir) - de.ang;
    while (dAng > Math.PI) dAng -= 2 * Math.PI;
    while (dAng < -Math.PI) dAng += 2 * Math.PI;
    if (this.anim) this.anim.resolve(false);
    return new Promise(resolve => {
      this.anim = { passo, de, dAng, duracao, inicio: performance.now(), resolve, token: this.token };
      if (passo.acao === "condicao") {
        this.estado.balao = { texto: (passo.cond === "sinal_vermelho" ? "🚦" : "🧍") + "?", ate: Infinity };
      }
    });
  }

  atualizarAnim(agora) {
    const a = this.anim;
    if (!a) return;
    const { passo, de, dAng } = a;
    const t = Math.min(1, (agora - a.inicio) / a.duracao);
    const e = suave(t);
    const est = this.estado;
    if (passo.acao === "batida") {
      const alvo = passo.alvo || [de.x, de.y];
      const ida = Math.sin(Math.PI * Math.min(1, t * 1.4)) * 0.3;
      est.x = lerp(de.x, alvo[0], ida);
      est.y = lerp(de.y, alvo[1], ida);
      est.tremor = t > 0.3 ? Math.sin(t * 60) * (1 - t) * 4 : 0;
      est.rosto = "😵";
      if (t > 0.3 && !a.estourou) {
        a.estourou = true;
        this.efeito({ tipo: "estouro", x: lerp(de.x, alvo[0], 0.5), y: lerp(de.y, alvo[1], 0.5), dur: 700 });
      }
    } else if (passo.acao === "condicao") {
      if (t > 0.45) est.balao = { texto: passo.valor ? "✅ Sim" : "❌ Não", ate: Infinity };
    } else {
      est.x = lerp(de.x, passo.x, e);
      est.y = lerp(de.y, passo.y, e);
      est.ang = de.ang + dAng * e;
      if (passo.acao === "parar_no_ponto" || passo.acao === "esperar") est.tremor = Math.sin(t * Math.PI) * 1.5;
    }
    if (t < 1) return;

    // fim do passo
    this.anim = null;
    est.ang = passo.acao === "batida" ? de.ang : angulo(passo.dir);
    est.tremor = 0;
    if (passo.acao !== "condicao") {
      est.balao = null;
      est.passageiros = passo.passageiros;
      est.turno = passo.turno + 1;
    } else {
      est.balao.ate = agora + 500;
    }
    if (passo.acao === "seguir") this.rastro.push([passo.x, passo.y]);
    if (passo.acao !== "batida" && passo.acao !== "condicao") {
      est.rosto = passo.evento === "furou_sinal" ? "😬"
        : passo.evento === "parada_errada" || passo.evento === "esperou_verde" ? "🤔"
        : passo.subiram?.length || passo.desceram?.length ? "😄" : "🙂";
    }
    this.efeitosDoPasso(passo, agora);
    a.resolve(true);
  }

  efeitosDoPasso(passo) {
    const porNome = nome => this.fase.passageiros.find(p => p.nome === nome);
    for (const nome of passo.subiram || []) {
      const p = porNome(nome);
      if (p) this.efeito({ tipo: "voar", icone: p.icone, de: [p.origem[0] + 0.26, p.origem[1] + 0.28], para: [passo.x + 0.5, passo.y + 0.5], dur: 450 });
    }
    for (const nome of passo.desceram || []) {
      const p = porNome(nome);
      if (p) {
        this.efeito({ tipo: "voar", icone: p.icone, de: [passo.x + 0.5, passo.y + 0.5], para: [p.destino[0] + 0.26, p.destino[1] + 0.28], dur: 450 });
        this.efeito({ tipo: "subir", texto: "💛", x: p.destino[0] + 0.5, y: p.destino[1] + 0.2, dur: 900 });
      }
    }
    if (passo.evento === "esperou_verde") this.efeito({ tipo: "subir", texto: "📯 bii!", x: passo.x + 0.5, y: passo.y + 0.9, dur: 1000 });
  }

  efeito(e) {
    if (reduzido() && e.tipo !== "voar") return;
    e.inicio = performance.now();
    this.efeitos.push(e);
  }

  comemorar() {
    this.estado.rosto = "🤩";
    if (reduzido()) return;
    const w = this.canvas.clientWidth / this.tile;
    for (let i = 0; i < 90; i++) {
      this.efeito({
        tipo: "confete", dur: 1800 + Math.random() * 900,
        x: Math.random() * w, y: -0.3 - Math.random() * 1.5,
        vx: (Math.random() - 0.5) * 1.2, vy: 2.2 + Math.random() * 2,
        giro: Math.random() * 6, cor: CORES_CONFETE[i % CORES_CONFETE.length],
      });
    }
  }

  // ---------------- laço de desenho ----------------
  quadro(agora) {
    if (!this.fase || !this.canvas.isConnected || this.canvas.offsetParent === null) return;
    if (!this.anim && agora - this.ultimoQuadro < QUADRO_MS) return;
    this.ultimoQuadro = agora;
    this.atualizarAnim(agora);
    this.desenhar(agora);
  }

  desenhar(agora) {
    if (!this.fase) return;
    const c = this.c, T = this.tile;
    const W = this.canvas.width, H = this.canvas.height;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.drawImage(this.fundo, 0, 0); c.restore();

    this.desenharRastro();
    this.desenharGuias();
    const [gx, gy] = this.fase.inicio.pos;
    this.emoji("🅿️", (gx + 0.18) * T, (gy + 0.18) * T, T * 0.22);
    this.fase.semaforos.forEach(s => this.desenharSemaforo(s, agora));

    const pulso = (Math.sin(agora / 260) + 1) / 2;
    this.fase.passageiros.forEach((p, i) => {
      const estado = this.estado.passageiros[i];
      const ativo = estado === "a_bordo";
      this.desenharPonto(p.destino, ativo ? pulso : 0);
      this.emoji(p.destino_icone, (p.destino[0] + 0.74) * T, (p.destino[1] + 0.26) * T, T * 0.36);
      if (p.origem) {
        this.desenharPonto(p.origem, estado === "esperando" ? pulso : 0);
        if (estado === "esperando" && !this.voando(p.icone)) {
          const pulo = Math.abs(Math.sin(agora / 300 + i)) * T * 0.04;
          this.emoji(p.icone, (p.origem[0] + 0.26) * T, (p.origem[1] + 0.28) * T - pulo, T * 0.38);
          this.emoji("🚏", (p.origem[0] + 0.78) * T, (p.origem[1] + 0.22) * T, T * 0.26);
        }
      }
      if (estado === "entregue" && !this.voando(p.icone)) {
        this.emoji(p.icone, (p.destino[0] + 0.26) * T, (p.destino[1] + 0.28) * T, T * 0.34);
        this.emoji("✅", (p.destino[0] + 0.42) * T, (p.destino[1] + 0.12) * T, T * 0.18);
      }
    });

    const e = this.estado;
    const cx = (e.x + 0.5) * T + e.tremor, cy = (e.y + 0.5) * T;
    desenharOnibus(c, cx, cy, T, e.ang, this.aparencia.cor, this.aparencia.adesivo);

    if (e.balao && agora > e.balao.ate) e.balao = null;
    const aBordo = e.passageiros.filter(s => s === "a_bordo").length;
    const texto = e.balao ? e.balao.texto : `${e.rosto}${aBordo ? " " + aBordo : ""}`;
    c.font = `bold ${T * 0.22}px ${FONTE_EMOJI}`;
    const larg = c.measureText(texto).width + T * 0.16;
    const by = Math.max(T * 0.02, cy - T * 0.72);
    c.fillStyle = e.balao ? "#fff7d6" : "rgba(255,255,255,.94)";
    c.strokeStyle = e.balao ? "#8a55d8" : "transparent";
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect ? c.roundRect(cx - larg / 2, by, larg, T * 0.3, T * 0.12) : c.rect(cx - larg / 2, by, larg, T * 0.3);
    c.fill(); c.stroke();
    c.fillStyle = "#2b2238"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(texto, cx, by + T * 0.15);

    this.desenharEfeitos(agora);
  }

  voando(icone) {
    return this.efeitos.some(f => f.tipo === "voar" && f.icone === icone);
  }

  desenharRastro() {
    if (this.rastro.length < 2) return;
    const c = this.c, T = this.tile;
    c.save();
    c.strokeStyle = this.aparencia.cor;
    c.globalAlpha = 0.55;
    c.lineWidth = T * 0.12;
    c.lineCap = "round"; c.lineJoin = "round";
    c.setLineDash([T * 0.02, T * 0.2]);
    c.beginPath();
    this.rastro.forEach(([x, y], i) => (i ? c.lineTo : c.moveTo).call(c, (x + 0.5) * T, (y + 0.5) * T));
    c.stroke();
    c.restore();
  }

  desenharEfeitos(agora) {
    const c = this.c, T = this.tile;
    this.efeitos = this.efeitos.filter(f => agora - f.inicio < f.dur);
    for (const f of this.efeitos) {
      const t = (agora - f.inicio) / f.dur;
      if (f.tipo === "voar") {
        const e = suave(t);
        const x = lerp(f.de[0], f.para[0], e), y = lerp(f.de[1], f.para[1], e) - Math.sin(Math.PI * t) * 0.5;
        this.emoji(f.icone, x * T, y * T, T * 0.36 * (1 - 0.3 * Math.sin(Math.PI * t)));
      } else if (f.tipo === "subir") {
        c.globalAlpha = 1 - t;
        this.emoji(f.texto, f.x * T, (f.y - t * 0.6) * T, T * 0.28);
        c.globalAlpha = 1;
      } else if (f.tipo === "estouro") {
        c.globalAlpha = 1 - t;
        this.emoji("💥", (f.x + 0.5) * T, (f.y + 0.5) * T, T * (0.4 + t * 0.5));
        c.globalAlpha = 1;
      } else if (f.tipo === "confete") {
        const s = (agora - f.inicio) / 1000;
        const x = (f.x + f.vx * s) * T, y = (f.y + f.vy * s) * T;
        c.save();
        c.translate(x, y); c.rotate(f.giro + s * 8);
        c.globalAlpha = Math.min(1, (1 - t) * 3);
        c.fillStyle = f.cor;
        c.fillRect(-T * 0.05, -T * 0.025, T * 0.1, T * 0.05);
        c.restore();
      }
    }
  }

  emoji(txt, x, y, tam) {
    const c = this.c;
    c.font = `${tam}px ${FONTE_EMOJI}`;
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = "#000";
    c.fillText(txt, x, y);
  }

  // ---------------- cenário fixo (desenhado uma vez por fase/tamanho) ----------------
  desenharFundo(dpr) {
    const c = this.fundo.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, this.fundo.width, this.fundo.height);
    const m = this.fase.mapa;
    for (let y = 0; y < m.length; y++) {
      for (let x = 0; x < m[y].length; x++) {
        if (m[y][x] === ".") this.desenharRua(c, x, y);
        else this.desenharQuarteirao(c, x, y);
      }
    }
    // faixa de pedestre antes de cada semáforo
    for (const s of this.fase.semaforos) this.desenharFaixa(c, s.pos);
  }

  desenharRua(c, x, y) {
    const T = this.tile;
    const px = x * T, py = y * T;
    c.fillStyle = "#6f7682";
    c.fillRect(px, py, T, T);
    // calçada onde a rua encosta no quarteirão
    const calc = T * 0.09;
    c.fillStyle = "#d9d2c3";
    if (!this.ehRua(x, y - 1)) c.fillRect(px, py, T, calc);
    if (!this.ehRua(x, y + 1)) c.fillRect(px, py + T - calc, T, calc);
    if (!this.ehRua(x - 1, y)) c.fillRect(px, py, calc, T);
    if (!this.ehRua(x + 1, y)) c.fillRect(px + T - calc, py, calc, T);
    c.strokeStyle = "#ffd84d";
    c.lineWidth = Math.max(2, T * 0.04);
    c.setLineDash([T * 0.1, T * 0.09]);
    const cx = (x + 0.5) * T, cy = (y + 0.5) * T;
    const viz = [[0, -1], [1, 0], [0, 1], [-1, 0]].filter(([dx, dy]) => this.ehRua(x + dx, y + dy));
    c.beginPath();
    viz.forEach(([dx, dy]) => { c.moveTo(cx, cy); c.lineTo(cx + dx * T / 2, cy + dy * T / 2); });
    c.stroke();
    c.setLineDash([]);
  }

  desenharFaixa(c, [x, y]) {
    const T = this.tile;
    const horizontal = this.ehRua(x - 1, y) || this.ehRua(x + 1, y);
    c.fillStyle = "rgba(255,255,255,.85)";
    for (let i = 0; i < 4; i++) {
      const o = T * (0.16 + i * 0.19);
      if (horizontal) c.fillRect(x * T + T * 0.02, y * T + o, T * 0.12, T * 0.1);
      else c.fillRect(x * T + o, y * T + T * 0.02, T * 0.1, T * 0.12);
    }
  }

  desenharQuarteirao(c, x, y) {
    const T = this.tile;
    const px = x * T, py = y * T;
    const nivel = this.fase.nivel;
    c.fillStyle = nivel === 3 ? "#c9d9b4" : "#9bd67f";
    c.fillRect(px, py, T, T);
    const h = (x * 31 + y * 17 + x * y * 7) % 7;
    const sombra = (fx, fy, fw, fh) => { c.fillStyle = "rgba(0,0,0,.13)"; c.fillRect(fx + T * 0.05, fy + T * 0.05, fw, fh); };

    if (nivel === 3 && h <= 3) {
      // prédios do Centro
      const cor = CORES_PREDIO[(x * 5 + y * 3) % CORES_PREDIO.length];
      const alt = 0.5 + (h % 3) * 0.12;
      const bx = px + T * 0.18, by = py + T * (0.88 - alt), bw = T * 0.64, bh = T * alt;
      sombra(bx, by, bw, bh);
      c.fillStyle = cor; c.fillRect(bx, by, bw, bh);
      c.fillStyle = "rgba(0,0,0,.12)"; c.fillRect(bx + bw * 0.72, by, bw * 0.28, bh);
      c.fillStyle = "#fff6c9";
      for (let j = 0; j < Math.floor(alt * 6); j++) {
        for (let k = 0; k < 3; k++) c.fillRect(bx + bw * (0.12 + k * 0.28), by + T * (0.06 + j * 0.11), bw * 0.14, T * 0.06);
      }
      return;
    }
    if (h <= 2) {
      const cor = CORES_CASA[(x * 5 + y * 3) % CORES_CASA.length];
      sombra(px + T * 0.22, py + T * 0.42, T * 0.56, T * 0.42);
      c.fillStyle = "#fffaf0";
      c.fillRect(px + T * 0.22, py + T * 0.42, T * 0.56, T * 0.42);
      c.fillStyle = cor;
      c.beginPath();
      c.moveTo(px + T * 0.14, py + T * 0.46); c.lineTo(px + T * 0.5, py + T * 0.14); c.lineTo(px + T * 0.86, py + T * 0.46);
      c.closePath(); c.fill();
      c.fillStyle = "#8a5a3a";
      c.fillRect(px + T * 0.44, py + T * 0.62, T * 0.13, T * 0.22);
      c.fillStyle = "#bfe6ff";
      c.fillRect(px + T * 0.27, py + T * 0.52, T * 0.12, T * 0.1);
      c.fillRect(px + T * 0.62, py + T * 0.52, T * 0.12, T * 0.1);
    } else if (h <= 4) {
      c.fillStyle = "rgba(0,0,0,.13)";
      c.beginPath(); c.ellipse(px + T * 0.55, py + T * 0.78, T * 0.24, T * 0.08, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#7a4e2d";
      c.fillRect(px + T * 0.46, py + T * 0.6, T * 0.08, T * 0.2);
      c.fillStyle = nivel === 2 ? "#3f8f4a" : "#4f9b3a";
      c.beginPath(); c.arc(px + T * 0.5, py + T * 0.45, T * 0.27, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(255,255,255,.18)";
      c.beginPath(); c.arc(px + T * 0.42, py + T * 0.37, T * 0.11, 0, Math.PI * 2); c.fill();
    } else if (h === 5) {
      ["#ff7aa8", "#ffe14d", "#ffffff"].forEach((cor, i) => {
        c.fillStyle = cor;
        c.beginPath(); c.arc(px + T * (0.3 + i * 0.2), py + T * (0.4 + (i % 2) * 0.2), T * 0.05, 0, Math.PI * 2); c.fill();
      });
    }
  }

  desenharPonto([x, y], pulso = 0) {
    const c = this.c, T = this.tile;
    if (pulso) {
      c.fillStyle = `rgba(255,216,77,${0.12 + pulso * 0.22})`;
      c.fillRect(x * T + T * 0.06, y * T + T * 0.06, T * 0.88, T * 0.88);
    }
    c.strokeStyle = pulso ? "#fff3b0" : "#ffffff";
    c.lineWidth = Math.max(2, T * (0.04 + pulso * 0.02));
    c.setLineDash([T * 0.08, T * 0.06]);
    c.strokeRect(x * T + T * 0.08, y * T + T * 0.08, T * 0.84, T * 0.84);
    c.setLineDash([]);
  }

  desenharSemaforo(s, agora) {
    const c = this.c, T = this.tile;
    const [x, y] = s.pos;
    const vermelho = this.estado.turno < s.vermelho_ate;
    if (vermelho) {
      c.fillStyle = `rgba(224,72,72,${0.16 + 0.1 * (Math.sin(agora / 200) + 1) / 2})`;
      c.fillRect(x * T, y * T, T, T);
    }
    const px = (x + 0.5) * T, py = (y + 0.5) * T;
    c.fillStyle = "#2b2b2b";
    c.beginPath();
    c.roundRect ? c.roundRect(px - T * 0.14, py - T * 0.26, T * 0.28, T * 0.52, T * 0.08) : c.rect(px - T * 0.14, py - T * 0.26, T * 0.28, T * 0.52);
    c.fill();
    c.save();
    c.shadowBlur = T * 0.18;
    c.shadowColor = vermelho ? "#ff4b4b" : "#3dff6e";
    c.fillStyle = vermelho ? "#ff4b4b" : "#4a2020";
    c.beginPath(); c.arc(px, py - T * 0.12, T * 0.09, 0, Math.PI * 2); c.fill();
    c.fillStyle = vermelho ? "#1f3d24" : "#3dff6e";
    c.beginPath(); c.arc(px, py + T * 0.12, T * 0.09, 0, Math.PI * 2); c.fill();
    c.restore();
    if (vermelho) {
      const faltam = s.vermelho_ate - this.estado.turno;
      c.fillStyle = "#fff";
      c.beginPath(); c.arc(px + T * 0.28, py - T * 0.28, T * 0.14, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#c62828";
      c.font = `bold ${T * 0.2}px sans-serif`;
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(String(faltam), px + T * 0.28, py - T * 0.27);
    }
  }
}

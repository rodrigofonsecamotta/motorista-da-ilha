// Renderização do mapa da cidade (vista de cima, em grade) e animação do ônibus.
import { desenharOnibus } from "./avatar.js";

const DIRS = ["N", "L", "S", "O"];
const FONTE_EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const CORES_CASA = ["#f27b6b", "#6bb4f2", "#f2c76b", "#b48af2", "#7fd6b0", "#f29bc9"];

const angulo = d => DIRS.indexOf(d) * Math.PI / 2;
const lerp = (a, b, t) => a + (b - a) * t;
const suave = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

export class Mapa {
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext("2d");
    this.fase = null;
    this.tile = 64;
    this.token = 0;
    new ResizeObserver(() => this.ajustar()).observe(canvas.parentElement);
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
    this.estado = {
      x: f.inicio.pos[0], y: f.inicio.pos[1], ang: angulo(f.inicio.dir),
      passageiros: f.passageiros.map(p => (p.origem ? "esperando" : "a_bordo")),
      turno: 0, rosto: "🙂", tremor: 0,
    };
    this.desenhar();
  }

  ajustar() {
    if (!this.fase) return;
    const linhas = this.fase.mapa.length;
    const colunas = Math.max(...this.fase.mapa.map(l => l.length));
    const largura = this.canvas.parentElement.clientWidth || 400;
    this.tile = Math.floor(Math.max(28, Math.min(largura / colunas, 340 / linhas, 92)));
    const dpr = window.devicePixelRatio || 1;
    const w = this.tile * colunas, h = this.tile * linhas;
    this.canvas.width = w * dpr;
    this.canvas.height = h * dpr;
    this.canvas.style.width = w + "px";
    this.canvas.style.height = h + "px";
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.desenhar();
  }

  ehRua(x, y) {
    const m = this.fase.mapa;
    return y >= 0 && y < m.length && x >= 0 && x < m[y].length && m[y][x] === ".";
  }

  // Anima a transição até o estado descrito pelo passo vindo do servidor.
  animarPasso(passo, duracao) {
    const token = this.token;
    const de = { ...this.estado };
    const para = { x: passo.x, y: passo.y, ang: angulo(passo.dir) };
    let dAng = para.ang - de.ang;
    while (dAng > Math.PI) dAng -= 2 * Math.PI;
    while (dAng < -Math.PI) dAng += 2 * Math.PI;

    return new Promise(resolve => {
      const inicio = performance.now();
      const quadro = agora => {
        if (token !== this.token) return resolve(false);
        const t = Math.min(1, (agora - inicio) / duracao);
        const e = suave(t);
        if (passo.acao === "batida") {
          const alvo = passo.alvo || [de.x, de.y];
          const ida = Math.sin(Math.PI * Math.min(1, t * 1.4)) * 0.3;
          this.estado.x = lerp(de.x, alvo[0], ida);
          this.estado.y = lerp(de.y, alvo[1], ida);
          this.estado.tremor = t > 0.3 ? Math.sin(t * 60) * (1 - t) * 4 : 0;
          this.estado.rosto = "😵";
        } else {
          this.estado.x = lerp(de.x, para.x, e);
          this.estado.y = lerp(de.y, para.y, e);
          this.estado.ang = de.ang + dAng * e;
          if (passo.acao === "parar_no_ponto" || passo.acao === "esperar") {
            this.estado.tremor = Math.sin(t * Math.PI) * 1.5;
          }
        }
        this.desenhar();
        if (t < 1) return requestAnimationFrame(quadro);
        this.estado.ang = passo.acao === "batida" ? de.ang : para.ang;
        this.estado.tremor = 0;
        this.estado.passageiros = passo.passageiros;
        this.estado.turno = passo.turno + 1;
        if (passo.acao !== "batida") {
          this.estado.rosto = passo.evento === "furou_sinal" ? "😬"
            : passo.evento === "parada_errada" ? "🤔"
            : passo.subiram?.length || passo.desceram?.length ? "😄" : "🙂";
        }
        this.desenhar();
        resolve(true);
      };
      requestAnimationFrame(quadro);
    });
  }

  comemorar() { this.estado.rosto = "🤩"; this.desenhar(); }

  // ---------------- desenho ----------------
  desenhar() {
    if (!this.fase) return;
    const c = this.c, T = this.tile, m = this.fase.mapa;
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let y = 0; y < m.length; y++) {
      for (let x = 0; x < m[y].length; x++) {
        if (m[y][x] === ".") this.desenharRua(x, y);
        else this.desenharQuarteirao(x, y);
      }
    }
    // garagem no ponto de partida
    const [gx, gy] = this.fase.inicio.pos;
    this.emoji("🅿️", (gx + 0.18) * T, (gy + 0.18) * T, T * 0.22);

    this.fase.semaforos.forEach(s => this.desenharSemaforo(s));

    this.fase.passageiros.forEach((p, i) => {
      const estado = this.estado.passageiros[i];
      this.desenharPonto(p.destino);
      this.emoji(p.destino_icone, (p.destino[0] + 0.74) * T, (p.destino[1] + 0.26) * T, T * 0.36);
      if (p.origem) {
        this.desenharPonto(p.origem);
        if (estado === "esperando") {
          this.emoji(p.icone, (p.origem[0] + 0.26) * T, (p.origem[1] + 0.28) * T, T * 0.38);
          this.emoji("🚏", (p.origem[0] + 0.78) * T, (p.origem[1] + 0.22) * T, T * 0.26);
        }
      }
      if (estado === "entregue") {
        this.emoji(p.icone, (p.destino[0] + 0.26) * T, (p.destino[1] + 0.28) * T, T * 0.34);
        this.emoji("✅", (p.destino[0] + 0.42) * T, (p.destino[1] + 0.12) * T, T * 0.18);
      }
    });

    const e = this.estado;
    const cx = (e.x + 0.5) * T + e.tremor, cy = (e.y + 0.5) * T;
    desenharOnibus(c, cx, cy, T, e.ang, this.aparencia.cor, this.aparencia.adesivo);

    const aBordo = e.passageiros.filter(s => s === "a_bordo").length;
    const texto = `${e.rosto}${aBordo ? " " + aBordo : ""}`;
    c.font = `bold ${T * 0.22}px ${FONTE_EMOJI}`;
    const larg = c.measureText(texto).width + T * 0.14;
    c.fillStyle = "rgba(255,255,255,.92)";
    c.beginPath();
    c.roundRect ? c.roundRect(cx - larg / 2, cy - T * 0.72, larg, T * 0.3, T * 0.12) : c.rect(cx - larg / 2, cy - T * 0.72, larg, T * 0.3);
    c.fill();
    c.fillStyle = "#2b2238"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(texto, cx, cy - T * 0.57);
  }

  emoji(txt, x, y, tam) {
    const c = this.c;
    c.font = `${tam}px ${FONTE_EMOJI}`;
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = "#000";
    c.fillText(txt, x, y);
  }

  desenharRua(x, y) {
    const c = this.c, T = this.tile;
    c.fillStyle = "#6f7682";
    c.fillRect(x * T, y * T, T, T);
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

  desenharQuarteirao(x, y) {
    const c = this.c, T = this.tile;
    c.fillStyle = "#9bd67f";
    c.fillRect(x * T, y * T, T, T);
    const h = (x * 31 + y * 17 + x * y * 7) % 7;
    const px = x * T, py = y * T;
    if (h <= 2) {
      const cor = CORES_CASA[(x * 5 + y * 3) % CORES_CASA.length];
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
      c.fillStyle = "#4f9b3a";
      c.beginPath(); c.arc(px + T * 0.5, py + T * 0.45, T * 0.27, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#3d7e2c";
      c.beginPath(); c.arc(px + T * 0.58, py + T * 0.38, T * 0.12, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#7a4e2d";
      c.fillRect(px + T * 0.46, py + T * 0.68, T * 0.08, T * 0.16);
    } else if (h === 5) {
      ["#ff7aa8", "#ffe14d", "#ffffff"].forEach((cor, i) => {
        c.fillStyle = cor;
        c.beginPath(); c.arc(px + T * (0.3 + i * 0.2), py + T * (0.4 + (i % 2) * 0.2), T * 0.05, 0, Math.PI * 2); c.fill();
      });
    }
  }

  desenharPonto([x, y]) {
    const c = this.c, T = this.tile;
    c.strokeStyle = "#ffffff";
    c.lineWidth = Math.max(2, T * 0.04);
    c.setLineDash([T * 0.08, T * 0.06]);
    c.strokeRect(x * T + T * 0.08, y * T + T * 0.08, T * 0.84, T * 0.84);
    c.setLineDash([]);
  }

  desenharSemaforo(s) {
    const c = this.c, T = this.tile;
    const [x, y] = s.pos;
    const vermelho = this.estado.turno < s.vermelho_ate;
    if (vermelho) {
      c.fillStyle = "rgba(224,72,72,.22)";
      c.fillRect(x * T, y * T, T, T);
    }
    const px = (x + 0.5) * T, py = (y + 0.5) * T;
    c.fillStyle = "#2b2b2b";
    c.beginPath();
    c.roundRect ? c.roundRect(px - T * 0.14, py - T * 0.26, T * 0.28, T * 0.52, T * 0.08) : c.rect(px - T * 0.14, py - T * 0.26, T * 0.28, T * 0.52);
    c.fill();
    c.fillStyle = vermelho ? "#ff4b4b" : "#4a2020";
    c.beginPath(); c.arc(px, py - T * 0.12, T * 0.09, 0, Math.PI * 2); c.fill();
    c.fillStyle = vermelho ? "#1f3d24" : "#3dff6e";
    c.beginPath(); c.arc(px, py + T * 0.12, T * 0.09, 0, Math.PI * 2); c.fill();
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

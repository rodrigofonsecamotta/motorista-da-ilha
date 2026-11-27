// Mapa da cidade em 3D (Three.js), com câmera fixa mostrando a ilha inteira.
// Mesma interface do mapa 2D (mapa2d.js): carregar, reiniciar, animarPasso, comemorar, mostrarPrevia.
import * as THREE from "../vendor/three/three.module.min.js";

const DIRS = ["N", "L", "S", "O"];
const DELTA = { N: [0, -1], L: [1, 0], S: [0, 1], O: [-1, 0] };
const FONTE_EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const FONTE = '"Baloo 2","Segoe UI",system-ui,sans-serif';
const CORES_CASA = ["#ff6b6b", "#4dabf7", "#ffd43b", "#b197fc", "#63e6be", "#f783ac"];
const CORES_PAREDE = ["#fff4e6", "#fff9db", "#f8f0fc", "#e7f5ff"];
const CORES_PREDIO = ["#74c0fc", "#ffa8a8", "#8ce99a", "#e599f7", "#ffd8a8", "#91a7ff"];
const CORES_CONFETE = ["#ff5d5d", "#ffcc33", "#2fa84f", "#2f7fe0", "#8a55d8", "#f08a24"];
const MAX_NUMEROS = 9;

const angulo = d => DIRS.indexOf(d) * Math.PI / 2;
const lerp = (a, b, t) => a + (b - a) * t;
const suave = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const reduzido = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- materiais e texturas (com cache) ----------
const gradiente = (() => {
  const t = new THREE.DataTexture(new Uint8Array([110, 185, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
const cacheMat = new Map();
function toon(cor, extra) {
  const chave = cor + (extra ? JSON.stringify(extra) : "");
  if (!cacheMat.has(chave)) cacheMat.set(chave, new THREE.MeshToonMaterial({ color: cor, gradientMap: gradiente, ...extra }));
  return cacheMat.get(chave);
}

function texturaCanvas(w, h, desenhar) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  desenhar(cv.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const cacheEmoji = new Map();
function texturaEmoji(txt) {
  if (!cacheEmoji.has(txt)) {
    cacheEmoji.set(txt, texturaCanvas(128, 128, (c) => {
      c.font = `96px ${FONTE_EMOJI}`;
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(txt, 64, 70);
    }));
  }
  return cacheEmoji.get(txt);
}

function sprite(tex, largura, altura = largura, porCima = false) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: !porCima }));
  s.scale.set(largura, altura, 1);
  if (porCima) s.renderOrder = 5;   // informação importante: nunca fica escondida atrás de prédio
  return s;
}

function plano(tex, tam, extra = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(tam, tam),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, ...extra }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

const cacheRua = new Map();
// Textura da rua: asfalto, calçada onde termina a rua, faixa amarela e as "casas" do tabuleiro.
function texturaRua(mascara) {
  if (cacheRua.has(mascara)) return cacheRua.get(mascara);
  const t = texturaCanvas(128, 128, (c, W) => {
    c.fillStyle = "#5c6370"; c.fillRect(0, 0, W, W);
    for (let i = 0; i < 70; i++) {                        // textura do asfalto
      c.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
      c.fillRect(Math.random() * W, Math.random() * W, 3, 3);
    }
    const [n, l, s, o] = [1, 2, 4, 8].map(b => (mascara & b) !== 0);
    const calc = 13;
    c.fillStyle = "#efe6d2";
    if (!n) c.fillRect(0, 0, W, calc);
    if (!s) c.fillRect(0, W - calc, W, calc);
    if (!o) c.fillRect(0, 0, calc, W);
    if (!l) c.fillRect(W - calc, 0, calc, W);
    c.fillStyle = "#c9bfa6";
    if (!n) c.fillRect(0, calc - 3, W, 3);
    if (!s) c.fillRect(0, W - calc, W, 3);
    if (!o) c.fillRect(calc - 3, 0, 3, W);
    if (!l) c.fillRect(W - calc, 0, 3, W);
    // divisa entre uma casa e a próxima (cada "seguir" anda uma casa)
    c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 4; c.setLineDash([9, 7]);
    c.beginPath();
    if (n) { c.moveTo(0, 1); c.lineTo(W, 1); }
    if (s) { c.moveTo(0, W - 1); c.lineTo(W, W - 1); }
    if (o) { c.moveTo(1, 0); c.lineTo(1, W); }
    if (l) { c.moveTo(W - 1, 0); c.lineTo(W - 1, W); }
    c.stroke();
    // faixa amarela do meio
    c.strokeStyle = "#ffd43b"; c.lineWidth = 5; c.setLineDash([12, 10]);
    c.beginPath();
    [[n, 0, -1], [l, 1, 0], [s, 0, 1], [o, -1, 0]].forEach(([tem, dx, dy]) => {
      if (tem) { c.moveTo(64, 64); c.lineTo(64 + dx * 64, 64 + dy * 64); }
    });
    c.stroke();
  });
  cacheRua.set(mascara, t);
  return t;
}

const texturaPonto = () => texturaCanvas(128, 128, (c) => {
  c.strokeStyle = "#ffffff"; c.lineWidth = 7; c.setLineDash([14, 10]);
  c.strokeRect(12, 12, 104, 104);
});

const texturaPlacaEscola = () => texturaCanvas(256, 64, (c, W, H) => {
  c.fillStyle = "#1c7ed6"; c.fillRect(0, 0, W, H);
  c.fillStyle = "#ffffff"; c.font = `800 44px ${FONTE}`;
  c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("ESCOLA", W / 2, H / 2 + 3);
});

const texturaFaixa = () => texturaCanvas(128, 128, (c) => {
  c.fillStyle = "rgba(255,255,255,.92)";
  for (let i = 0; i < 5; i++) c.fillRect(16 + i * 21, 2, 12, 26);
});

const cacheNumero = new Map();
function texturaNumero(n) {
  if (!cacheNumero.has(n)) {
    cacheNumero.set(n, texturaCanvas(128, 128, (c) => {
      c.fillStyle = "rgba(255,255,255,.92)";
      c.beginPath(); c.arc(64, 64, 50, 0, Math.PI * 2); c.fill();
      c.lineWidth = 7; c.strokeStyle = "#1f5fb0"; c.stroke();
      c.fillStyle = "#1f5fb0"; c.font = `800 66px ${FONTE}`;
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(n), 64, 70);
    }));
  }
  return cacheNumero.get(n);
}

function texturaJanelas(cor) {
  return texturaCanvas(64, 128, (c, W, H) => {
    c.fillStyle = cor; c.fillRect(0, 0, W, H);
    c.fillStyle = "#fff6c9";
    for (let y = 10; y < H - 10; y += 22) for (let x = 8; x < W - 8; x += 20) c.fillRect(x, y, 11, 12);
  });
}

// ---------- ônibus ----------
function criarOnibus(cor) {
  const g = new THREE.Group();
  const caixa = (w, h, d, c, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(c));
    m.position.set(x, y, z); m.castShadow = true; g.add(m); return m;
  };
  const corpo = new THREE.Group(); g.add(corpo);
  const add = (m) => { g.remove(m); corpo.add(m); return m; };
  add(caixa(0.5, 0.3, 0.86, cor, 0, 0.27, 0)).name = "lataria";
  add(caixa(0.46, 0.05, 0.8, "#ffffff", 0, 0.44, 0.01));
  add(caixa(0.505, 0.11, 0.58, "#2b3b55", 0, 0.33, 0.07));
  add(caixa(0.505, 0.04, 0.86, "#ffffff", 0, 0.21, 0));
  add(caixa(0.42, 0.14, 0.02, "#bfe6ff", 0, 0.33, -0.43));
  add(caixa(0.46, 0.05, 0.05, "#868e96", 0, 0.15, -0.43));
  // portas (uma de cada lado): abrem quando as crianças sobem ou descem
  const portas = {};
  for (const lado of [-1, 1]) {
    add(caixa(0.012, 0.21, 0.17, "#1b2433", lado * 0.252, 0.25, -0.24)).castShadow = false;
    const p = add(caixa(0.014, 0.2, 0.16, "#dff3ff", lado * 0.258, 0.25, -0.24));
    p.castShadow = false;
    portas[lado] = p;
  }
  // olhinhos no para-brisa: o ônibus é o mascote
  for (const lado of [-1, 1]) {
    const olho = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 12), toon("#ffffff"));
    olho.position.set(lado * 0.1, 0.34, -0.43); corpo.add(olho);
    const pupila = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), toon("#1b1b1b"));
    pupila.position.set(lado * 0.1, 0.335, -0.48); corpo.add(pupila);
    const farol = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: "#fff3a0" }));
    farol.position.set(lado * 0.17, 0.19, -0.44); corpo.add(farol);
  }
  const rodas = [];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 16), toon("#222831"));
    r.rotation.z = Math.PI / 2;
    r.position.set(x * 0.25, 0.09, z * 0.27);
    r.castShadow = true;
    g.add(r); rodas.push(r);
  }
  g.userData = { corpo, rodas, portas };
  return g;
}

export class Mapa3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.cena = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1.6, 0.1, 200);
    this.cena.add(new THREE.HemisphereLight("#e3f6ff", "#6fae4f", 2.2));
    this.sol = new THREE.DirectionalLight("#fff4d6", 2.4);
    this.sol.castShadow = true;
    this.sol.shadow.mapSize.set(1024, 1024);
    this.sol.shadow.bias = -0.002;
    this.cena.add(this.sol, this.sol.target);
    this.fase = null;
    this.anim = null;
    this.efeitos = [];
    this.portaAberta = {};
    this.bandeiras = [];
    this.previa = null;
    this.ultimo = 0;
    this.texPonto = texturaPonto();
    this.texFaixa = texturaFaixa();
    new ResizeObserver(() => this.ajustar()).observe(canvas.parentElement);
    const laco = agora => { this.quadro(agora); requestAnimationFrame(laco); };
    requestAnimationFrame(laco);
  }

  // coordenadas da grade -> mundo 3D
  px(x) { return x - this.cols / 2 + 0.5; }
  pz(y) { return y - this.linhas / 2 + 0.5; }

  ehRua(x, y) {
    const m = this.fase.mapa;
    return y >= 0 && y < m.length && x >= 0 && x < m[y].length && m[y][x] === ".";
  }

  carregar(fase, aparencia) {
    this.fase = fase;
    this.aparencia = aparencia;
    this.linhas = fase.mapa.length;
    this.cols = Math.max(...fase.mapa.map(l => l.length));
    this.montarCena();
    this.reiniciar();
    this.ajustar();
  }

  limparGrupo(g) {
    if (!g) return;
    this.cena.remove(g);
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }

  // ---------- cenário fixo ----------
  montarCena() {
    this.limparGrupo(this.mundo);
    this.limparGrupo(this.dinamico);
    this.mundo = new THREE.Group();
    this.dinamico = new THREE.Group();
    this.cena.add(this.mundo, this.dinamico);
    const W = this.cols, H = this.linhas, nivel = this.fase.nivel;

    // a ilha: água, areia e o gramado
    const agua = new THREE.Mesh(new THREE.CircleGeometry(Math.max(W, H) * 2.2, 48), toon("#4fc3f7"));
    agua.rotation.x = -Math.PI / 2; agua.position.y = -0.2; agua.receiveShadow = true;
    // escola na beira da ilha (parada de esquina): a praia cresce para caber o prédio
    const escolasFora = [...(this.localizarEscolas().values())].filter(e => e.fora);
    const extraX = escolasFora.some(e => e.x < 0 || e.x >= W) ? 1.4 : 0;
    const extraZ = escolasFora.some(e => e.y < 0 || e.y >= H) ? 1.4 : 0;
    const areia = new THREE.Mesh(new THREE.BoxGeometry(W + 1.6 + extraX, 0.3, H + 1.6 + extraZ), toon("#ffe8a3"));
    areia.position.y = -0.27; areia.receiveShadow = true;
    const base = new THREE.Mesh(new THREE.BoxGeometry(W + 0.8, 0.3, H + 0.8), toon(nivel === 3 ? "#b5d99c" : "#8fd16a"));
    base.position.y = -0.15; base.receiveShadow = true;
    this.mundo.add(agua, areia, base);

    const escolas = this.localizarEscolas();
    this.bandeiras = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (this.ehRua(x, y)) this.criarRua(x, y);
        else if (escolas.has(x + "," + y)) this.criarEscola(escolas.get(x + "," + y));
        else this.criarQuarteirao(x, y, nivel);
      }
    }
    for (const e of escolas.values()) if (e.fora) this.criarEscola(e);
    // garagem (ponto de partida)
    const [gx, gy] = this.fase.inicio.pos;
    const p = sprite(texturaEmoji("🅿️"), 0.3);
    p.position.set(this.px(gx) - 0.33, 0.2, this.pz(gy) - 0.33);
    this.mundo.add(p);

    // luz do sol enquadrando a ilha
    const r = Math.max(W, H);
    this.sol.position.set(-r * 0.6, r * 1.6, r * 0.9);
    Object.assign(this.sol.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.5, far: r * 5 });
    this.sol.shadow.camera.updateProjectionMatrix();

    this.criarPontos();
    this.criarSemaforos();
    this.onibus = criarOnibus(this.aparencia.cor);
    if (this.aparencia.adesivo) {
      const a = sprite(texturaEmoji(this.aparencia.adesivo), 0.2);
      a.position.y = 0.56; this.onibus.userData.corpo.add(a);
    }
    this.balao = sprite(null, 1.0, 0.38, true);
    this.balao.renderOrder = 10;
    this.balaoTexto = null;
    this.dinamico.add(this.onibus, this.balao);
    this.numeros = new THREE.Group();
    this.rastro = new THREE.Group();
    this.grupoPrevia = new THREE.Group();
    this.dinamico.add(this.numeros, this.rastro, this.grupoPrevia);
  }

  criarRua(x, y) {
    const mascara = (this.ehRua(x, y - 1) ? 1 : 0) | (this.ehRua(x + 1, y) ? 2 : 0) | (this.ehRua(x, y + 1) ? 4 : 0) | (this.ehRua(x - 1, y) ? 8 : 0);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ map: texturaRua(mascara) }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(this.px(x), 0.003, this.pz(y));
    m.receiveShadow = true;
    this.mundo.add(m);
  }

  // Cada ponto de entrega é uma escola, construída no terreno ao lado da parada.
  localizarEscolas() {
    const ocupado = new Map();
    this.escolaDoDestino = new Map();
    const VIZ = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (const p of this.fase.passageiros) {
      const chave = p.destino.join(",");
      if (this.escolaDoDestino.has(chave)) continue;
      const [dx0, dy0] = p.destino;
      const dentro = (x, y) => x >= 0 && y >= 0 && x < this.cols && y < this.linhas;
      let achou = null;
      for (const fora of [false, true]) {          // primeiro um terreno da ilha; se não houver, a beira da ilha
        for (const [dx, dy] of VIZ) {
          const x = dx0 + dx, y = dy0 + dy;
          if (dentro(x, y) === fora || this.ehRua(x, y) || ocupado.has(x + "," + y)) continue;
          achou = { x, y, frente: [-dx, -dy], fora };
          break;
        }
        if (achou) break;
      }
      if (!achou) continue;
      ocupado.set(achou.x + "," + achou.y, achou);
      this.escolaDoDestino.set(chave, achou);
    }
    return ocupado;
  }

  criarEscola(e) {
    const cx = this.px(e.x), cz = this.pz(e.y);
    const chao = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1), toon("#9be07a"));
    chao.position.set(cx, 0.06, cz); chao.receiveShadow = true;
    this.mundo.add(chao);
    const g = new THREE.Group();
    g.position.set(cx, 0.12, cz);
    g.rotation.y = Math.atan2(-e.frente[0], -e.frente[1]);   // a frente (-z) olha para a rua
    g.scale.setScalar(1.12);
    const add = (geo, cor, x, y, z, sombra = true) => {
      const m = new THREE.Mesh(geo, typeof cor === "string" ? toon(cor) : cor);
      m.position.set(x, y, z); m.castShadow = sombra; m.receiveShadow = true;
      g.add(m); return m;
    };
    add(new THREE.BoxGeometry(0.9, 0.012, 0.34), "#f3e2bf", 0, 0.006, -0.3, false);      // pátio
    add(new THREE.BoxGeometry(0.8, 0.34, 0.44), "#fff1d6", 0, 0.17, 0.13);               // prédio
    add(new THREE.BoxGeometry(0.86, 0.06, 0.5), "#f76707", 0, 0.37, 0.13);               // telhado
    add(new THREE.BoxGeometry(0.2, 0.22, 0.2), "#fff1d6", 0, 0.51, 0.13);                // torre do sino
    const topo = add(new THREE.ConeGeometry(0.18, 0.2, 4), "#e8590c", 0, 0.72, 0.13);
    topo.rotation.y = Math.PI / 4;
    add(new THREE.SphereGeometry(0.05, 12, 10), "#fcc419", 0, 0.5, 0.02, false);         // sino
    add(new THREE.BoxGeometry(0.15, 0.21, 0.02), "#1c7ed6", 0, 0.105, -0.095, false);    // porta
    for (const x of [-0.26, 0.26]) add(new THREE.BoxGeometry(0.15, 0.11, 0.02), "#a5d8ff", x, 0.17, -0.095, false);
    const placa = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.1), new THREE.MeshBasicMaterial({ map: texturaPlacaEscola() }));
    placa.position.set(0, 0.28, -0.1); placa.rotation.y = Math.PI;
    g.add(placa);
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.52, 6), "#adb5bd", 0.38, 0.26, -0.32); // mastro
    const piv = new THREE.Group();
    piv.position.set(0.38, 0.45, -0.32);
    const bandeira = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.008), toon("#2f9e44"));
    bandeira.position.x = 0.075; bandeira.castShadow = true;
    const losango = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.01), toon("#ffd43b"));
    losango.position.x = 0.075; losango.rotation.z = Math.PI / 4;
    piv.add(bandeira, losango);
    g.add(piv);
    this.bandeiras.push(piv);
    this.mundo.add(g);
    g.updateMatrixWorld(true);
    e.porta = g.localToWorld(new THREE.Vector3(0, 0, -0.17));    // onde a criança chega (pés no chão)
    e.topo = new THREE.Vector3(cx, 1.3, cz);
  }

  criarQuarteirao(x, y, nivel) {
    const cx = this.px(x), cz = this.pz(y);
    const chao = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1), toon(nivel === 3 ? "#c3e3a6" : "#9be07a"));
    chao.position.set(cx, 0.06, cz); chao.receiveShadow = true;
    this.mundo.add(chao);
    const h = (x * 31 + y * 17 + x * y * 7) % 7;
    const add = (geo, cor, px, py, pz, sombra = true) => {
      const m = new THREE.Mesh(geo, typeof cor === "string" ? toon(cor) : cor);
      m.position.set(cx + px, py, cz + pz); m.castShadow = sombra; m.receiveShadow = true;
      this.mundo.add(m); return m;
    };
    if (nivel === 3 && h <= 3) {
      const cor = CORES_PREDIO[(x * 5 + y * 3) % CORES_PREDIO.length];
      const alt = 0.42 + (h % 3) * 0.16;
      const lado = new THREE.MeshToonMaterial({ map: texturaJanelas(cor), gradientMap: gradiente });
      const topo = toon(cor);
      add(new THREE.BoxGeometry(0.62, alt, 0.62), [lado, lado, topo, topo, lado, lado], 0, 0.12 + alt / 2, 0);
      add(new THREE.BoxGeometry(0.66, 0.05, 0.66), "#ffffff", 0, 0.12 + alt + 0.02, 0);
      return;
    }
    if (h <= 2) {
      const parede = CORES_PAREDE[(x + y) % CORES_PAREDE.length];
      const telhado = CORES_CASA[(x * 5 + y * 3) % CORES_CASA.length];
      add(new THREE.BoxGeometry(0.5, 0.32, 0.46), parede, 0, 0.28, 0.04);
      const t = add(new THREE.ConeGeometry(0.42, 0.3, 4), telhado, 0, 0.59, 0.04);
      t.rotation.y = Math.PI / 4;
      add(new THREE.BoxGeometry(0.1, 0.17, 0.02), "#a0522d", 0, 0.2, 0.28);
      add(new THREE.BoxGeometry(0.1, 0.09, 0.02), "#a5d8ff", -0.15, 0.3, 0.28, false);
      add(new THREE.BoxGeometry(0.1, 0.09, 0.02), "#a5d8ff", 0.15, 0.3, 0.28, false);
    } else if (h <= 4) {
      add(new THREE.CylinderGeometry(0.04, 0.05, 0.26, 8), "#8d5a3b", 0, 0.25, 0);
      add(new THREE.IcosahedronGeometry(0.27, 1), nivel === 2 ? "#37b24d" : "#51cf66", 0, 0.52, 0);
      add(new THREE.IcosahedronGeometry(0.17, 1), "#69db7c", 0.12, 0.66, 0.05);
    } else if (h === 5) {
      ["#ff8cc6", "#ffe066", "#ffffff", "#ff8787"].forEach((cor, i) => {
        add(new THREE.SphereGeometry(0.05, 8, 6), cor, -0.2 + i * 0.13, 0.15, (i % 2) * 0.2 - 0.1, false);
      });
    }
  }

  criarPontos() {
    this.pontos = [];
    this.fase.passageiros.forEach((p, i) => {
      const destino = this.criarParada(p.destino);
      const escola = this.escolaDoDestino.get(p.destino.join(","));
      const icone = sprite(texturaEmoji(p.destino_icone), 0.56, 0.56, true);
      if (escola) icone.position.copy(escola.topo);
      else icone.position.set(this.px(p.destino[0]) + 0.28, 0.72, this.pz(p.destino[1]) - 0.28);
      const iconeY = icone.position.y;
      this.dinamico.add(icone);
      const origem = p.origem ? this.criarParada(p.origem, true) : null;
      const pessoa = sprite(texturaEmoji(p.icone), 0.52, 0.52, true);
      const ok = sprite(texturaEmoji("✅"), 0.24, 0.24, true);
      this.dinamico.add(pessoa, ok);
      // lugar onde a criança fica depois de entregue: na porta da escola
      const chegada = escola ? escola.porta.clone() : new THREE.Vector3(this.px(p.destino[0]) - 0.22, 0, this.pz(p.destino[1]) - 0.18);
      this.pontos.push({ p, destino, origem, icone, iconeY, pessoa, ok, chegada, fase: i * 0.9 });
    });
  }

  criarParada([x, y], comPoste = false) {
    const quadro = plano(this.texPonto, 0.92);
    quadro.position.set(this.px(x), 0.012, this.pz(y));
    const anel = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 40),
      new THREE.MeshBasicMaterial({ color: "#ffe066", transparent: true, opacity: 0, depthWrite: false }));
    anel.rotation.x = -Math.PI / 2;
    anel.position.set(this.px(x), 0.016, this.pz(y));
    this.mundo.add(quadro);
    this.dinamico.add(anel);
    if (comPoste) {
      const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), toon("#adb5bd"));
      poste.position.set(this.px(x) + 0.42, 0.25, this.pz(y) - 0.42); poste.castShadow = true;
      const placa = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.02), toon("#1c7ed6"));
      placa.position.set(this.px(x) + 0.42, 0.5, this.pz(y) - 0.42); placa.castShadow = true;
      this.mundo.add(poste, placa);
    }
    return anel;
  }

  criarSemaforos() {
    this.semaforos = this.fase.semaforos.map(s => {
      const [x, y] = s.pos;
      const cx = this.px(x), cz = this.pz(y);
      const horizontal = this.ehRua(x - 1, y) || this.ehRua(x + 1, y);
      const faixa = plano(this.texFaixa, 1);
      faixa.position.set(cx, 0.01, cz);
      if (!horizontal) faixa.rotation.z = Math.PI / 2;
      const tinta = plano(null, 1, { color: "#ff3b3b", opacity: 0.25 });
      tinta.material.map = null;
      tinta.position.set(cx, 0.014, cz);
      const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 8), toon("#495057"));
      poste.position.set(cx - 0.42, 0.31, cz + 0.42); poste.castShadow = true;
      const cabeca = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.28, 0.12), toon("#212529"));
      cabeca.position.set(cx - 0.42, 0.72, cz + 0.42); cabeca.castShadow = true;
      const verm = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshBasicMaterial({ color: "#ff4b4b" }));
      verm.position.set(cx - 0.42, 0.78, cz + 0.49);
      const verde = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshBasicMaterial({ color: "#3dff6e" }));
      verde.position.set(cx - 0.42, 0.66, cz + 0.49);
      const contador = sprite(null, 0.34, 0.34, true);
      contador.visible = false;
      contador.position.set(cx - 0.42, 1.0, cz + 0.42);
      this.mundo.add(faixa, poste, cabeca);
      this.dinamico.add(tinta, verm, verde, contador);
      return { s, tinta, verm, verde, contador, texto: null };
    });
  }

  // ---------- estado / animação ----------
  reiniciar() {
    if (!this.fase) return;
    const f = this.fase;
    if (this.anim) { this.anim.resolve(false); this.anim = null; }
    this.efeitos.forEach(e => e.obj && this.dinamico.remove(e.obj));
    this.efeitos = [];
    this.estado = {
      x: f.inicio.pos[0], y: f.inicio.pos[1], ang: angulo(f.inicio.dir),
      passageiros: f.passageiros.map(p => (p.origem ? "esperando" : "a_bordo")),
      turno: 0, rosto: "🙂", tremor: 0, pulo: 0, inclina: 0, balao: null,
    };
    this.limparFilhos(this.rastro);
    this.rastroPos = [f.inicio.pos[0], f.inicio.pos[1]];
    this.atualizarNumeros();
    this.desenharPrevia();
  }

  limparFilhos(g) {
    while (g.children.length) {
      const c = g.children.pop();
      c.geometry?.dispose();
    }
  }

  animarPasso(passo, duracao) {
    if (reduzido()) duracao = Math.min(duracao, 120);
    if (passo.acao === "condicao") duracao *= 0.6;
    const temGente = passo.acao === "parar_no_ponto" && (passo.subiram?.length || passo.desceram?.length);
    if (temGente && !reduzido()) duracao = Math.max(duracao, 1900);
    this.numeros.visible = false;
    this.grupoPrevia.visible = false;
    const de = { ...this.estado };
    let dAng = angulo(passo.dir) - de.ang;
    while (dAng > Math.PI) dAng -= 2 * Math.PI;
    while (dAng < -Math.PI) dAng += 2 * Math.PI;
    if (this.anim) this.anim.resolve(false);
    return new Promise(resolve => {
      this.anim = { passo, de, dAng, duracao, inicio: performance.now(), resolve };
      if (temGente) this.criancasNaParada(passo, duracao);
      if (passo.acao === "condicao") this.estado.balao = { texto: (passo.cond === "sinal_vermelho" ? "🚦" : "🧍") + "?", ate: Infinity };
    });
  }

  atualizarAnim(agora) {
    const a = this.anim;
    if (!a) return;
    const { passo, de, dAng } = a;
    const t = Math.min(1, (agora - a.inicio) / a.duracao);
    const e = suave(t);
    const est = this.estado;
    est.tremor = 0; est.pulo = 0; est.inclina = 0;
    if (passo.acao === "batida") {
      const alvo = passo.alvo || [de.x, de.y];
      const ida = Math.sin(Math.PI * Math.min(1, t * 1.4)) * 0.3;
      est.x = lerp(de.x, alvo[0], ida);
      est.y = lerp(de.y, alvo[1], ida);
      est.tremor = t > 0.3 ? Math.sin(t * 60) * (1 - t) * 0.06 : 0;
      est.rosto = "😵";
      if (t > 0.3 && !a.estourou) {
        a.estourou = true;
        this.efeito({ tipo: "subir", texto: "💥", x: lerp(de.x, alvo[0], 0.5), y: lerp(de.y, alvo[1], 0.5), dur: 800, tam: 0.6, altura: 0.4 });
      }
    } else if (passo.acao === "condicao") {
      if (t > 0.45) est.balao = { texto: passo.valor ? "✅ Sim" : "❌ Não", ate: Infinity };
    } else {
      est.x = lerp(de.x, passo.x, e);
      est.y = lerp(de.y, passo.y, e);
      est.ang = de.ang + dAng * e;
      if (dAng) est.inclina = Math.sin(Math.PI * t) * 0.12 * Math.sign(dAng);
      if (passo.acao === "parar_no_ponto" || passo.acao === "esperar") est.pulo = Math.sin(t * Math.PI) * 0.06;
      if (passo.acao === "seguir") this.girarRodas(0.35);
    }
    if (t < 1) return;

    this.anim = null;
    est.ang = passo.acao === "batida" ? de.ang : angulo(passo.dir);
    est.tremor = 0; est.pulo = 0; est.inclina = 0;
    if (passo.acao !== "condicao") {
      est.balao = null;
      est.passageiros = passo.passageiros;
      est.turno = passo.turno + 1;
    } else {
      est.balao.ate = agora + 500;
    }
    if (passo.acao === "seguir") this.adicionarRastro(passo.x, passo.y);
    if (passo.acao !== "batida" && passo.acao !== "condicao") {
      est.rosto = passo.evento === "furou_sinal" ? "😬"
        : passo.evento === "parada_errada" || passo.evento === "esperou_verde" ? "🤔"
        : passo.subiram?.length || passo.desceram?.length ? "😄" : "🙂";
    }
    this.efeitosDoPasso(passo);
    if (passo.acao !== "batida") this.atualizarNumeros();
    a.resolve(true);
  }

  girarRodas(v) {
    for (const r of this.onibus.userData.rodas) r.rotation.x -= v;
  }

  adicionarRastro(x, y) {
    const [x0, y0] = this.rastroPos;
    const geo = new THREE.CircleGeometry(0.05, 12);
    const mat = toon(this.aparencia.cor, { transparent: true, opacity: 0.75 });
    for (let i = 1; i <= 4; i++) {
      const d = new THREE.Mesh(geo, mat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(this.px(lerp(x0, x, i / 4)), 0.02, this.pz(lerp(y0, y, i / 4)));
      this.rastro.add(d);
    }
    this.rastroPos = [x, y];
  }

  // Números 1, 2, 3… nas casas à frente do ônibus: quantos "seguir" até cada uma.
  atualizarNumeros() {
    this.limparFilhos(this.numeros);
    const [dx, dy] = DELTA[DIRS[Math.round(this.estado.ang / (Math.PI / 2)) % 4]] || [0, 0];
    let x = Math.round(this.estado.x), y = Math.round(this.estado.y);
    for (let n = 1; n <= MAX_NUMEROS; n++) {
      x += dx; y += dy;
      if (!this.ehRua(x, y)) break;
      const m = plano(texturaNumero(n), 0.42, { opacity: Math.max(0.35, 1 - (n - 1) * 0.1) });
      m.position.set(this.px(x), 0.025, this.pz(y));
      m.renderOrder = 2;
      this.numeros.add(m);
    }
    this.numeros.visible = true;
  }

  // Prévia: linha fantasma até onde o programa leva o ônibus (antes de apertar Executar).
  mostrarPrevia(passos) {
    this.previa = passos;
    if (this.fase) this.desenharPrevia();
  }

  desenharPrevia() {
    this.limparFilhos(this.grupoPrevia);
    const passos = this.previa;
    this.grupoPrevia.visible = !!passos && !this.anim;
    if (!passos?.length) return;
    let [x0, y0] = this.fase.inicio.pos;
    const geo = new THREE.CircleGeometry(0.045, 10);
    const mat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85, depthWrite: false });
    for (const p of passos) {
      if (p.acao !== "seguir") continue;
      for (let i = 1; i <= 5; i++) {
        const d = new THREE.Mesh(geo, mat);
        d.rotation.x = -Math.PI / 2;
        d.position.set(this.px(lerp(x0, p.x, i / 5)), 0.03, this.pz(lerp(y0, p.y, i / 5)));
        this.grupoPrevia.add(d);
      }
      [x0, y0] = [p.x, p.y];
    }
    const ultimo = passos[passos.length - 1];
    if (ultimo.acao === "batida" && ultimo.alvo) {
      const x = sprite(texturaEmoji("❗"), 0.44);
      x.position.set(this.px(lerp(ultimo.x, ultimo.alvo[0], 0.6)), 0.3, this.pz(lerp(ultimo.y, ultimo.alvo[1], 0.6)));
      this.grupoPrevia.add(x);
    } else {
      const fantasma = criarOnibus("#ffffff");
      fantasma.traverse(o => {
        if (o.material) { o.material = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.35, depthWrite: false }); o.castShadow = false; }
      });
      fantasma.position.set(this.px(ultimo.x), 0, this.pz(ultimo.y));
      fantasma.rotation.y = -angulo(ultimo.dir);
      this.grupoPrevia.add(fantasma);
    }
  }

  // Crianças descendo (até a porta da escola, dando tchau) e subindo (do ponto até a porta do ônibus).
  criancasNaParada(passo, dur) {
    const porNome = nome => this.fase.passageiros.findIndex(p => p.nome === nome);
    const [fx, fz] = DELTA[passo.dir];
    const frente = new THREE.Vector3(fx, 0, fz), direita = new THREE.Vector3(-fz, 0, fx);
    const centro = new THREE.Vector3(this.px(passo.x), 0, this.pz(passo.y));
    const ladoPara = alvo => (direita.dot(alvo.clone().sub(centro)) < 0 ? -1 : 1);
    const portaOnibus = (lado, fora) => centro.clone().addScaledVector(direita, lado * (fora ? 0.42 : 0.3)).addScaledVector(frente, -0.24)
      .setY(fora ? 0 : 0.14);
    let k = 0;
    for (const nome of passo.desceram || []) {
      const i = porNome(nome);
      if (i < 0) continue;
      const { p, chegada } = this.pontos[i];
      const lado = ladoPara(chegada);
      const calcada = centro.clone().addScaledVector(chegada.clone().sub(centro).setY(0).normalize(), 0.45).setY(0.02);
      const atraso = k++ * 0.14;
      this.efeito({
        tipo: "andar", nome: p.nome, icone: p.icone, dur, lado, escondidoAntes: true, aceno: 0.8,
        trechos: [
          { de: portaOnibus(lado, false), para: portaOnibus(lado, true), ini: 0.05, fim: 0.22, pulo: true },
          { de: portaOnibus(lado, true), para: calcada, ini: 0.22, fim: 0.45 },
          { de: calcada, para: chegada, ini: 0.45, fim: 0.78 },
        ].map(t => ({ ...t, ini: atraso + t.ini * (1 - atraso), fim: atraso + t.fim * (1 - atraso) })),
      });
    }
    for (const nome of passo.subiram || []) {
      const i = porNome(nome);
      if (i < 0) continue;
      const { p } = this.pontos[i];
      const espera = new THREE.Vector3(this.px(p.origem[0]) - 0.22, 0.04, this.pz(p.origem[1]) - 0.18);
      const lado = ladoPara(espera);
      const atraso = k++ * 0.14;
      this.efeito({
        tipo: "andar", nome: p.nome, icone: p.icone, dur, lado, someDepois: atraso + 0.8 * (1 - atraso),
        trechos: [
          { de: espera, para: portaOnibus(lado, true), ini: 0.1, fim: 0.55 },
          { de: portaOnibus(lado, true), para: portaOnibus(lado, false), ini: 0.55, fim: 0.78, pulo: true },
        ].map(t => ({ ...t, ini: atraso + t.ini * (1 - atraso), fim: atraso + t.fim * (1 - atraso) })),
      });
    }
  }

  efeitosDoPasso(passo) {
    const porNome = nome => this.fase.passageiros.find(p => p.nome === nome);
    for (const nome of passo.desceram || []) {
      const p = porNome(nome);
      if (!p) continue;
      const e = this.escolaDoDestino.get(p.destino.join(","));
      if (e) this.efeito({ tipo: "subir", texto: "💛", x: e.x, y: e.y, dur: 1000, altura: 0.9 });
      else this.efeito({ tipo: "subir", texto: "💛", x: p.destino[0], y: p.destino[1], dur: 1000 });
    }
    if (passo.evento === "esperou_verde") this.efeito({ tipo: "subir", texto: "📯", x: passo.x, y: passo.y + 0.3, dur: 1000 });
    if (passo.evento === "furou_sinal") this.efeito({ tipo: "subir", texto: "🚨", x: passo.x, y: passo.y, dur: 1000 });
  }

  efeito(e) {
    if (reduzido() && e.tipo !== "voar" && e.tipo !== "andar") return;
    e.inicio = performance.now();
    if (e.tipo === "voar") e.obj = sprite(texturaEmoji(e.icone), 0.5, 0.5, true);
    if (e.tipo === "andar") {
      e.obj = sprite(texturaEmoji(e.icone), 0.46, 0.46, true);
      if (e.aceno) { e.mao = sprite(texturaEmoji("👋"), 0.26, 0.26, true); e.mao.visible = false; this.dinamico.add(e.mao); }
    }
    if (e.tipo === "subir") e.obj = sprite(texturaEmoji(e.texto), e.tam || 0.44, e.tam || 0.44, true);
    if (e.obj) this.dinamico.add(e.obj);
    this.efeitos.push(e);
  }

  comemorar() {
    this.estado.rosto = "🤩";
    if (reduzido()) return;
    this.festa = performance.now();
    const geo = new THREE.PlaneGeometry(0.08, 0.04);
    for (let i = 0; i < 140; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: CORES_CONFETE[i % CORES_CONFETE.length], side: THREE.DoubleSide }));
      const e = {
        tipo: "confete", obj: m, inicio: performance.now(), dur: 2200 + Math.random() * 900,
        x: (Math.random() - 0.5) * this.cols, z: (Math.random() - 0.5) * this.linhas, y: 2.5 + Math.random() * 1.5,
        vy: 0.9 + Math.random() * 0.8, giro: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      };
      this.dinamico.add(m);
      this.efeitos.push(e);
    }
  }

  // ---------- laço de desenho ----------
  quadro(agora) {
    if (!this.fase || this.canvas.offsetParent === null || document.hidden) return;
    if (!this.anim && !this.efeitos.length && agora - this.ultimo < 1000 / 30) return;
    this.ultimo = agora;
    this.atualizarAnim(agora);
    this.atualizarCena(agora);
    this.renderer.render(this.cena, this.camera);
  }

  atualizarCena(agora) {
    const est = this.estado;
    // ônibus
    const pulo = this.festa && agora - this.festa < 1200 ? Math.abs(Math.sin((agora - this.festa) / 150)) * 0.18 : 0;
    this.onibus.position.set(this.px(est.x) + est.tremor, pulo + est.pulo, this.pz(est.y));
    this.onibus.rotation.y = -est.ang;
    this.onibus.userData.corpo.rotation.z = est.inclina;
    this.onibus.userData.corpo.position.y = Math.sin(agora / 180) * 0.006;
    for (const lado of [-1, 1]) {
      const porta = this.onibus.userData.portas[lado];
      const alvo = (this.portaAberta[lado] || 0) > agora ? -0.08 : -0.24;   // a folha desliza para trás
      porta.position.z += (alvo - porta.position.z) * 0.3;
    }
    for (const b of this.bandeiras) b.rotation.y = Math.sin(agora / 380) * 0.35;

    // balão em cima do ônibus
    if (est.balao && agora > est.balao.ate) est.balao = null;
    const aBordo = est.passageiros.filter(s => s === "a_bordo").length;
    const texto = est.balao ? est.balao.texto : `${est.rosto}${aBordo ? " " + aBordo : ""}`;
    if (texto !== this.balaoTexto) {
      this.balaoTexto = texto;
      const destaque = !!est.balao;
      this.balao.material.map?.dispose();
      this.balao.material.map = texturaCanvas(256, 96, (c) => {
        c.fillStyle = destaque ? "#fff7d6" : "rgba(255,255,255,.96)";
        c.strokeStyle = destaque ? "#8a55d8" : "rgba(0,0,0,.12)"; c.lineWidth = 6;
        c.beginPath(); c.roundRect ? c.roundRect(4, 4, 248, 72, 30) : c.rect(4, 4, 248, 72); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(118, 74); c.lineTo(128, 92); c.lineTo(138, 74); c.fill();
        c.fillStyle = "#2b2238"; c.font = `800 56px ${FONTE}, ${FONTE_EMOJI}`;
        c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(texto, 128, 42);
      });
      this.balao.material.needsUpdate = true;
    }
    this.balao.position.set(this.onibus.position.x, 0.92 + this.onibus.position.y, this.onibus.position.z);

    // passageiros e pontos
    const pulso = (Math.sin(agora / 260) + 1) / 2;
    this.pontos.forEach((pt, i) => {
      const estado = est.passageiros[i];
      const { p } = pt;
      pt.destino.material.opacity = estado === "a_bordo" ? 0.35 + pulso * 0.55 : 0;
      if (pt.origem) pt.origem.material.opacity = estado === "esperando" ? 0.35 + pulso * 0.55 : 0;
      pt.icone.position.y = pt.iconeY + Math.sin(agora / 400 + i) * 0.05;
      const voando = this.efeitos.some(e => (e.tipo === "voar" || e.tipo === "andar") && e.nome === p.nome);
      pt.pessoa.visible = !voando && estado !== "a_bordo";
      pt.ok.visible = estado === "entregue" && !voando;
      if (estado === "esperando") {
        pt.pessoa.position.set(this.px(p.origem[0]) - 0.22, 0.3 + Math.abs(Math.sin(agora / 300 + pt.fase)) * 0.07, this.pz(p.origem[1]) - 0.18);
      } else if (estado === "entregue") {
        pt.pessoa.position.set(pt.chegada.x, pt.chegada.y + 0.26 + Math.abs(Math.sin(agora / 500 + pt.fase)) * 0.03, pt.chegada.z);
        pt.ok.position.set(pt.chegada.x + 0.16, pt.chegada.y + 0.56, pt.chegada.z);
      }
    });

    // semáforos
    for (const sm of this.semaforos) {
      const vermelho = est.turno < sm.s.vermelho_ate;
      sm.tinta.visible = vermelho;
      sm.tinta.material.opacity = 0.18 + 0.14 * pulso;
      sm.verm.material.color.set(vermelho ? "#ff4b4b" : "#5c1f1f");
      sm.verde.material.color.set(vermelho ? "#1f3d24" : "#3dff6e");
      const txt = vermelho ? String(sm.s.vermelho_ate - est.turno) : null;
      sm.contador.visible = !!txt;
      if (txt && txt !== sm.texto) {
        sm.texto = txt;
        sm.contador.material.map?.dispose();
        sm.contador.material.map = texturaCanvas(128, 128, (c) => {
          c.fillStyle = "#ffffff"; c.beginPath(); c.arc(64, 64, 56, 0, Math.PI * 2); c.fill();
          c.lineWidth = 8; c.strokeStyle = "#e03131"; c.stroke();
          c.fillStyle = "#e03131"; c.font = `800 70px ${FONTE}`;
          c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(txt, 64, 70);
        });
        sm.contador.material.needsUpdate = true;
      }
    }

    // efeitos
    this.efeitos = this.efeitos.filter(e => {
      const t = (agora - e.inicio) / e.dur;
      if (t >= 1) { this.dinamico.remove(e.obj); if (e.mao) this.dinamico.remove(e.mao); return false; }
      if (e.tipo === "andar") {
        const tr = e.trechos.find(s => t <= s.fim) || e.trechos[e.trechos.length - 1];
        const u = Math.min(1, Math.max(0, (t - tr.ini) / (tr.fim - tr.ini)));
        const pos = new THREE.Vector3().lerpVectors(tr.de, tr.para, tr.pulo ? u : suave(u));
        const andando = !tr.pulo && u > 0 && u < 1;
        pos.y += 0.23 + (tr.pulo ? Math.sin(Math.PI * u) * 0.16 : andando ? Math.abs(Math.sin(u * Math.PI * 6)) * 0.05 : 0);
        e.obj.position.copy(pos);
        e.obj.material.rotation = andando ? Math.sin(u * Math.PI * 6) * 0.12 : 0;
        e.obj.visible = !(e.escondidoAntes && t < e.trechos[0].ini) && !(e.someDepois && t > e.someDepois);
        const aberta = t >= e.trechos[0].ini - 0.05 && t <= (e.someDepois || e.trechos[0].fim) + 0.05;
        if (aberta) this.portaAberta[e.lado] = agora + 80;
        if (e.mao) {
          e.mao.visible = t > e.aceno;
          e.mao.position.set(pos.x + 0.2, pos.y + 0.12 + Math.sin(agora / 90) * 0.02, pos.z);
          e.mao.material.rotation = Math.sin(agora / 110) * 0.5;
          if (t > e.aceno) e.obj.position.y += Math.abs(Math.sin((t - e.aceno) * Math.PI * 4)) * 0.06;
        }
      } else if (e.tipo === "voar") {
        const k = suave(t);
        e.obj.position.set(this.px(lerp(e.de[0], e.para[0], k)), 0.3 + Math.sin(Math.PI * t) * 0.5, this.pz(lerp(e.de[1], e.para[1], k)));
      } else if (e.tipo === "subir") {
        e.obj.position.set(this.px(e.x), (e.altura || 0.5) + t * 0.6, this.pz(e.y));
        e.obj.material.opacity = 1 - t;
      } else if (e.tipo === "confete") {
        const s = (agora - e.inicio) / 1000;
        e.obj.position.set(e.x, Math.max(0.03, e.y - e.vy * s), e.z);
        e.obj.rotation.set(e.giro.x * s, e.giro.y * s, e.giro.z * s);
      }
      return true;
    });
  }

  // ---------- tamanho e câmera ----------
  ajustar() {
    if (!this.fase) return;
    const caixa = this.canvas.parentElement;
    const largura = caixa.clientWidth || 400;
    // No computador o painel de blocos fica por cima do mapa, no canto direito:
    // o canvas ocupa a caixa toda e a ilha é centralizada na parte livre.
    const painel = caixa.querySelector(".painel-codigo");
    const porCima = painel && getComputedStyle(painel).position === "absolute";
    this.margem = porCima ? painel.offsetWidth + 20 : 0;
    const estreita = innerWidth <= 860;
    const altMax = estreita ? Math.max(220, Math.min(380, innerHeight * 0.42)) : 420;
    const proporcao = (this.linhas * 0.8 + 1.6) / (this.cols + 1.6);
    const w = Math.round(largura);
    const h = porCima ? Math.round(caixa.clientHeight) : Math.round(Math.max(200, Math.min(altMax, w * proporcao)));
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + "px";
    this.canvas.style.height = h + "px";
    this.camera.aspect = w / h;
    this.enquadrar();
    this.atualizarCena(performance.now());
    this.renderer.render(this.cena, this.camera);
  }

  // Afasta a câmera até a ilha inteira caber na tela (vista inclinada, de frente para o norte).
  enquadrar() {
    let W = this.cols / 2 + 0.35, H = this.linhas / 2 + 0.35;
    for (const e of this.escolaDoDestino?.values() || []) {
      if (!e.fora) continue;
      W = Math.max(W, Math.abs(this.px(e.x)) + 0.5);
      H = Math.max(H, Math.abs(this.pz(e.y)) + 0.5);
    }
    const cantos = [];
    for (const x of [-W, W]) for (const z of [-H, H]) for (const y of [0, 0.5]) cantos.push(new THREE.Vector3(x, y, z));
    const elev = 58 * Math.PI / 180;
    const dir = new THREE.Vector3(0, Math.sin(elev), Math.cos(elev));
    const alvo = new THREE.Vector3(0, 0, 0.1);
    const w = this.renderer.domElement.width / this.renderer.getPixelRatio();
    const h = this.renderer.domElement.height / this.renderer.getPixelRatio();
    const m = Math.min(this.margem || 0, w * 0.6);
    if (m) this.camera.setViewOffset(w, h, m / 2, 0, w, h);   // centro da ilha no meio da parte livre
    else this.camera.clearViewOffset();
    const direitaMax = 1 - (2 * m) / w - 0.02;
    let d = 2;
    for (; d < 60; d += 0.25) {
      this.camera.position.copy(alvo).addScaledVector(dir, d);
      this.camera.lookAt(alvo);
      this.camera.updateMatrixWorld();
      this.camera.updateProjectionMatrix();
      if (cantos.every(c => { const p = c.clone().project(this.camera); return p.x > -0.98 && p.x < direitaMax && Math.abs(p.y) < 0.97; })) break;
    }
  }
}

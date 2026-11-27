// Sons gerados na hora (Web Audio) e narração da Dona Graça (Web Speech).
let ctx = null;
let ligado = true;

export function setSom(v) {
  ligado = v;
  if (!v) pararFala();
}

function audio() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function nota(freq, inicio, dur, tipo = "square", vol = 0.12) {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = tipo;
  o.frequency.value = freq;
  const t = a.currentTime + inicio;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.02);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function buzina(tipo = "buzina_normal") {
  if (!ligado) return;
  if (tipo === "buzina_musical") {
    [523, 659, 784, 1046].forEach((f, i) => nota(f, i * 0.12, 0.14, "triangle", 0.18));
  } else if (tipo === "buzina_fonfon") {
    nota(220, 0, 0.22, "sawtooth", 0.1); nota(185, 0.28, 0.3, "sawtooth", 0.1);
  } else {
    nota(440, 0, 0.18); nota(440, 0.24, 0.25);
  }
}

export function sucesso() {
  if (!ligado) return;
  [523, 659, 784].forEach((f, i) => nota(f, i * 0.1, 0.18, "triangle", 0.15));
  nota(1046, 0.32, 0.4, "triangle", 0.15);
}

export function freio() {
  if (!ligado) return;
  nota(300, 0, 0.12, "sawtooth", 0.08); nota(200, 0.1, 0.25, "sawtooth", 0.08);
}

export function clique() {
  if (!ligado) return;
  nota(880, 0, 0.05, "sine", 0.06);
}

export function embarque() {
  if (!ligado) return;
  nota(660, 0, 0.08, "sine", 0.1); nota(990, 0.08, 0.12, "sine", 0.1);
}

let vozPt = null;
function escolherVoz() {
  if (!("speechSynthesis" in window)) return;
  const vozes = speechSynthesis.getVoices();
  vozPt = vozes.find(v => v.lang === "pt-BR" && /female|francisca|maria|luciana/i.test(v.name))
       || vozes.find(v => v.lang === "pt-BR")
       || vozes.find(v => v.lang && v.lang.startsWith("pt")) || null;
}
if ("speechSynthesis" in window) {
  escolherVoz();
  speechSynthesis.onvoiceschanged = escolherVoz;
}

export function falar(texto) {
  if (!ligado || !("speechSynthesis" in window) || !texto) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ""));
  u.lang = "pt-BR";
  if (vozPt) u.voice = vozPt;
  u.rate = 1.02;
  u.pitch = 1.1;
  speechSynthesis.speak(u);
}

export function pararFala() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

// Desenho do motorista (SVG) e do ônibus Ludovico (canvas).
export const PELES = ["#f9dcc4", "#eebb93", "#c98e62", "#9a6440", "#6b4128", "#4a2c1a"];
export const CABELOS = [
  { id: "curto", nome: "Curto" },
  { id: "longo", nome: "Longo" },
  { id: "cacheado", nome: "Cacheado" },
  { id: "tranca", nome: "Tranças" },
  { id: "careca", nome: "Careca" },
];
export const CORES_CABELO = ["#2b1b12", "#6b3e1f", "#c98b3a", "#e8d38a", "#8a8a8a", "#d94f7a"];

function cabeloSvg(tipo, cor) {
  switch (tipo) {
    case "longo":
      return `<path d="M58 92 Q56 40 100 38 Q144 40 142 92 L146 150 Q130 140 128 108 Q100 70 72 108 Q70 140 54 150 Z" fill="${cor}"/>`;
    case "cacheado":
      return [ [70,62],[86,48],[104,44],[122,50],[136,64],[62,82],[140,84] ]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="17" fill="${cor}"/>`).join("");
    case "tranca":
      return `<path d="M62 86 Q62 42 100 40 Q138 42 138 86 Q120 62 100 62 Q80 62 62 86 Z" fill="${cor}"/>
              <rect x="52" y="84" width="12" height="62" rx="6" fill="${cor}"/><rect x="136" y="84" width="12" height="62" rx="6" fill="${cor}"/>`;
    case "careca":
      return "";
    default:
      return `<path d="M62 86 Q60 40 100 40 Q140 40 138 86 Q124 60 100 62 Q76 60 62 86 Z" fill="${cor}"/>`;
  }
}

function camisaSvg(item) {
  const cor = item?.cor || "#2f6fdb";
  let extra = "";
  if (item?.listras) {
    extra = [0, 1, 2].map(i => `<rect x="${64 + i * 26}" y="140" width="10" height="60" fill="${item.listras}" opacity=".8"/>`).join("");
  } else if (item?.xadrez) {
    extra = [0, 1, 2, 3].map(i => `<rect x="50" y="${148 + i * 14}" width="100" height="5" fill="${item.xadrez}" opacity=".7"/>`).join("")
          + [0, 1, 2, 3].map(i => `<rect x="${62 + i * 24}" y="140" width="5" height="60" fill="${item.xadrez}" opacity=".7"/>`).join("");
  } else if (item?.id === "uniforme_oficial") {
    extra = `<path d="M86 136 L100 160 L114 136" fill="#fff"/><rect x="97" y="150" width="6" height="40" fill="#f5c400"/>`;
  }
  return `<clipPath id="corpo"><path d="M46 200 Q46 140 100 136 Q154 140 154 200 Z"/></clipPath>
          <g clip-path="url(#corpo)"><rect x="40" y="130" width="120" height="80" fill="${cor}"/>${extra}</g>`;
}

function acessorioSvg(id) {
  switch (id) {
    case "oculos":
      return `<g fill="none" stroke="#222" stroke-width="4"><circle cx="84" cy="96" r="11"/><circle cx="116" cy="96" r="11"/><path d="M95 96 h10"/></g>`;
    case "bone_azul":
      return `<path d="M60 76 Q62 38 100 38 Q138 38 140 76 Z" fill="#2f7fe0"/><path d="M100 72 h62 q4 8 -6 10 h-56 Z" fill="#1f5fb0"/>`;
    case "fones":
      return `<path d="M58 96 Q58 34 100 34 Q142 34 142 96" fill="none" stroke="#333" stroke-width="8"/>
              <rect x="48" y="86" width="18" height="30" rx="8" fill="#e04848"/><rect x="134" y="86" width="18" height="30" rx="8" fill="#e04848"/>`;
    case "chapeu_palha":
      return `<ellipse cx="100" cy="66" rx="66" ry="14" fill="#e8c36a"/><path d="M70 66 Q72 26 100 26 Q128 26 130 66 Z" fill="#f0d27f"/>
              <rect x="70" y="56" width="60" height="8" fill="#c0392b"/>`;
    default:
      return "";
  }
}

export function avatarSvg(visual, equipado, loja) {
  const pele = PELES[visual.pele] ?? PELES[2];
  const camisa = loja.find(i => i.id === equipado.camisa);
  const cadeira = visual.cadeira
    ? `<g><circle cx="58" cy="190" r="26" fill="none" stroke="#555" stroke-width="7"/><circle cx="142" cy="190" r="26" fill="none" stroke="#555" stroke-width="7"/>
         <rect x="44" y="160" width="112" height="10" rx="5" fill="#777"/></g>`
    : "";
  const cracha = equipado.cracha === "medalha_veterano"
    ? `<path d="M120 138 L126 160 L132 138 Z" fill="#2f7fe0"/><path d="M132 138 L138 160 L144 138 Z" fill="#e04848"/>
       <circle cx="132" cy="168" r="12" fill="#f5c400" stroke="#c99400" stroke-width="3"/><path d="M132 161 l2.4 4.8 5.2.8-3.8 3.6.9 5.2-4.7-2.5-4.7 2.5.9-5.2-3.8-3.6 5.2-.8z" fill="#fff6c9"/>`
    : equipado.cracha
    ? `<rect x="118" y="152" width="22" height="28" rx="4" fill="#fff" stroke="#f5c400" stroke-width="3"/><circle cx="129" cy="162" r="5" fill="#2f7fe0"/>`
    : "";
  const cabeloAtras = visual.cabelo === "longo" ? cabeloSvg("longo", visual.corCabelo) : "";
  const cabeloFrente = visual.cabelo === "longo" ? "" : cabeloSvg(visual.cabelo, visual.corCabelo);
  return `<svg viewBox="0 0 200 220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Seu motorista">
    <circle cx="100" cy="110" r="100" fill="#ffe9bf"/>
    ${cabeloAtras}
    ${camisaSvg(camisa)}
    ${cracha}
    <rect x="90" y="118" width="20" height="22" fill="${pele}"/>
    <circle cx="100" cy="92" r="38" fill="${pele}"/>
    ${cabeloFrente}
    <circle cx="86" cy="96" r="4.5" fill="#222"/><circle cx="114" cy="96" r="4.5" fill="#222"/>
    <path d="M86 110 Q100 122 114 110" fill="none" stroke="#222" stroke-width="4" stroke-linecap="round"/>
    <circle cx="76" cy="108" r="5" fill="#ff8a8a" opacity=".5"/><circle cx="124" cy="108" r="5" fill="#ff8a8a" opacity=".5"/>
    ${acessorioSvg(equipado.acessorio)}
    ${cadeira}
  </svg>`;
}

function retanguloArredondado(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// Desenha o ônibus visto de cima, apontando para cima (norte) antes da rotação.
export function desenharOnibus(c, cx, cy, tam, angulo, cor = "#f5c400", adesivo = null) {
  const L = tam * 0.5, A = tam * 0.82;
  c.save();
  c.translate(cx, cy);
  c.rotate(angulo);
  c.fillStyle = "rgba(0,0,0,.2)";
  retanguloArredondado(c, -L / 2 + 3, -A / 2 + 4, L, A, tam * 0.1); c.fill();
  c.fillStyle = "#222";
  for (const [x, y] of [[-1, -0.28], [1, -0.28], [-1, 0.3], [1, 0.3]]) {
    c.fillRect(x * L / 2 - (x > 0 ? 0 : tam * 0.06), y * A - tam * 0.08, tam * 0.06, tam * 0.16);
  }
  c.fillStyle = cor;
  retanguloArredondado(c, -L / 2, -A / 2, L, A, tam * 0.1); c.fill();
  c.strokeStyle = "rgba(0,0,0,.25)"; c.lineWidth = Math.max(1, tam * 0.02); c.stroke();
  c.fillStyle = "#bfe6ff";
  retanguloArredondado(c, -L / 2 + tam * 0.05, -A / 2 + tam * 0.04, L - tam * 0.1, tam * 0.13, tam * 0.04); c.fill();
  c.fillStyle = "rgba(255,255,255,.55)";
  retanguloArredondado(c, -L / 2 + tam * 0.07, -A / 2 + tam * 0.24, L - tam * 0.14, A - tam * 0.34, tam * 0.05); c.fill();
  c.fillStyle = "#fff9c4";
  c.beginPath(); c.arc(-L / 2 + tam * 0.07, -A / 2 + tam * 0.02, tam * 0.03, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(L / 2 - tam * 0.07, -A / 2 + tam * 0.02, tam * 0.03, 0, Math.PI * 2); c.fill();
  if (adesivo) {
    c.font = `${tam * 0.2}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`;
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(adesivo, 0, tam * 0.1);
  }
  c.restore();
}

// Ônibus mascote (de lado, com olhinhos) para o logo, a tela inicial e a trilha de fases.
export function onibusMascoteSvg(cor = "#f5c400", { piscar = true } = {}) {
  return `<svg class="mascote" viewBox="0 0 220 130" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <ellipse cx="110" cy="122" rx="92" ry="7" fill="rgba(0,0,0,.15)"/>
    <rect x="12" y="14" width="196" height="92" rx="26" fill="${cor}" stroke="#2b2238" stroke-width="5"/>
    <rect x="12" y="74" width="196" height="12" fill="#fff" opacity=".9"/>
    <rect x="30" y="28" width="34" height="30" rx="8" fill="#bfe6ff" stroke="#2b2238" stroke-width="4"/>
    <rect x="72" y="28" width="34" height="30" rx="8" fill="#bfe6ff" stroke="#2b2238" stroke-width="4"/>
    <rect x="114" y="28" width="34" height="30" rx="8" fill="#bfe6ff" stroke="#2b2238" stroke-width="4"/>
    <path d="M160 28 h26 q14 0 14 16 v22 h-40 z" fill="#ffffff" stroke="#2b2238" stroke-width="4"/>
    <g class="${piscar ? "olhos-piscam" : ""}">
      <ellipse cx="174" cy="47" rx="7" ry="9" fill="#2b2238"/><ellipse cx="190" cy="47" rx="6" ry="8" fill="#2b2238"/>
      <circle cx="176" cy="44" r="2.5" fill="#fff"/><circle cx="192" cy="44" r="2" fill="#fff"/>
    </g>
    <path d="M176 60 q8 6 16 0" fill="none" stroke="#2b2238" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="198" cy="62" r="5" fill="#ff8a8a" opacity=".7"/>
    <rect x="200" y="78" width="10" height="10" rx="3" fill="#fff3a0" stroke="#2b2238" stroke-width="3"/>
    <g class="roda"><circle cx="58" cy="106" r="17" fill="#2b2238"/><circle cx="58" cy="106" r="7" fill="#adb5bd"/></g>
    <g class="roda"><circle cx="164" cy="106" r="17" fill="#2b2238"/><circle cx="164" cy="106" r="7" fill="#adb5bd"/></g>
  </svg>`;
}

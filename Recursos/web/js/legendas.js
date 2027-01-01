/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Legendas dinâmicas: 12 estilos × 9 animações + ênfase automática + 16 modelos prontos.
   Usa a mesma função na prévia e na exportação. */
"use strict";

const SERIF_ED = '"Instrument Serif", "Playfair Display", Georgia, serif';
const ESTILOS_LEG = [["cor", "Palavra colorida"], ["caixa", "Palavra com caixa"], ["karaoke", "Karaokê"], ["minimal", "Minimalista"],
  ["neon", "Neon"], ["editorial", "Editorial (serifa itálica)"], ["marcatexto", "Marca-texto"], ["sublinhado", "Sublinhado"],
  ["gradiente", "Gradiente"], ["contorno", "Só contorno"], ["sombra3d", "Sombra 3D retrô"], ["vidro", "Caixa de vidro"]];
const ANIMS_LEG = [["nenhuma", "Nenhuma"], ["pop", "Pop no bloco"], ["palavra", "Palavra por palavra"], ["digitar", "Máquina de escrever"],
  ["subir", "Subir"], ["blur", "Desfoque"], ["zoom", "Zoom"], ["elastico", "Pulo elástico"], ["impacto", "Impacto (tremor)"]];

const MODELOS_LEG = [
  { id: "viral", nome: "Viral amarelo", estilo: "cor", animacao: "pop", fonte: "Montserrat", cor: "#ffe14d", maiusculas: true, tamanho: 72, palavras: 3 },
  { id: "verde", nome: "Verde impacto", estilo: "cor", animacao: "elastico", fonte: "Anton", cor: "#3cff6b", maiusculas: true, tamanho: 84, palavras: 2 },
  { id: "palavra", nome: "Palavra a palavra", estilo: "cor", animacao: "palavra", fonte: "Montserrat", cor: "#ffe14d", maiusculas: true, tamanho: 74, palavras: 3 },
  { id: "gigante", nome: "Uma gigante", estilo: "cor", animacao: "impacto", fonte: "Anton", cor: "#ffffff", maiusculas: true, tamanho: 110, palavras: 1 },
  { id: "caixa", nome: "Caixa da marca", estilo: "caixa", animacao: "pop", fonte: "Poppins", cor: "#ffffff", maiusculas: true, tamanho: 68, palavras: 3 },
  { id: "karaoke", nome: "Karaokê", estilo: "karaoke", animacao: "nenhuma", fonte: "Montserrat", cor: "#ffe14d", maiusculas: true, tamanho: 70, palavras: 4 },
  { id: "editorial", nome: "Editorial", estilo: "editorial", animacao: "subir", fonte: "Montserrat", cor: "#ff6a1a", maiusculas: false, tamanho: 76, palavras: 4, enfase: true },
  { id: "digitar", nome: "Máquina de escrever", estilo: "minimal", animacao: "digitar", fonte: "Poppins", cor: "#ffffff", maiusculas: false, tamanho: 74, palavras: 4 },
  { id: "marcatexto", nome: "Marca-texto", estilo: "marcatexto", animacao: "nenhuma", fonte: "Poppins", cor: "#ffe14d", maiusculas: false, tamanho: 76, palavras: 3 },
  { id: "sublinhado", nome: "Sublinhado", estilo: "sublinhado", animacao: "subir", fonte: "Montserrat", cor: "#ff6a1a", maiusculas: false, tamanho: 76, palavras: 3 },
  { id: "neon", nome: "Neon", estilo: "neon", animacao: "blur", fonte: "Montserrat", cor: "#22d3ee", maiusculas: true, tamanho: 70, palavras: 3 },
  { id: "gradiente", nome: "Gradiente", estilo: "gradiente", animacao: "zoom", fonte: "Poppins", cor: "#f472b6", maiusculas: true, tamanho: 74, palavras: 2 },
  { id: "contorno", nome: "Contorno", estilo: "contorno", animacao: "elastico", fonte: "Anton", cor: "#ffe14d", maiusculas: true, tamanho: 86, palavras: 2 },
  { id: "retro", nome: "Retrô 3D", estilo: "sombra3d", animacao: "elastico", fonte: "Bebas Neue", cor: "#ffe14d", maiusculas: true, tamanho: 82, palavras: 2 },
  { id: "vidro", nome: "Vidro", estilo: "vidro", animacao: "subir", fonte: "Poppins", cor: "#ff6a1a", maiusculas: false, tamanho: 70, palavras: 4 },
  { id: "minimal", nome: "Minimal", estilo: "minimal", animacao: "blur", fonte: "Montserrat", cor: "#ffffff", maiusculas: false, tamanho: 72, palavras: 4 },
];

function fonteLegenda(L) {
  const f = L.fonte || "Montserrat";
  if (f === "Anton") return { fam: '"Anton", Impact, sans-serif', peso: 400, k: 1.0 };
  if (f === "Bebas Neue") return { fam: '"Bebas Neue", Impact, sans-serif', peso: 400, k: 1.18 };
  if (f === "Poppins") return { fam: '"Poppins", "Segoe UI", sans-serif', peso: L.estilo === "minimal" || L.estilo === "editorial" ? 600 : 800, k: 0.95 };
  return { fam: SANS, peso: ["minimal", "editorial", "vidro"].includes(L.estilo) ? 700 : 900, k: 1 };
}
// palavras de ênfase: números e a palavra mais longa do bloco (5+ letras)
function enfaseDoBloco(ws) {
  const out = new Set(); let mi = -1, ml = 4;
  ws.forEach((p, i) => { const l = limpa(p.w); if (/\d/.test(l)) out.add(i); if (l.length > ml) { ml = l.length; mi = i; } });
  if (mi >= 0) out.add(mi);
  return out;
}

function desenharLegenda(x, t, Hb) {
  const b = blocosCache().find((b) => t >= b.ini && t < b.fim);
  if (b) desenharBlocoLegenda(x, P.legenda, b, t, Hb, P.corMarca);
}

function desenharBlocoLegenda(x, L, b, t, Hb, marca) {
  const BR = L.corTexto || BR, PR = L.corContorno || PR; marca = L.corCaixa || marca;
  const CX = (L.posX ?? 0.5) * 1080, F = fonteLegenda(L), tam = L.tamanho * F.k, anim = L.animacao || "pop", est = L.estilo || "cor";
  const caps = L.maiusculas && !["minimal", "editorial", "vidro"].includes(est);
  const fN = `${F.peso} ${tam}px ${F.fam}`, fE = `italic 400 ${tam * 1.22}px ${SERIF_ED}`;
  const enf = est === "editorial" || L.enfase ? enfaseDoBloco(b.ws) : new Set();
  let atual = -1; b.ws.forEach((p, i) => { if (t >= p.s) atual = i; });

  // medidas (fixas durante o bloco, para não "pular")
  const ps = b.ws.map((p, i) => {
    const serif = est === "editorial" && enf.has(i);
    const fonte = serif ? fE : fN, txt = caps ? p.w.toUpperCase() : p.w;
    x.font = fonte;
    const k = enf.has(i) && est !== "editorial" ? 1.18 : 1;
    return { p, i, txt, fonte, serif, k, w: x.measureText(txt).width * k };
  });
  x.font = fN;
  const esp = Math.max(x.measureText(" ").width * 1.05, tam * 0.3), maxW = 900;
  const linhas = [[]]; let lw = 0;
  for (const q of ps) {
    const l = linhas[linhas.length - 1];
    if (l.length && lw + esp + q.w > maxW) { linhas.push([q]); lw = q.w; } else { lw += (l.length ? esp : 0) + q.w; l.push(q); }
  }
  const alt = tam * 1.2, yBase = L.posY * Hb - ((linhas.length - 1) * alt) / 2 + tam * 0.35;
  const pb = clamp((t - b.ini) / 0.35);

  // caixa de vidro atrás do bloco
  if (est === "vidro") {
    const larg = Math.max(...linhas.map((l) => l.reduce((a, q) => a + q.w, 0) + esp * (l.length - 1)));
    const h = linhas.length * alt + tam * 0.5, y0 = yBase - tam * 0.95;
    x.save(); x.globalAlpha *= ease(clamp((t - b.ini) / 0.15));
    x.shadowColor = "rgba(0,0,0,.4)"; x.shadowBlur = 30; x.fillStyle = "rgba(18,18,20,.72)";
    rr(x, CX - larg / 2 - tam * 0.5, y0, larg + tam, h, tam * 0.45); x.fill();
    x.shadowColor = "transparent"; x.strokeStyle = "rgba(255,255,255,.14)"; x.lineWidth = 2; x.stroke(); x.restore();
  }
  // bloco inteiro
  x.save();
  if (anim === "pop") { const e = 0.85 + 0.15 * ease(clamp((t - b.ini) / 0.12)); x.translate(CX, L.posY * Hb); x.scale(e, e); x.translate(-CX, -L.posY * Hb); }
  if (anim === "zoom") { const e = 1.4 - 0.4 * ease(clamp((t - b.ini) / 0.18)); x.globalAlpha *= clamp((t - b.ini) / 0.12); x.translate(CX, L.posY * Hb); x.scale(e, e); x.translate(-CX, -L.posY * Hb); }

  linhas.forEach((linha, li) => {
    const larg = linha.reduce((a, q) => a + q.w, 0) + esp * (linha.length - 1);
    let px = CX - larg / 2; const y = yBase + li * alt;
    for (const q of linha) {
      const { p, i } = q, ehAtual = i === atual, jaFoi = i < atual, dt = t - p.s;
      let alfa = 1, dy = 0, dx = 0, esc = 1, blur = 0, txt = q.txt;
      // ---- animações
      if (anim === "pop" && ehAtual) esc = 1 + 0.1 * (1 - ease(clamp(dt / 0.12)));
      if (anim === "palavra") { if (dt < 0) alfa = 0; else { esc = 0.5 + 0.5 * easeBack(clamp(dt / 0.22)); alfa = clamp(dt / 0.08); } }
      if (anim === "digitar") {
        if (dt < 0) alfa = 0;
        else { const dur = Math.max(0.08, (p.e - p.s) * 0.8), n = Math.ceil(txt.length * clamp(dt / dur)); txt = txt.slice(0, Math.max(1, n)); }
      }
      if (anim === "subir") { const pi = ease(clamp((t - b.ini - i * 0.05) / 0.3)); dy = (1 - pi) * tam * 0.7; alfa = clamp((t - b.ini - i * 0.05) / 0.2); }
      if (anim === "blur") { const pi = clamp((t - b.ini - i * 0.06) / 0.3); blur = (1 - ease(pi)) * 14; alfa = pi; }
      if (anim === "elastico" && ehAtual) { const pe = clamp(dt / 0.3); dy = -Math.sin(Math.PI * pe) * tam * 0.28; esc = 1 + 0.15 * Math.sin(Math.PI * pe); }
      if (anim === "impacto" && ehAtual) { const pe = clamp(dt / 0.3), amp = (1 - pe) * tam * 0.08; dx = Math.sin(dt * 90) * amp; dy = Math.cos(dt * 70) * amp; esc = 1.25 - 0.25 * ease(pe); }
      if (alfa <= 0) { px += q.w + esp; continue; }
      const w = q.w, cx = px + w / 2, cy = y - tam * 0.35;
      x.save(); x.globalAlpha *= alfa;
      x.translate(cx + dx, cy + dy); x.scale(esc * q.k, esc * q.k); x.translate(-cx, -cy);
      if (blur > 0.3) x.filter = `blur(${blur.toFixed(1)}px)`;
      const wt = w / q.k, x0 = cx - wt / 2;
      x.font = q.fonte; x.textAlign = "left"; x.lineJoin = "round";
      const destaque = ehAtual || (enf.has(i) && L.enfase && est !== "editorial");
      // ---- estilos
      switch (est) {
        case "caixa":
          if (ehAtual) { x.fillStyle = marca; rr(x, x0 - 14, y - tam * 0.86, wt + 28, tam * 1.12, 14); x.fill(); x.fillStyle = BR; x.fillText(txt, x0, y); }
          else contornado(x, txt, x0, y, tam, destaque ? L.cor : BR, PR);
          break;
        case "karaoke":
          if (!ehAtual && !jaFoi) x.globalAlpha *= 0.5;
          contornado(x, txt, x0, y, tam, ehAtual ? L.cor : BR, PR);
          break;
        case "minimal":
          sombraSuave(x); x.fillStyle = destaque ? L.cor : BR; x.fillText(txt, x0, y);
          break;
        case "neon":
          x.shadowColor = ehAtual ? L.cor : "rgba(255,255,255,.7)"; x.shadowBlur = ehAtual ? 36 : 14;
          x.fillStyle = ehAtual ? L.cor : BR; x.fillText(txt, x0, y); x.fillText(txt, x0, y);
          break;
        case "editorial": {
          sombraSuave(x);
          if (q.serif) {
            x.fillStyle = L.cor; x.fillText(txt, x0, y);
            const pu = ease(clamp((t - b.ini - 0.25) / 0.35));
            x.shadowColor = "transparent"; x.fillRect(x0, y + tam * 0.16, wt * pu, Math.max(3, tam * 0.06));
          } else { x.fillStyle = ehAtual ? BR : "rgba(255,255,255,.88)"; x.fillText(txt, x0, y); }
          break;
        }
        case "marcatexto":
          if (ehAtual) {
            const pw = ease(clamp(dt / 0.15));
            x.fillStyle = L.cor; x.globalAlpha *= 0.92; rr(x, x0 - 10, y - tam * 0.82, (wt + 20) * pw, tam * 1.05, 8); x.fill(); x.globalAlpha /= 0.92;
            x.fillStyle = "#111"; x.fillText(txt, x0, y);
          } else { sombraSuave(x); x.fillStyle = BR; x.fillText(txt, x0, y); }
          break;
        case "sublinhado":
          sombraSuave(x); x.fillStyle = destaque ? L.cor : BR; x.fillText(txt, x0, y);
          if (ehAtual) { x.shadowColor = "transparent"; x.fillStyle = L.cor; rr(x, x0, y + tam * 0.14, wt * ease(clamp(dt / 0.2)), tam * 0.1, tam * 0.05); x.fill(); }
          break;
        case "gradiente": {
          const g = x.createLinearGradient(x0, y - tam, x0 + wt, y);
          g.addColorStop(0, L.cor); g.addColorStop(1, marca);
          x.lineWidth = tam * 0.12; x.strokeStyle = "rgba(0,0,0,.85)"; x.strokeText(txt, x0, y);
          x.fillStyle = ehAtual ? BR : g; x.fillText(txt, x0, y);
          break;
        }
        case "contorno":
          if (ehAtual) { x.lineWidth = tam * 0.16; x.strokeStyle = PR; x.strokeText(txt, x0, y); x.fillStyle = L.cor; x.fillText(txt, x0, y); }
          else { x.lineWidth = tam * 0.045; x.strokeStyle = BR; x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = 8; x.strokeText(txt, x0, y); }
          break;
        case "sombra3d": {
          const passos = 6, d = tam * 0.018;
          x.fillStyle = escurecer(marca, 0.6);
          for (let k = passos; k >= 1; k--) x.fillText(txt, x0 + k * d, y + k * d);
          x.lineWidth = tam * 0.05; x.strokeStyle = PR; x.strokeText(txt, x0, y);
          x.fillStyle = ehAtual ? L.cor : BR; x.fillText(txt, x0, y);
          break;
        }
        case "vidro":
          x.fillStyle = ehAtual ? L.cor : BR; x.fillText(txt, x0, y);
          break;
        default: // "cor"
          contornado(x, txt, x0, y, tam, destaque ? L.cor : BR, PR);
      }
      x.restore();
      px += q.w + esp;
    }
  });
  x.restore();
}
function contornado(x, txt, a, y, tam, cor, contorno = "#000") {
  x.lineWidth = tam * 0.17; x.lineJoin = "round"; x.strokeStyle = contorno; x.strokeText(txt, a, y);
  x.fillStyle = cor; x.fillText(txt, a, y);
}
function sombraSuave(x) { x.shadowColor = "rgba(0,0,0,.65)"; x.shadowBlur = 18; x.shadowOffsetY = 3; }

// momentos da legenda que precisam de quadros na exportação
function mudancasLegenda(add, faixa) {
  const anim = P.legenda.animacao || "pop", est = P.legenda.estilo;
  for (const b of blocosCache()) {
    add(b.ini); add(b.fim);
    if (anim !== "nenhuma") faixa(b.ini, b.ini + (["subir", "blur"].includes(anim) ? 0.3 + b.ws.length * 0.06 : 0.2), 30);
    if (est === "editorial") faixa(b.ini + 0.25, b.ini + 0.62, 30);
    for (const p of b.ws) {
      add(p.s);
      if (["pop", "palavra", "elastico", "impacto"].includes(anim)) faixa(p.s, p.s + 0.3, 30);
      if (["marcatexto", "sublinhado"].includes(est)) faixa(p.s, p.s + 0.2, 30);
      if (anim === "digitar") { const dur = Math.max(0.08, (p.e - p.s) * 0.8), n = Math.max(1, p.w.length); for (let k = 1; k <= n; k++) add(p.s + (dur * k) / n); }
    }
  }
}

// ---------------------------------------------------------------- galeria de modelos
function desenharMiniModelos() {
  document.querySelectorAll("[data-modelo-leg] canvas").forEach((cv) => {
    const m = MODELOS_LEG.find((x) => x.id === cv.parentElement.dataset.modeloLeg);
    const W = 300, H = 170; cv.width = W; cv.height = H;
    const x = cv.getContext("2d");
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#3a3f55"); g.addColorStop(1, "#1a1d2b");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const s = W / 1080; x.save(); x.scale(s, s);
    const L = { ...PADRAO.legenda, ...m, posY: 0.5, enfase: !!m.enfase };
    const ws = [{ w: "Isso", s: 0, e: 0.3 }, { w: "muda", s: 0.3, e: 0.6 }, { w: "tudo", s: 0.6, e: 0.9 }].slice(0, Math.max(1, Math.min(3, m.palavras)));
    if (m.palavras === 1) ws.splice(0, ws.length, { w: "Tudo", s: 0, e: 0.6 });
    const b = { ws, ini: 0, fim: 2 };
    desenharBlocoLegenda(x, L, b, ws.length > 1 ? 0.65 : 0.5, H / s, P ? P.corMarca : "#7c3aed");
    x.restore();
  });
}

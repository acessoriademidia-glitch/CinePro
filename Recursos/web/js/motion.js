/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Motion design: temas dos cards (claro, vidro escuro, cor da marca), fundo tela cheia
   e elementos animados: título editorial, selo, checklist, passos, cronômetro, gráfico, navegador e equação. */
"use strict";

Object.assign(ICONES, {
  cursor: "M5 3l14 7-6 2-2 6L5 3z",
  interrogacao: "M9 9a3 3 0 1 1 4 2.8c-.8.4-1 1-1 1.7V14 M12 17.5v.01",
  seta: "M5 12h14 M13 6l6 6-6 6",
  cadeado: "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3",
});
Object.assign(NOMES, { titulo: "Título editorial", selo: "Selo de destaque", checklist: "Checklist", passos: "Passos 01-02-03",
  cronometro: "Cronômetro", grafico: "Gráfico", navegador: "Janela de site", equacao: "Equação", dividida: "Tela dividida" });

// ---------------------------------------------------------------- temas
const TEMAS = {
  claro: { txt: "#141414", sub: "#4a4a4a", trilho: "#e6e6ee", linha: "rgba(0,0,0,.12)", tracejado: "rgba(0,0,0,.18)", vidro: false },
  vidro: { txt: "#f4f4f5", sub: "#a1a1aa", trilho: "#3f3f46", linha: "rgba(255,255,255,.12)", tracejado: "rgba(255,255,255,.22)", vidro: true },
  marca: { txt: "#ffffff", sub: "rgba(255,255,255,.85)", trilho: "rgba(255,255,255,.3)", linha: "rgba(255,255,255,.25)", tracejado: "rgba(255,255,255,.4)", vidro: false, marca: true },
};
let TEMA = { ...TEMAS.claro, acento: "#7c3aed" };
function definirTema(el, marca) {
  const id = el.tema || P.tema || "claro";
  TEMA = { ...(TEMAS[id] || TEMAS.claro), id, acento: id === "marca" && !el.corAcento ? "#ffffff" : marca, branco: el.corTexto || "#ffffff", card: el.corCard || "" };
  if (el.corTexto) TEMA.txt = el.corTexto;
}
// cartão no tema atual (substitui o cartão branco)
function cartaoTema(x, a, b, w, h, r = 34) {
  const marca = P.corMarca;
  if (TEMA.card) {
    sombra(x); const g = x.createLinearGradient(0, b, 0, b + h); g.addColorStop(0, TEMA.card); g.addColorStop(1, escurecer(TEMA.card, 0.82));
    x.fillStyle = g; rr(x, a, b, w, h, r); x.fill(); semSombra(x);
    x.strokeStyle = "rgba(255,255,255,.12)"; x.lineWidth = 2; rr(x, a + 1, b + 1, w - 2, h - 2, r); x.stroke();
  } else if (TEMA.id === "vidro") {
    x.save();
    x.shadowColor = "rgba(0,0,0,.55)"; x.shadowBlur = 50; x.shadowOffsetY = 18;
    const g = x.createLinearGradient(0, b, 0, b + h); g.addColorStop(0, "rgba(40,40,44,.96)"); g.addColorStop(1, "rgba(18,18,20,.96)");
    x.fillStyle = g; rr(x, a, b, w, h, r); x.fill(); semSombra(x);
    x.clip();
    const gl = x.createRadialGradient(a + w / 2, b - h * 0.2, 0, a + w / 2, b - h * 0.2, Math.max(w, h) * 0.8);
    gl.addColorStop(0, clarear(marca, 0.28)); gl.addColorStop(1, clarear(marca, 0));
    x.fillStyle = gl; x.fillRect(a, b, w, h);
    x.restore();
    x.strokeStyle = "rgba(255,255,255,.13)"; x.lineWidth = 2; rr(x, a + 1, b + 1, w - 2, h - 2, r); x.stroke();
  } else if (TEMA.id === "marca") {
    sombra(x); const g = x.createLinearGradient(a, b, a + w, b + h); g.addColorStop(0, marca); g.addColorStop(1, escurecer(marca, 0.6));
    x.fillStyle = g; rr(x, a, b, w, h, r); x.fill(); semSombra(x);
  } else { sombra(x); x.fillStyle = "#fff"; rr(x, a, b, w, h, r); x.fill(); semSombra(x); }
}

// ---------------------------------------------------------------- fundo do elemento
let padraoPontos = null;
function desenharFundo(x, el, Hb, alfa, marca) {
  if (!el.fundo) return;
  x.save(); x.globalAlpha = alfa;
  if (el.fundo === "escurecer") { x.fillStyle = "rgba(0,0,0,.6)"; x.fillRect(0, 0, 1080, Hb); x.restore(); return; }
  x.fillStyle = "#0b0b0c"; x.fillRect(0, 0, 1080, Hb);
  if (!padraoPontos) {
    const c = document.createElement("canvas"); c.width = c.height = 22;
    const pc = c.getContext("2d"); pc.fillStyle = "rgba(255,255,255,.07)"; pc.beginPath(); pc.arc(11, 11, 1.6, 0, 7); pc.fill();
    padraoPontos = x.createPattern(c, "repeat");
  }
  const g1 = x.createRadialGradient(540, -Hb * 0.05, 0, 540, -Hb * 0.05, Hb * 0.45);
  g1.addColorStop(0, clarear(marca, 0.55)); g1.addColorStop(1, clarear(marca, 0));
  x.fillStyle = g1; x.fillRect(0, 0, 1080, Hb);
  x.save(); const m = x.createLinearGradient(0, 0, 0, Hb * 0.45); x.fillStyle = padraoPontos; x.globalAlpha *= 0.9; x.fillRect(0, 0, 1080, Hb * 0.4); x.restore();
  const g2 = x.createRadialGradient(1080, Hb, 0, 1080, Hb, Hb * 0.35);
  g2.addColorStop(0, clarear(marca, 0.3)); g2.addColorStop(1, clarear(marca, 0));
  x.fillStyle = g2; x.fillRect(0, 0, 1080, Hb);
  x.restore();
}

// ---------------------------------------------------------------- tempos de entrada (para a exportação)
function itensDe(el) { return String(el.itens || "").split(/\n+/).map((s) => s.trim()).filter(Boolean); }
function duracaoEntrada(el) {
  switch (el.tipo) {
    case "titulo": return 1.0;
    case "selo": return 0.5;
    case "checklist": return 0.35 + 0.3 * itensDe(el).length + 0.3;
    case "passos": return 0.1 + 0.4 * itensDe(el).length + 0.3;
    case "grafico": return 1.6;
    case "navegador": return 1.8;
    case "equacao": return 1.0;
    default: return (ENTRADA[el.tipo] || 0.3) + 0.15;
  }
}
Object.assign(CONTINUO, { cronometro: 20 });
Object.assign(ANIM_PADRAO, { titulo: "nenhuma", selo: "pop", checklist: "subir", passos: "nenhuma", cronometro: "subir",
  grafico: "subir", navegador: "zoom", equacao: "nenhuma" });

// texto serifado editorial: normal + *itálico destacado* com sublinhado animado
function linhaEditorial(x, txt, cx, y, tam, corN, corD, pSub, alinhar = "centro", sombraTxt = true) {
  const fN = `400 ${tam}px ${SERIF_ED}`, fD = `italic 400 ${tam}px ${SERIF_ED}`;
  const l = quebrar(x, tokens(txt), 940, fN, fD);
  x.save();
  if (sombraTxt) { x.shadowColor = "rgba(0,0,0,.45)"; x.shadowBlur = 24; }
  desenharLinhas(x, l, cx, y, tam * 1.02, fN, fD, corN, corD, alinhar);
  x.restore();
  if (pSub > 0) l.linhas.forEach((linha, i) => {
    const larg = linha.reduce((a, t) => a + t.w, 0) + l.esp * (linha.length - 1);
    let px = alinhar === "centro" ? cx - larg / 2 : cx;
    for (const tk of linha) { if (tk.d) { x.fillStyle = corD; x.fillRect(px, y + i * tam * 1.02 + tam * 0.12, tk.w * pSub, Math.max(3, tam * 0.045)); } px += tk.w + l.esp; }
  });
  return l.linhas.length;
}
function revelar(x, t0, t, dur = 0.45) { const p = ease(clamp((t - t0) / dur)); x.globalAlpha *= clamp((t - t0) / 0.2); return (1 - p) * 60; }

Object.assign(DESENHO, {
  titulo(x, el, t, Hb, a, marca) {
    const tam = 128, cy = el.posY * Hb, s = t - el.ini;
    x.save(); const d1 = revelar(x, el.ini, t); x.translate(0, d1);
    const n1 = linhaEditorial(x, el.linha1, 540, cy, tam, TEMA.branco, marca, ease(clamp((s - 0.5) / 0.4)));
    x.restore();
    x.save(); const d2 = revelar(x, el.ini + 0.22, t); x.translate(0, d2);
    linhaEditorial(x, el.linha2, 540, cy + n1 * tam * 1.02, tam, TEMA.branco, marca, ease(clamp((s - 0.65) / 0.4)));
    x.restore();
  },
  selo(x, el, t, Hb, a, marca) {
    const cy = el.posY * Hb, txt = String(el.texto || "").toUpperCase();
    let tam = 150; x.font = `italic 400 ${tam}px ${SERIF_ED}`;
    let w = x.measureText(txt).width; if (w > 820) { tam *= 820 / w; x.font = `italic 400 ${tam}px ${SERIF_ED}`; w = x.measureText(txt).width; }
    const bw = w + 120, bh = tam * 1.25, bx = 540 - bw / 2, by = cy - bh / 2;
    if (el.acima) { x.save(); x.font = `600 46px ${SANS}`; x.fillStyle = "#fff"; x.textAlign = "center"; x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = 16;
      const l = quebrar(x, tokens(el.acima), 900, `500 46px ${SANS}`, `800 46px ${SANS}`); desenharLinhas(x, l, 540, by - 40 - (l.linhas.length - 1) * 56, 56, `500 46px ${SANS}`, `800 46px ${SANS}`, TEMA.branco, TEMA.branco); x.restore(); }
    x.save(); x.shadowColor = marca; x.shadowBlur = 70;
    const g = x.createLinearGradient(0, by, 0, by + bh); g.addColorStop(0, clarear(marca, 1)); g.addColorStop(1, escurecer(marca, 0.7));
    x.fillStyle = g; rr(x, bx, by, bw, bh, 34); x.fill(); x.restore();
    x.strokeStyle = "rgba(255,255,255,.35)"; x.lineWidth = 2; rr(x, bx + 1, by + 1, bw - 2, bh - 2, 33); x.stroke();
    const brilho = x.createLinearGradient(0, by, 0, by + bh * 0.5); brilho.addColorStop(0, "rgba(255,255,255,.28)"); brilho.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = brilho; rr(x, bx + 4, by + 4, bw - 8, bh * 0.5, 30); x.fill();
    x.fillStyle = "#fff"; x.textAlign = "center"; x.font = `italic 400 ${tam}px ${SERIF_ED}`;
    x.shadowColor = "rgba(0,0,0,.25)"; x.shadowBlur = 10; x.fillText(txt, 540, cy + tam * 0.33); semSombra(x); x.textAlign = "left";
  },
  checklist(x, el, t, Hb, a, marca) {
    const itens = itensDe(el), W = 880, xi = 100, pad = 34, rowH = 128, gap = 22, topo = el.url ? 84 : 0;
    const temTit = !!el.titulo, tamT = 104;
    const nT = temTit ? quebrar(x, tokens(el.titulo), 940, `400 ${tamT}px ${SERIF_ED}`, `italic 400 ${tamT}px ${SERIF_ED}`).linhas.length : 0;
    const titH = temTit ? nT * tamT * 1.02 + 60 : 0;
    const h = topo + pad * 2 + itens.length * rowH + (itens.length - 1) * gap, y0 = el.posY * Hb - (h + titH) / 2;
    if (temTit) { x.save(); x.translate(0, revelar(x, el.ini, t)); linhaEditorial(x, el.titulo, 540, y0 + tamT * 0.8, tamT, TEMA.branco, marca, ease(clamp((t - el.ini - 0.4) / 0.4))); x.restore(); }
    const y = y0 + titH;
    cartaoTema(x, xi, y, W, h, 40);
    if (el.url) barraNavegador(x, xi, y, W, el.url);
    const ok = el.icone === "check", cor = ok ? "#22c55e" : "#ef4444";
    itens.forEach((it, i) => {
      const p = clamp((t - el.ini - 0.35 - i * 0.3) / 0.3); if (p <= 0) return;
      const ry = y + topo + pad + i * (rowH + gap), rw = W - pad * 2 - (i === 1 ? 90 : 0);
      x.save(); x.globalAlpha *= p; x.translate((1 - ease(p)) * -40, 0);
      x.setLineDash([10, 8]); x.strokeStyle = TEMA.tracejado; x.lineWidth = 2; rr(x, xi + pad, ry, rw, rowH, i === 2 ? rowH / 2 : 22); x.stroke(); x.setLineDash([]);
      const cx = xi + pad + 64, cy = ry + rowH / 2, pi = easeBack(clamp((t - el.ini - 0.45 - i * 0.3) / 0.3));
      x.save(); x.translate(cx, cy); x.scale(pi, pi); x.shadowColor = cor; x.shadowBlur = 30;
      const g = x.createRadialGradient(-8, -8, 4, 0, 0, 34); g.addColorStop(0, clarear(cor, 1)); g.addColorStop(1, escurecer(cor, 0.55));
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, 32, 0, 7); x.fill(); semSombra(x);
      icone(x, ok ? "check" : "x", 0, 0, 30, "#fff", 3.4); x.restore();
      const f = `600 52px ${SANS}`, l = quebrar(x, tokens(it), rw - 150, f, `italic 400 62px ${SERIF_ED}`);
      desenharLinhas(x, l, xi + pad + 120, cy + 18 - (l.linhas.length - 1) * 30, 60, f, `italic 400 62px ${SERIF_ED}`, TEMA.txt, TEMA.acento, "esq");
      x.restore();
    });
  },
  passos(x, el, t, Hb, a, marca) {
    const itens = itensDe(el), W = 790, h = 200, gap = 34, n = itens.length, icones = ["cursor", "interrogacao", "seta", "check", "alvo"];
    const total = n * h + (n - 1) * gap, y0 = el.posY * Hb - total / 2;
    itens.forEach((it, i) => {
      const t0 = el.ini + 0.1 + i * 0.4, p = clamp((t - t0) / 0.35); if (p <= 0) return;
      const xi = 70 + i * 60, y = y0 + i * (h + gap);
      if (i > 0) { x.save(); x.strokeStyle = "rgba(255,255,255,.35)"; x.lineWidth = 2; const lx = xi - 60 + 30; x.beginPath(); x.moveTo(lx, y - gap - h * 0.25); x.lineTo(lx, y + h / 2); x.lineTo(xi, y + h / 2); x.globalAlpha *= p; x.stroke(); x.restore(); }
      x.save(); x.globalAlpha *= p; x.translate((1 - ease(p)) * 60, 0);
      cartaoTema(x, xi, y, W, h, 30);
      x.fillStyle = TEMA.sub; x.font = `500 26px ${SANS}`; x.textAlign = "left"; x.fillText(String(i + 1).padStart(2, "0"), xi + 40, y + 52);
      const fN = `400 78px ${SERIF_ED}`, fD = `italic 400 78px ${SERIF_ED}`, l = quebrar(x, tokens(it), W - 210, fN, fD);
      desenharLinhas(x, l, xi + 40, y + 142 - (l.linhas.length - 1) * 40, 80, fN, fD, TEMA.txt, i === n - 1 ? marca : TEMA.txt, "esq");
      const cx = xi + W - 80, cy = y + h / 2;
      x.strokeStyle = i === n - 1 ? marca : TEMA.linha; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, 40, 0, 7); x.stroke();
      x.fillStyle = TEMA.vidro ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.04)"; x.beginPath(); x.arc(cx, cy, 38, 0, 7); x.fill();
      icone(x, icones[i % icones.length], cx, cy, 36, i === n - 1 ? marca : TEMA.txt, 2.4);
      x.restore();
    });
  },
  cronometro(x, el, t, Hb, a, marca) {
    const cy = el.posY * Hb, cx = 830, r = 130, s = t - el.ini;
    const fN = `800 84px ${SANS}`, fD = `italic 400 100px ${SERIF_ED}`, l = quebrar(x, tokens(el.texto), 560, fN, fD);
    x.save(); x.shadowColor = "rgba(0,0,0,.5)"; x.shadowBlur = 20;
    desenharLinhas(x, l, 90, cy - (l.linhas.length - 1) * 50, 96, fN, fD, TEMA.branco, marca, "esq"); x.restore();
    l.linhas.forEach((linha, i) => { let px = 90; for (const tk of linha) { if (tk.d) { x.fillStyle = marca; x.fillRect(px, cy - (l.linhas.length - 1) * 50 + i * 96 + 14, tk.w * ease(clamp((s - 0.4) / 0.4)), 5); } px += tk.w + l.esp; } });
    if (el.subtexto) { const f = `500 44px ${SANS}`, l2 = quebrar(x, tokens(el.subtexto), 560, f, `800 44px ${SANS}`);
      x.save(); x.shadowColor = "rgba(0,0,0,.5)"; x.shadowBlur = 14; desenharLinhas(x, l2, 90, cy + l.linhas.length * 96 - 20, 54, f, `800 44px ${SANS}`, "rgba(255,255,255,.85)", "#fff", "esq"); x.restore(); }
    const gl = x.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 1.8); gl.addColorStop(0, clarear(marca, 0.45)); gl.addColorStop(1, clarear(marca, 0));
    x.fillStyle = gl; x.beginPath(); x.arc(cx, cy, r * 1.8, 0, 7); x.fill();
    x.fillStyle = "#1c1c1f"; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
    x.strokeStyle = "rgba(255,255,255,.75)"; x.lineWidth = 6; x.stroke();
    x.fillStyle = "rgba(255,255,255,.7)"; rr(x, cx - 18, cy - r - 30, 36, 22, 5); x.fill();
    for (let k = 0; k < 12; k++) { const an = (k / 12) * Math.PI * 2; x.strokeStyle = "rgba(255,255,255,.45)"; x.lineWidth = 3; x.beginPath(); x.moveTo(cx + Math.sin(an) * r * 0.78, cy - Math.cos(an) * r * 0.78); x.lineTo(cx + Math.sin(an) * r * 0.9, cy - Math.cos(an) * r * 0.9); x.stroke(); }
    const prog = clamp(s / Math.max(0.5, el.fim - el.ini));
    x.strokeStyle = marca; x.lineWidth = 8; x.lineCap = "round"; x.beginPath(); x.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); x.stroke();
    const an = s * Math.PI * 1.2;
    x.strokeStyle = "#fff"; x.lineWidth = 6; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.sin(an) * r * 0.62, cy - Math.cos(an) * r * 0.62); x.stroke();
    x.fillStyle = "#fff"; x.beginPath(); x.arc(cx, cy, 12, 0, 7); x.fill();
  },
  grafico(x, el, t, Hb, a, marca) {
    const vals = String(el.valores || "40,55,62,80,95").split(/[,; ]+/).map(Number).filter((v) => !isNaN(v)).slice(0, 8);
    const W = 880, H = 520, xi = 100, y = el.posY * Hb - H / 2, s = t - el.ini, mx = Math.max(...vals, 1);
    cartaoTema(x, xi, y, W, H, 36);
    const base = y + H - 90, area = H - 190, n = vals.length, bw = (W - 140) / n * 0.62, passo = (W - 140) / n;
    const topos = [];
    vals.forEach((v, i) => {
      const p = ease(clamp((s - 0.2 - i * 0.12) / 0.45)), bh = area * (v / mx) * p, bx = xi + 70 + i * passo + (passo - bw) / 2;
      const g = x.createLinearGradient(0, base - bh, 0, base); g.addColorStop(0, TEMA.vidro ? "rgba(255,255,255,.35)" : clarear(marca, 0.55)); g.addColorStop(1, TEMA.vidro ? "rgba(255,255,255,.08)" : clarear(marca, 0.15));
      x.fillStyle = g; rr(x, bx, base - bh, bw, Math.max(2, bh), 12); x.fill();
      topos.push([bx + bw / 2, base - area * (v / mx) - 26]);
    });
    const pl = clamp((s - 0.6) / 0.8);
    if (pl > 0 && topos.length > 1) {
      x.save(); x.beginPath(); x.rect(xi, y, 70 + (W - 140) * pl + 10, H); x.clip();
      x.strokeStyle = TEMA.vidro ? "#fff" : TEMA.txt; x.lineWidth = 4; x.beginPath(); x.moveTo(...topos[0]);
      for (let i = 1; i < topos.length; i++) { const [ax, ay] = topos[i - 1], [bx, by] = topos[i]; x.bezierCurveTo((ax + bx) / 2, ay, (ax + bx) / 2, by, bx, by); }
      x.stroke(); x.restore();
    }
    x.strokeStyle = marca; x.lineWidth = 5; x.beginPath(); x.moveTo(xi + 40, base + 30); x.lineTo(xi + 40 + (W - 80) * ease(clamp(s / 0.6)), base + 30); x.stroke();
    const dx = xi + 40 + (W - 80) * ease(clamp(s / 0.6));
    x.fillStyle = marca; x.shadowColor = marca; x.shadowBlur = 24; x.beginPath(); x.arc(dx, base + 30, 13, 0, 7); x.fill(); semSombra(x);
    if (el.texto) { const f = `700 50px ${SANS}`, fD = `italic 400 60px ${SERIF_ED}`, l = quebrar(x, tokens(el.texto), W - 80, f, fD);
      desenharLinhas(x, l, xi + 50, y + 80, 58, f, fD, TEMA.txt, TEMA.acento, "esq"); }
  },
  navegador(x, el, t, Hb, a, marca) {
    const W = 900, H = 720, xi = 90, y = el.posY * Hb - H / 2, s = t - el.ini;
    cartaoTema(x, xi, y, W, H, 40);
    barraNavegador(x, xi, y, W, el.url || "seusite.com.br");
    const tam = 104, l1 = clamp((s - 0.25) / 0.4);
    x.save(); x.globalAlpha *= l1; x.translate(0, (1 - ease(l1)) * 40);
    linhaEditorial(x, el.titulo, 540, y + 270, tam, TEMA.txt, marca, ease(clamp((s - 0.6) / 0.4)), "centro", false); x.restore();
    const l2 = clamp((s - 0.5) / 0.3); x.save(); x.globalAlpha *= l2;
    x.fillStyle = TEMA.linha; rr(x, 540 - 210, y + 440, 420, 16, 8); x.fill(); rr(x, 540 - 160, y + 470, 320, 14, 7); x.fill(); x.restore();
    const pb = easeBack(clamp((s - 0.65) / 0.35)), clique = clamp((s - 1.35) / 0.15), aperto = 1 - 0.06 * Math.sin(Math.PI * clique);
    const bw = 360, bh = 104, bx = 540 - bw / 2, by = y + 540;
    x.save(); x.translate(540, by + bh / 2); x.scale(pb * aperto, pb * aperto); x.translate(-540, -(by + bh / 2));
    x.shadowColor = marca; x.shadowBlur = 40; const g = x.createLinearGradient(0, by, 0, by + bh); g.addColorStop(0, clarear(marca, 1)); g.addColorStop(1, escurecer(marca, 0.7));
    x.fillStyle = g; rr(x, bx, by, bw, bh, bh / 2); x.fill(); semSombra(x);
    x.fillStyle = "#fff"; x.font = `700 44px ${SANS}`; x.textAlign = "center"; x.fillText(el.botao || "Quero agora", 540, by + bh / 2 + 15); x.textAlign = "left"; x.restore();
    const pc = ease(clamp((s - 0.8) / 0.55)), cx0 = xi + W - 60, cy0 = y + H + 40, cx1 = 540 + 120, cy1 = by + bh * 0.75;
    if (s > 0.8) { const px = cx0 + (cx1 - cx0) * pc, py = cy0 + (cy1 - cy0) * pc, e = 1 - 0.15 * Math.sin(Math.PI * clique);
      x.save(); x.translate(px, py); x.scale(e, e); x.fillStyle = "#fff"; x.strokeStyle = "#111"; x.lineWidth = 3;
      x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 62); x.lineTo(16, 48); x.lineTo(28, 74); x.lineTo(40, 68); x.lineTo(28, 43); x.lineTo(48, 43); x.closePath(); x.fill(); x.stroke(); x.restore(); }
  },
  equacao(x, el, t, Hb, a, marca) {
    const cy = el.posY * Hb, tam = 140, s = t - el.ini;
    x.save(); x.translate(0, revelar(x, el.ini, t)); linhaEditorial(x, el.linha1, 540, cy - 150, tam, TEMA.branco, marca, 0); x.restore();
    const pc = easeBack(clamp((s - 0.3) / 0.35));
    if (pc > 0) { x.save(); x.translate(540, cy); x.scale(pc, pc); x.shadowColor = marca; x.shadowBlur = 50;
      const g = x.createRadialGradient(-20, -20, 10, 0, 0, 80); g.addColorStop(0, clarear(marca, 1)); g.addColorStop(1, escurecer(marca, 0.6));
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, 72, 0, 7); x.fill(); semSombra(x);
      x.strokeStyle = "rgba(255,255,255,.4)"; x.lineWidth = 3; x.stroke();
      x.fillStyle = "#fff"; x.font = `800 90px ${SANS}`; x.textAlign = "center"; x.fillText(el.simbolo || "=", 0, 30); x.textAlign = "left"; x.restore(); }
    x.save(); x.translate(0, revelar(x, el.ini + 0.5, t)); linhaEditorial(x, el.linha2, 540, cy + 200, tam, TEMA.branco, marca, 0); x.restore();
  },
});
function barraNavegador(x, xi, y, W, url) {
  for (let k = 0; k < 3; k++) { x.fillStyle = TEMA.vidro ? "rgba(255,255,255,.25)" : "rgba(0,0,0,.2)"; x.beginPath(); x.arc(xi + 44 + k * 30, y + 44, 9, 0, 7); x.fill(); }
  x.fillStyle = TEMA.vidro ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.05)"; rr(x, xi + 150, y + 22, 420, 44, 22); x.fill();
  x.strokeStyle = TEMA.linha; x.lineWidth = 2; x.stroke();
  icone(x, "cadeado", xi + 180, y + 44, 22, TEMA.sub, 2.4);
  x.fillStyle = TEMA.sub; x.font = `500 26px ${SANS}`; x.textAlign = "left"; x.fillText(url, xi + 202, y + 53);
  x.strokeStyle = TEMA.linha; x.beginPath(); x.moveTo(xi, y + 84); x.lineTo(xi + W, y + 84); x.stroke();
}

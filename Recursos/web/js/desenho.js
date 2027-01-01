/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Desenho da camada de legenda e cards.
   A prévia e a exportação usam a MESMA função (desenharCamada), então o MP4 sai igual à prévia.
   Tudo é desenhado numa tela de 1080 de largura e escalado. */
"use strict";

// ---------------------------------------------------------------- ícones (traço 24x24)
const ICONES = {
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M5 11a7 7 0 0 0 14 0 M12 18v3 M8 21h8",
  onda: "M3 12h1 M7 8v8 M11 4v16 M15 8v8 M19 10v4 M21 12h0",
  check: "M5 12.5l4.5 4.5L19 7",
  x: "M6 6l12 12 M18 6L6 18",
  alerta: "M12 3L2 21h20L12 3z M12 10v5 M12 18v.01",
  coracao: "M12 20s-7.5-4.6-9.2-9.3A4.6 4.6 0 0 1 12 7.3a4.6 4.6 0 0 1 9.2 3.4C19.5 15.4 12 20 12 20z",
  raio: "M13 2L4 14h7l-1 8 9-12h-7l1-8z",
  relogio: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 7v5l3 2",
  dinheiro: "M12 2v20 M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  estrela: "M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.3l1.1-6.2L3 9.7l6.2-.9L12 3z",
  grafico: "M3 17l6-6 4 4 8-8 M15 7h6v6",
  camera: "M4 7h3l2-3h6l2 3h3v12H4z M12 10a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7z",
  play: "M7 4l13 8-13 8V4z",
  chat: "M4 5h16v11H9l-5 4V5z",
  foguete: "M12 2c4 3 5 8 3 13H9C7 10 8 5 12 2z M9 15l-3 4h4 M15 15l3 4h-4 M12 8v.01",
  lampada: "M9 18h6 M10 21h4 M12 3a6 6 0 0 0-4 10.5c1 1 1 2 1 2.5h6c0-.5 0-1.5 1-2.5A6 6 0 0 0 12 3z",
  alvo: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10z M12 11a1 1 0 1 0 0 2a1 1 0 1 0 0-2z",
  usuario: "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M4 21c1-4 4-6 8-6s7 2 8 6",
};
const PATHS = {};
function icone(x, nome, cx, cy, tam, cor, traco = 2.2) {
  const d = ICONES[nome] || ICONES.estrela;
  const p = PATHS[nome] || (PATHS[nome] = new Path2D(d));
  x.save(); x.translate(cx - tam / 2, cy - tam / 2); x.scale(tam / 24, tam / 24);
  x.strokeStyle = cor; x.lineWidth = traco; x.lineCap = "round"; x.lineJoin = "round"; x.stroke(p);
  x.restore();
}

// ---------------------------------------------------------------- texto com *destaque*
function tokens(txt) {
  const out = []; let d = false;
  String(txt || "").split(/(\*)/).forEach((parte) => {
    if (parte === "*") { d = !d; return; }
    parte.split(/\s+/).filter(Boolean).forEach((w) => out.push({ t: w, d }));
  });
  return out;
}
function quebrar(x, toks, maxW, fN, fD) {
  const linhas = [[]]; let w = 0;
  x.font = fN; const esp = x.measureText(" ").width;
  for (const tk of toks) {
    x.font = tk.d ? fD : fN; tk.w = x.measureText(tk.t).width;
    const linha = linhas[linhas.length - 1];
    if (linha.length && w + esp + tk.w > maxW) { linhas.push([tk]); w = tk.w; }
    else { w += (linha.length ? esp : 0) + tk.w; linha.push(tk); }
  }
  if (!linhas[0].length) linhas.pop();
  return { linhas, esp };
}
function desenharLinhas(x, ls, cx, y0, alt, fN, fD, corN, corD, alinhar = "centro", contorno = 0) {
  x.textAlign = "left";
  ls.linhas.forEach((linha, i) => {
    const larg = linha.reduce((a, t) => a + t.w, 0) + ls.esp * (linha.length - 1);
    let px = alinhar === "centro" ? cx - larg / 2 : cx;
    const y = y0 + i * alt;
    for (const tk of linha) {
      x.font = tk.d ? fD : fN;
      if (contorno) { x.lineWidth = contorno; x.strokeStyle = "#000"; x.lineJoin = "round"; x.strokeText(tk.t, px, y); }
      x.fillStyle = tk.d ? corD : corN; x.fillText(tk.t, px, y);
      px += tk.w + ls.esp;
    }
  });
}
function rr(x, a, b, w, h, r) { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function escurecer(hex, f) {
  const n = parseInt(String(hex).slice(1), 16), r = (n >> 16) * f, g = ((n >> 8) & 255) * f, b = (n & 255) * f;
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
function clarear(hex, a) { const n = parseInt(String(hex).slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function sombra(x) { x.shadowColor = "rgba(0,0,0,.28)"; x.shadowBlur = 40; x.shadowOffsetY = 14; }
function semSombra(x) { x.shadowColor = "transparent"; x.shadowBlur = 0; x.shadowOffsetY = 0; }
function cartao(x, a, b, w, h) { sombra(x); x.fillStyle = "#fff"; rr(x, a, b, w, h, 34); x.fill(); semSombra(x); }

// ---------------------------------------------------------------- animações
const ENTRADA = { numero: 0.7, final: 0.4, comparacao: 0.8, icone: 0.6 };
const CONTINUO = { progresso: 15, onda: 15, final: 10 };  // tipos animados o tempo todo (quadros por segundo na exportação)
const ANIM_PADRAO = { gancho: "pop", numero: "pop", final: "fade" };
function animacao(el, t) {
  const dIn = ENTRADA[el.tipo] || 0.3, dOut = 0.25;
  const p = clamp((t - el.ini) / Math.min(dIn, 0.45)), pout = clamp((el.fim - t) / dOut);
  return { pin: ease(p), p, alfa: Math.min(clamp((t - el.ini) / 0.22), pout) };
}
function centroY(el, Hb) { return el.tipo === "gancho" ? Hb * 0.15 : el.tipo === "final" ? Hb / 2 : (el.posY ?? 0.5) * Hb; }

// ---------------------------------------------------------------- camada
function desenharCamada(x, t, W, H, so) {
  const so_el = (el) => !so || (so.tipo === "elemento" && so.id === el.id);
  if (!P) return;
  const s = W / 1080, Hb = H / s;
  x.save(); x.scale(s, s); x.textBaseline = "alphabetic";
  desenharVinheta(x, Hb);
  const marca = P.corMarca || "#7c3aed";
  const ativos = P.elementos.filter((e) => t >= e.ini && t < e.fim);
  const temFinal = ativos.some((e) => e.tipo === "final");
  // tela dividida fica por baixo de tudo
  const deFundo = ativos.filter((e) => (e.tipo === "dividida" || e.tipo === "midia") && so_el(e)).sort((a, b) => (a.tipo === "midia") - (b.tipo === "midia"));
  for (const el of deFundo) {
    const a = animacao(el, t); x.save(); x.globalAlpha = el.tipo === "midia" ? 1 : a.alfa; DESENHO[el.tipo](x, el, t, Hb, a, marca); x.restore();
  }
  // fundos (escurecer / tela cheia) ficam por baixo da legenda e dos cards
  if (!so) for (const el of ativos) if (el.fundo && el.tipo !== "dividida") desenharFundo(x, el, Hb, animacao(el, t).alfa, el.corAcento || marca);
  if (P.legenda.ativa && !temFinal && P.palavras.length && (!so || so.tipo === "legenda")) desenharLegenda(x, t, Hb);
  ativos.sort((a, b) => (a.tipo === "final") - (b.tipo === "final"));
  for (const el of ativos) {
    if (el.tipo === "dividida" || el.tipo === "midia" || !so_el(el)) continue;
    const a = animacao(el, t);
    if (a.alfa <= 0) continue;
    const corEl = el.corAcento || marca;
    definirTema(el, corEl);
    x.save(); x.globalAlpha = a.alfa;
    const modo = el.anim || ANIM_PADRAO[el.tipo] || "subir", cy = centroY(el, Hb);
    if (el.tipo !== "final") {
      x.translate(el.dx || 0, el.dy || 0);
      const e = el.escala || 1; if (Math.abs(e - 1) > 0.001) { x.translate(540, cy); x.scale(e, e); x.translate(-540, -cy); }
    }
    let pin = a.pin, p = a.p;
    if (el.saida === "reverso") { const po = clamp((el.fim - t) / 0.35); if (po < 1) { pin = Math.min(pin, ease(po)); p = Math.min(p, po); } }
    if (modo === "subir") x.translate(0, (1 - pin) * 70);
    else if (modo === "lado") x.translate((1 - pin) * -700, 0);
    else if (modo === "pop" || modo === "zoom" || modo === "elastico") {
      const e = modo === "pop" ? 0.5 + 0.5 * easeBack(p) : modo === "elastico" ? elastico(p) : 1.35 - 0.35 * pin;
      x.translate(540, cy); x.scale(e, e); x.translate(-540, -cy);
    } else if (modo === "girar") {
      x.translate(540, cy); x.rotate((1 - pin) * -0.35); const e = 0.7 + 0.3 * pin; x.scale(e, e); x.translate(-540, -cy);
    } else if (modo === "blur") { if (pin < 0.99) x.filter = `blur(${((1 - pin) * 18).toFixed(1)}px)`; }
    else if (modo === "mascara") { x.beginPath(); x.rect(0, cy + Hb * 0.35 - Hb * 0.7 * pin, 1080, Hb); x.clip(); }
    DESENHO[el.tipo](x, el, t, Hb, a, corEl);
    x.restore();
  }
  if (!so || so.tipo === "logo") desenharLogo(x, Hb);
  x.restore();
}



// ---------------------------------------------------------------- legenda
function blocosLegenda() {
  const L = P.legenda, out = []; let atual = [];
  const vis = P.palavras.filter((p) => !p.oculta);
  vis.forEach((p, i) => {
    const prox = vis[i + 1];
    atual.push(p);
    if (atual.length >= L.palavras || !prox || prox.s - p.e > 0.5 || /[.!?;:]$/.test(p.w)) { out.push(atual); atual = []; }
  });
  return out.map((ws, i) => {
    const prox = out[i + 1];
    let fim = ws[ws.length - 1].e + 0.25;
    if (prox) fim = Math.min(fim, prox[0].s);
    return { ws, ini: ws[0].s, fim };
  });
}
let cacheBlocos = { chave: "", blocos: [] };
function blocosCache() {
  const chave = P.legenda.palavras + "|" + JSON.stringify(P.palavras).length + "|" + P.palavras.length;
  if (cacheBlocos.chave !== chave) cacheBlocos = { chave, blocos: blocosLegenda() };
  return cacheBlocos.blocos;
}
// ---------------------------------------------------------------- cards
const DESENHO = {
  lista(x, el, t, Hb, a, marca) {
    const W = 880, pad = 46, xi = 100, fT = `800 48px ${SANS}`, fD = `italic 800 56px ${SERIF}`;
    const temNum = String(el.numero || "").trim() !== "";
    x.font = `900 150px ${SANS}`;
    const wn = temNum ? x.measureText(el.numero).width : el.icone ? 120 : 0;
    const larguraTexto = W - pad * 2 - wn - (wn ? 34 : 0);
    const lt = quebrar(x, tokens(el.titulo), larguraTexto, fT, fT);
    const ld = el.destaque ? quebrar(x, tokens(el.destaque), larguraTexto, fD, fD) : { linhas: [] };
    const altTxt = lt.linhas.length * 58 + ld.linhas.length * 66;
    const h = Math.max(190, altTxt + pad * 2), y = el.posY * Hb - h / 2;
    cartaoTema(x, xi, y, W, h);
    if (temNum) { x.fillStyle = marca; x.font = `900 150px ${SANS}`; x.textAlign = "left"; x.fillText(el.numero, xi + pad, y + h / 2 + 54); }
    else if (el.icone) icone(x, el.icone, xi + pad + 60, y + h / 2, 110, marca, 2.4);
    const tx = xi + pad + wn + (wn ? 34 : 0); let ty = y + h / 2 - altTxt / 2 + 44;
    desenharLinhas(x, lt, tx, ty, 58, fT, fT, TEMA.txt, TEMA.txt, "esq");
    ty += lt.linhas.length * 58 + 8;
    if (ld.linhas.length) desenharLinhas(x, ld, tx, ty, 66, fD, fD, TEMA.acento, TEMA.acento, "esq");
  },
  texto(x, el, t, Hb, a, marca) {
    const W = 880, pad = 48, fN = `800 54px ${SANS}`, fD = `italic 800 62px ${SERIF}`;
    const l = quebrar(x, tokens(el.texto), W - pad * 2, fN, fD);
    const h = l.linhas.length * 70 + pad * 2 - 10, y = el.posY * Hb - h / 2;
    cartaoTema(x, 100, y, W, h);
    desenharLinhas(x, l, 540, y + pad + 46, 70, fN, fD, TEMA.txt, TEMA.acento);
  },
  icone(x, el, t, Hb, a, marca) {
    const W = 880, pad = 40, tile = 200, fT = `800 52px ${SANS}`, fN = `600 44px ${SANS}`, fD = `italic 800 52px ${SERIF}`;
    const larg = W - pad * 3 - tile;
    const lt = quebrar(x, tokens(el.titulo), larg, fT, fT), lx = quebrar(x, tokens(el.texto), larg, fN, fD);
    const altTxt = lt.linhas.length * 60 + lx.linhas.length * 56 + (lx.linhas.length ? 10 : 0);
    const h = Math.max(tile + pad * 2, altTxt + pad * 2), y = el.posY * Hb - h / 2;
    cartaoTema(x, 100, y, W, h);
    const tx0 = 100 + pad, ty0 = y + (h - tile) / 2;
    const g = x.createLinearGradient(tx0, ty0, tx0 + tile, ty0 + tile); g.addColorStop(0, marca); g.addColorStop(1, escurecer(marca, 0.55));
    x.fillStyle = g; rr(x, tx0, ty0, tile, tile, 40); x.fill();
    const pi = easeBack(clamp((t - el.ini - 0.15) / 0.35)), pulso = 1 + 0.04 * Math.sin((t - el.ini) * 5);
    x.save(); x.translate(tx0 + tile / 2, ty0 + tile / 2); x.scale(pi * pulso, pi * pulso);
    icone(x, el.icone, 0, 0, 112, "#fff", 2.2); x.restore();
    const tx = tx0 + tile + pad; let ty = y + h / 2 - altTxt / 2 + 46;
    desenharLinhas(x, lt, tx, ty, 60, fT, fT, TEMA.txt, TEMA.txt, "esq");
    ty += lt.linhas.length * 60 + 10;
    desenharLinhas(x, lx, tx, ty, 56, fN, fD, TEMA.sub, TEMA.acento, "esq");
  },
  onda(x, el, t, Hb, a, marca) {
    const W = 880, pad = 44, fN = `700 50px ${SANS}`, fD = `italic 800 58px ${SERIF}`;
    const l = quebrar(x, tokens(el.texto), W - pad * 2, fN, fD);
    const h = 150 + l.linhas.length * 64 + pad, y = el.posY * Hb - h / 2;
    cartaoTema(x, 100, y, W, h);
    const cy = y + pad + 44, x0 = 100 + pad + 44, x1 = 100 + W - pad - 44;
    x.fillStyle = clarear(marca, 0.14); x.beginPath(); x.arc(x0, cy, 44, 0, 7); x.fill();
    icone(x, el.icone || "usuario", x0, cy, 50, marca, 2.2);
    const dur = Math.max(0.6, el.fim - el.ini), prog = clamp((t - el.ini) / (dur * 0.55));
    const ws = x0 + 70, we = x1 - 70, fase = (t - el.ini) * 7;
    const amp = 28 * (1 - 0.75 * prog);
    x.beginPath();
    for (let px = ws; px <= ws + (we - ws) * Math.min(1, prog * 1.6 + 0.05); px += 4) {
      const u = (px - ws) / (we - ws), env = Math.sin(Math.PI * u);
      const yy = cy + Math.sin(u * 16 - fase) * amp * env;
      px === ws ? x.moveTo(px, yy) : x.lineTo(px, yy);
    }
    x.strokeStyle = marca; x.lineWidth = 7; x.lineCap = "round"; x.stroke();
    const pc = easeBack(clamp((t - el.ini - dur * 0.55) / 0.35));
    x.fillStyle = clarear(marca, 0.14); x.beginPath(); x.arc(x1, cy, 44, 0, 7); x.fill();
    if (pc > 0) { x.save(); x.translate(x1, cy); x.scale(pc, pc); x.fillStyle = marca; x.beginPath(); x.arc(0, 0, 44, 0, 7); x.fill(); icone(x, "check", 0, 0, 52, "#fff", 3); x.restore(); }
    desenharLinhas(x, l, 540, y + 150 + 44, 64, fN, fD, TEMA.txt, TEMA.acento);
  },
  comparacao(x, el, t, Hb, a, marca) {
    const w = 425, gap = 30, pad = 34, fN = `700 44px ${SANS}`, fD = `italic 800 50px ${SERIF}`;
    const le = quebrar(x, tokens(el.esquerda), w - pad * 2, fN, fD), ld = quebrar(x, tokens(el.direita), w - pad * 2, fN, fD);
    const h = 150 + Math.max(le.linhas.length, ld.linhas.length) * 56 + pad, y = el.posY * Hb - h / 2;
    const lados = [[100, le, "#ef4444", "x", el.rotuloEsq || "ERRADO", 0], [100 + w + gap, ld, "#22c55e", "check", el.rotuloDir || "CERTO", 0.35]];
    for (const [xi, l, cor, ic, rot, atraso] of lados) {
      const p = clamp((t - el.ini - atraso) / 0.3); if (p <= 0) continue;
      x.save(); x.globalAlpha *= p; x.translate(0, (1 - ease(p)) * 40);
      cartaoTema(x, xi, y, w, h);
      x.fillStyle = cor; x.beginPath(); x.arc(xi + pad + 36, y + pad + 36, 36, 0, 7); x.fill();
      icone(x, ic, xi + pad + 36, y + pad + 36, 42, "#fff", 3.2);
      x.fillStyle = cor; x.font = `900 40px ${SANS}`; x.textAlign = "left"; x.fillText(rot, xi + pad + 90, y + pad + 50);
      desenharLinhas(x, l, xi + w / 2, y + 150 + 30, 56, fN, fD, TEMA.txt, TEMA.acento);
      x.restore();
    }
  },
  gancho(x, el, t, Hb, a) {
    const fN = `900 84px ${SANS}`, l = quebrar(x, tokens(String(el.texto).toUpperCase()), 940, fN, fN);
    const cy = Hb * 0.15;
    desenharLinhas(x, l, 540, cy - ((l.linhas.length - 1) * 96) / 2 + 30, 96, fN, fN, TEMA.branco, el.corAcento || P.legenda.cor, "centro", 16);
  },
  numero(x, el, t, Hb, a, marca) {
    const w = 700, h = 520, xi = 190, y = el.posY * Hb - h / 2;
    const g = x.createLinearGradient(xi, y, xi + w, y + h); g.addColorStop(0, marca); g.addColorStop(1, escurecer(marca, 0.45));
    sombra(x); x.fillStyle = g; rr(x, xi, y, w, h, 48); x.fill(); semSombra(x);
    const alvo = String(el.numero || ""), m = alvo.match(/^(\d+)(.*)$/);
    const pc = ease(clamp((t - el.ini) / 0.7));
    const mostrado = m ? Math.round(Number(m[1]) * pc) + m[2] : alvo;
    x.fillStyle = "#fff"; x.textAlign = "center"; x.font = `900 250px ${SANS}`;
    x.fillText(mostrado, 540, y + 310);
    const f = `700 50px ${SANS}`, l = quebrar(x, tokens(el.rotulo), w - 80, f, f);
    desenharLinhas(x, l, 540, y + 400, 60, f, f, "#ffffffdd", "#fff");
  },
  progresso(x, el, t, Hb, a, marca) {
    const W = 880, pad = 46, fN = `800 50px ${SANS}`, fD = `italic 800 58px ${SERIF}`;
    const l = quebrar(x, tokens(el.texto), W - pad * 2, fN, fD);
    const h = 120 + l.linhas.length * 66 + pad, y = el.posY * Hb - h / 2;
    cartaoTema(x, 100, y, W, h);
    const p = clamp((t - el.ini) / Math.max(0.1, el.fim - el.ini - 0.3));
    const bx = 100 + pad, by = y + pad + 10, bw = W - pad * 2 - 80;
    x.fillStyle = TEMA.trilho; rr(x, bx, by, bw, 16, 8); x.fill();
    x.fillStyle = marca; rr(x, bx, by, Math.max(16, bw * p), 16, 8); x.fill();
    x.beginPath(); x.arc(bx + bw * p, by + 8, 20, 0, 7); x.fill();
    x.beginPath(); x.arc(100 + W - pad - 24, by + 8, 26, 0, 7); x.fill();
    icone(x, "play", 100 + W - pad - 22, by + 8, 26, "#fff", 3);
    desenharLinhas(x, l, 540, by + 100, 66, fN, fD, TEMA.txt, TEMA.acento);
  },
  final(x, el, t, Hb, a, marca) {
    const g = x.createLinearGradient(0, 0, 0, Hb); g.addColorStop(0, marca); g.addColorStop(1, escurecer(marca, 0.25));
    x.fillStyle = g; x.fillRect(0, 0, 1080, Hb);
    const cy = Hb / 2, sobe = (1 - a.pin) * 60;
    x.textAlign = "center"; x.fillStyle = TEMA.branco; x.font = `800 80px ${SANS}`;
    x.fillText(el.titulo || "", 540, cy - 170 + sobe);
    const palavra = String(el.palavra || ""), dig = clamp((t - el.ini - 0.45) / 0.11, 0, palavra.length) | 0;
    const txt = palavra.slice(0, dig), cursor = (t * 2) % 1 < 0.5 || dig < palavra.length;
    const bw = 860, bh = 190, bx = 110, by = cy - 110 + sobe;
    x.fillStyle = "#fff"; sombra(x); rr(x, bx, by, bw, bh, 95); x.fill(); semSombra(x);
    x.font = `900 104px ${SANS}`; x.fillStyle = marca;
    const wt = x.measureText(txt).width; x.textAlign = "left";
    x.fillText(txt, 540 - Math.max(wt, 10) / 2, by + 132);
    if (cursor) x.fillRect(540 + wt / 2 + 8, by + 48, 8, 100);
    const fN = `600 48px ${SANS}`, fD = `italic 800 54px ${SERIF}`, l = quebrar(x, tokens(el.subtitulo), 860, fN, fD);
    desenharLinhas(x, l, 540, by + bh + 110 + sobe, 62, fN, fD, "#ffffffee", "#fff");
  },
};

// ---------------------------------------------------------------- imagens (logo e tela dividida)
const IMAGENS = {};
function imagem(url) {
  let im = IMAGENS[url];
  if (!im) { im = IMAGENS[url] = new Image(); im.src = url; }
  return im.complete && im.naturalWidth ? im : null;
}
function urlsDeImagens() {
  const u = P.elementos.filter((e) => e.tipo === "dividida" && e.imagem).map((e) => `/midia/${P.id}/${e.imagem}`);
  P.elementos.filter((e) => e.tipo === "midia" && e.tipoMidia === "imagem" && e.arquivo).forEach((e) => u.push(`/midia/${P.id}/${e.arquivo}`));
  if (P.logo.ativo) u.push(urlLogo());
  return u;
}
async function esperarImagens() {
  await Promise.all(urlsDeImagens().map((u) => { imagem(u); const im = IMAGENS[u]; return im.decode ? im.decode().catch(() => {}) : null; }));
}
const urlLogo = () => "/logo?v=" + (P.logo.versao || 0);
function caixaLogo(Hb) {
  const im = imagem(urlLogo()); if (!im) return null;
  const w = P.logo.tamanho * 1080, h = w * im.naturalHeight / im.naturalWidth;
  return { im, x: P.logo.x * 1080 - w / 2, y: P.logo.y * Hb - h / 2, w, h };
}
function desenharLogo(x, Hb) {
  if (!P.logo.ativo) return;
  const c = caixaLogo(Hb); if (!c) return;
  x.save(); x.globalAlpha = P.logo.opacidade ?? 1; x.drawImage(c.im, c.x, c.y, c.w, c.h); x.restore();
}
let cacheDiv = {};
DESENHO.dividida = function (x, el, t, Hb) {
  const altura = clamp(el.altura ?? 0.5, 0.2, 0.8), hImg = Hb * (altura + 0.06), ini = Hb * (altura - 0.06);
  const im = el.imagem ? imagem(`/midia/${P.id}/${el.imagem}`) : null;
  const k = x.getTransform().a, W = Math.max(1, Math.round(1080 * k)), H = Math.max(1, Math.round(hImg * k));
  const prog = el.movimento === false ? 0 : clamp((t - el.ini) / Math.max(0.5, el.fim - el.ini));
  const chave = [el.id, el.imagem, altura, W, H, el.movimento === false ? 0 : Math.round(prog * 200), !!im].join("|");
  let c = cacheDiv[el.id];
  if (!c || c.chave !== chave) {
    const cv = (c && c.cv) || document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d"); g.clearRect(0, 0, W, H);
    if (im) {
      const z = 1 + 0.08 * prog, esc = Math.max(W / im.naturalWidth, H / im.naturalHeight) * z;
      const iw = im.naturalWidth * esc, ih = im.naturalHeight * esc;
      g.drawImage(im, (W - iw) / 2, (H - ih) * 0.5, iw, ih);
    } else {
      g.fillStyle = "#26262b"; g.fillRect(0, 0, W, H); g.fillStyle = "#9ca3af"; g.font = `600 ${Math.round(40 * k)}px ${SANS}`; g.textAlign = "center";
      g.fillText("Escolha a imagem de cima", W / 2, H / 2);
    }
    g.globalCompositeOperation = "destination-in";
    const gr = g.createLinearGradient(0, ini * k, 0, H); gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over";
    c = cacheDiv[el.id] = { cv, chave };
  }
  x.drawImage(c.cv, 0, 0, 1080, hImg);
};
Object.assign(CONTINUO, { dividida: 12 });
ANIM_PADRAO.dividida = "nenhuma";

/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Cortes, segmentos e conversão entre tempo do vídeo original e do vídeo final */
"use strict";

function cortesMesclados() {
  const D = P.duracao;
  const cs = P.cortes.map((c) => ({ ini: clamp(c.ini, 0, D), fim: clamp(c.fim, 0, D), ids: [c.id], motivo: c.motivo }))
    .filter((c) => c.fim - c.ini > 0.02).sort((a, b) => a.ini - b.ini);
  const out = [];
  for (const c of cs) {
    const u = out[out.length - 1];
    if (u && c.ini <= u.fim + 0.02) { u.fim = Math.max(u.fim, c.fim); u.ids.push(...c.ids); if (u.motivo !== c.motivo) u.motivo = "vários"; }
    else out.push({ ...c });
  }
  return out;
}

function trechosMantidos() {
  const out = []; let t = 0;
  for (const c of cortesMesclados()) { if (c.ini - t > 0.1) out.push({ a: t, b: c.ini }); t = Math.max(t, c.fim); }
  if (P.duracao - t > 0.1) out.push({ a: t, b: P.duracao });
  return out;
}

// segmentos para exportar: trechos mantidos, divididos nos limites dos zooms
function segmentos() {
  const tr = P.transicao, zoomAlt = !!tr.zoomAlt, flash = tr.efeito === "flash";
  const out = [];
  trechosMantidos().forEach((k, ki) => {
    const pontos = new Set([k.a, k.b]);
    const limites = [...P.zooms, ...P.elementos.filter((e) => e.tipo === "dividida")];
    for (const z of limites) { if (z.ini > k.a && z.ini < k.b) pontos.add(z.ini); if (z.fim > k.a && z.fim < k.b) pontos.add(z.fim); }
    const ps = [...pontos].sort((a, b) => a - b);
    for (let i = 0; i < ps.length - 1; i++) {
      const a = ps[i], b = ps[i + 1];
      if (b - a < 0.04) continue;
      const meio = (a + b) / 2, z = P.zooms.find((z) => meio >= z.ini && meio < z.fim);
      const s = { a: +a.toFixed(3), b: +b.toFixed(3), zoom: 1, fx: 0.5, fy: tr.fy, flash: false, g: ki };
      if (z) Object.assign(s, { zoom: z.nivel, fx: z.fx, fy: z.fy });
      else if (zoomAlt && ki % 2 === 1) s.zoom = tr.nivel;
      if (flash && ki > 0 && i === 0) s.flash = true;
      const dv = P.elementos.find((e) => e.tipo === "dividida" && meio >= e.ini && meio < e.fim);
      if (dv) { s.div = +topoVideoDividido(dv).toFixed(3); s.fyDiv = dv.fy ?? 0.35; }
      out.push(s);
    }
  });
  return out;
}

let cacheSeg = { chave: "", segs: [], offs: [] };
function segsCache() {
  const chave = JSON.stringify([P.cortes, P.zooms, P.transicao, P.duracao, P.elementos.filter((e) => e.tipo === "dividida").map((e) => [e.ini, e.fim, e.altura, e.fy])]);
  if (cacheSeg.chave !== chave) {
    const segs = segmentos(), offs = []; let o = 0;
    for (const s of segs) { offs.push(o); o += s.b - s.a; }
    cacheSeg = { chave, segs, offs, total: o };
  }
  return cacheSeg;
}
function duracaoFinal() { return segsCache().total || 0; }
function segmentoEm(t) { const c = segsCache(); const i = c.segs.findIndex((s) => t >= s.a && t < s.b); return i < 0 ? null : { ...c.segs[i], o: c.offs[i], i }; }
function srcParaSaida(t) {
  const c = segsCache();
  for (let i = 0; i < c.segs.length; i++) { const s = c.segs[i]; if (t < s.b) return c.offs[i] + Math.max(0, t - s.a); }
  return c.total;
}
function corteEm(t) { return cortesMesclados().find((c) => t >= c.ini && t < c.fim) || null; }

// ---------------------------------------------------------------- corte automático
const VICIOS = new Set(["ahn", "ãh", "ã", "hum", "humm", "hmm", "hm", "uhm", "uh", "éé", "ééé", "eee", "aaa", "ehh", "eh"]);
const normFrase = (f) => f.map((x) => limpa(x.w)).filter(Boolean);

function cortarAutomatico(op = {}) {
  const limite = op.limite ?? Number($("cLimite").value), D = P.duracao, pal = P.palavras;
  const silencios = op.silencios ?? $("cSilencios").checked, repet = op.repeticoes ?? $("cRepeticoes").checked, vicios = op.vicios ?? $("cVicios").checked;
  if (!pal.length) { alert("Transcreva o vídeo primeiro: o corte usa as palavras para achar as pausas."); return 0; }
  marcar(true);
  P.cortes = P.cortes.filter((c) => c.motivo === "manual");
  const novos = [], folga = 0.12;
  const add = (ini, fim, motivo) => { if (fim - ini > 0.08) novos.push({ id: uid(), ini: +ini.toFixed(3), fim: +fim.toFixed(3), motivo }); };
  if (silencios) {
    if (pal[0].s - folga > limite * 0.5) add(0, pal[0].s - folga, "pausa");
    for (let i = 0; i < pal.length - 1; i++) {
      const gap = pal[i + 1].s - pal[i].e;
      if (gap > limite) add(pal[i].e + folga, pal[i + 1].s - folga, "pausa");
    }
    const ult = pal[pal.length - 1].e + 0.35;
    if (D - ult > 0.3) add(ult, D, "pausa");
  }
  if (vicios) pal.forEach((p) => { if (VICIOS.has(limpa(p.w))) add(p.s - 0.03, p.e + 0.03, "vício"); });
  if (repet) {
    const fs = frases();
    for (let i = 0; i < fs.length - 1; i++) {
      const a = normFrase(fs[i]); if (a.length < 2) continue;
      for (let j = i + 1; j <= Math.min(i + 2, fs.length - 1); j++) {
        const b = normFrase(fs[j]), n = Math.min(3, a.length, b.length);
        if (n >= 2 && a.slice(0, n).join(" ") === b.slice(0, n).join(" ")) {
          add(fs[i][0].s - 0.05, fs[j][0].s - 0.08, "repetição"); break;
        }
      }
    }
  }
  P.cortes.push(...novos);
  return novos.length;
}

// ---------------------------------------------------------------- transições entre trechos (tempo final)
const XFADE = { dissolver: "fade", deslizar: "slideleft", chicote: "hblur", zoom: "zoomin", circulo: "circleopen",
  pixelizar: "pixelize", radial: "radial", subir: "slideup" };
const VARIAR = ["deslizar", "zoom", "chicote", "dissolver", "circulo", "subir"];
function efeitoDaJuncao(k) { const e = P.transicao.efeito; return e === "variar" ? VARIAR[k % VARIAR.length] : e; }
// uma junção por corte: momento no vídeo final, tipo e duração
function juncoes() {
  const c = segsCache(), out = [];
  let g = -1, comp = [];
  c.segs.forEach((s, i) => { if (s.g !== g) { comp.push({ g: s.g, ini: c.offs[i], len: 0 }); g = s.g; } comp[comp.length - 1].len += s.b - s.a; });
  for (let k = 1; k < comp.length; k++) {
    const ef = efeitoDaJuncao(k - 1), tipo = XFADE[ef] || "";
    const d = tipo ? Math.max(0.04, Math.min(P.transicao.duracao, comp[k - 1].len * 0.4, comp[k].len * 0.4)) : 0;
    out.push({ t: comp[k].ini, efeito: ef, tipo, d: +d.toFixed(3) });
  }
  return out;
}

// tela dividida: onde começa o vídeo da pessoa (fração da altura). A imagem fica em cima e esfuma sobre o vídeo.
function topoVideoDividido(el) { return clamp((el.altura ?? 0.5) - 0.06, 0.15, 0.85); }

/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Efeitos sonoros automáticos: whoosh nas transições, pop nos cards, tecla na digitação, ding no check.
   Os sons ficam na pasta "sons" do CinePro (dá para trocar pelos seus arquivos com o mesmo nome). */
"use strict";

const VOL_SOM = { whoosh: 0.9, pop: 0.7, tecla: 0.6, ding: 0.6 };

// eventos no tempo do vídeo FINAL
function eventosSom() {
  const S = P.sfx; if (!S.ativo) return [];
  const out = [], vol = S.volume / 100, D = duracaoFinal();
  const add = (som, tSrc, final) => {
    const t = final ? tSrc : (corteEm(tSrc) ? null : srcParaSaida(tSrc));
    if (t !== null && t >= 0 && t < D - 0.05) out.push({ som, t: +t.toFixed(3), vol: +(vol * VOL_SOM[som]).toFixed(3) });
  };
  if (S.transicoes && (P.transicao.efeito !== "nenhuma" || P.transicao.zoomAlt)) {
    for (const j of juncoes()) add("whoosh", j.t - 0.22, true);
  }
  for (const el of P.elementos) {
    if (el.tipo === "dividida") continue;
    if (el.tipo === "midia") { if (S.cards && !el.telaCheia) add(el.entrada ? "whoosh" : "pop", el.ini + (el.entrada ? -0.1 : 0.02)); continue; }
    if (S.cards && el.tipo === "checklist") { itensDe(el).forEach((_, i) => add("pop", el.ini + 0.45 + i * 0.3)); continue; }
    if (S.cards && el.tipo === "passos") { itensDe(el).forEach((_, i) => add("pop", el.ini + 0.1 + i * 0.4)); continue; }
    if (S.cards && el.tipo === "navegador") add("tecla", el.ini + 1.38);
    if (S.cards && el.tipo !== "final") add("pop", el.ini + 0.02);
    if (S.cards && el.tipo === "comparacao") add("pop", el.ini + 0.37);
    if (S.cards && el.tipo === "onda") add("ding", el.ini + Math.max(0.6, el.fim - el.ini) * 0.55);
    if (el.tipo === "final") {
      if (S.cards) add("pop", el.ini + 0.05);
      if (S.digitacao) for (let k = 0; k < String(el.palavra || "").length; k++) add("tecla", el.ini + 0.45 + 0.11 * k);
    }
  }
  return out.sort((a, b) => a.t - b.t);
}
let cacheEv = { chave: "", ev: [] };
function eventosCache() {
  const chave = JSON.stringify([P.sfx, P.elementos, P.cortes, P.zooms, P.transicao]);
  if (cacheEv.chave !== chave) cacheEv = { chave, ev: eventosSom() };
  return cacheEv.ev;
}

// ---------------------------------------------------------------- prévia
let ctxAudio = null; const buffers = {};
async function carregarSons() {
  try {
    ctxAudio = ctxAudio || new (window.AudioContext || window.webkitAudioContext)();
    for (const nome of Object.keys(VOL_SOM)) {
      if (buffers[nome]) continue;
      const r = await fetch("/sons/" + nome + ".wav");
      if (r.ok) buffers[nome] = await ctxAudio.decodeAudioData(await r.arrayBuffer());
    }
  } catch (e) { /* sem sons na prévia */ }
}
function tocarSom(nome, vol) {
  if (!ctxAudio || !buffers[nome]) return;
  if (ctxAudio.state === "suspended") ctxAudio.resume();
  const s = ctxAudio.createBufferSource(), g = ctxAudio.createGain();
  s.buffer = buffers[nome]; g.gain.value = vol; s.connect(g).connect(ctxAudio.destination); s.start();
}
let ultimoTau = null;
function sonsDaPrevia(tau, tocando) {
  if (!tocando || ultimoTau === null || tau < ultimoTau || tau - ultimoTau > 0.5) { ultimoTau = tau; return; }
  for (const e of eventosCache()) if (e.t > ultimoTau && e.t <= tau) tocarSom(e.som, e.vol);
  ultimoTau = tau;
}

// ---------------------------------------------------------------- painel
document.querySelectorAll("[data-testar-som]").forEach((b) => b.addEventListener("click", async () => {
  await carregarSons(); tocarSom(b.dataset.testarSom, (P ? P.sfx.volume / 100 : 0.5) * VOL_SOM[b.dataset.testarSom]);
}));

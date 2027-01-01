/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Mover na prévia: clique num card, na legenda ou na logo e arraste. Roda do mouse muda o tamanho. */
"use strict";

const hitCv = document.createElement("canvas"), hitX = hitCv.getContext("2d", { willReadFrequently: true });
let arraste = null, timerSelPrev = null;

function alvosNoTempo(t) {
  const out = [];
  if (P.logo.ativo) out.push({ tipo: "logo" });
  const els = P.elementos.filter((e) => t >= e.ini && t < e.fim && !["final", "dividida", "midia"].includes(e.tipo));
  for (let i = els.length - 1; i >= 0; i--) out.push({ tipo: "elemento", id: els[i].id });
  const mids = P.elementos.filter((e) => t >= e.ini && t < e.fim && e.tipo === "midia" && !e.telaCheia);
  for (let i = mids.length - 1; i >= 0; i--) out.push({ tipo: "elemento", id: mids[i].id, midia: true });
  if (P.legenda.ativa && P.palavras.length) out.push({ tipo: "legenda" });
  return out;
}
function desenharSo(alvo, t, W, H) {
  hitCv.width = W; hitCv.height = H; hitX.clearRect(0, 0, W, H);
  desenharCamada(hitX, t, W, H, alvo);
}
function caixaMidiaFr(alvo) {
  const el = P.elementos.find((e) => e.id === alvo.id), Hb = 1080 * P.altura / P.largura, c = caixaMidia(el, Hb);
  return { x: (c.cx - c.w / 2) / 1080, y: (c.cy - c.h / 2) / Hb, w: c.w / 1080, h: c.h / Hb };
}
const ehMidia = (alvo) => alvo && alvo.tipo === "elemento" && (P.elementos.find((e) => e.id === alvo.id) || {}).tipo === "midia";
function acertou(alvo, t, px, py) {
  const W = camada.width, H = camada.height;
  if (ehMidia(alvo)) { const c = caixaMidiaFr(alvo), fx = px / W, fy = py / H; return fx >= c.x && fx <= c.x + c.w && fy >= c.y && fy <= c.y + c.h; }
  desenharSo(alvo, t, W, H);
  const r = 8, d = hitX.getImageData(Math.max(0, px - r), Math.max(0, py - r), r * 2 + 1, r * 2 + 1).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 20) return true;
  return false;
}
function caixaDe(alvo, t) {
  if (ehMidia(alvo)) return caixaMidiaFr(alvo);
  const W = Math.round(camada.width / 3), H = Math.round(camada.height / 3);
  desenharSo(alvo, t, W, H);
  const d = hitX.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  return { x: x0 / W, y: y0 / H, w: (x1 - x0 + 1) / W, h: (y1 - y0 + 1) / H };
}
function mostrarSelecaoPrevia(alvo) {
  const box = $("selPrev"), c = alvo && caixaDe(alvo, video.currentTime);
  if (!c) { box.hidden = true; return; }
  Object.assign(box.style, { left: c.x * 100 + "%", top: c.y * 100 + "%", width: c.w * 100 + "%", height: c.h * 100 + "%" });
  box.hidden = false;
  clearTimeout(timerSelPrev); timerSelPrev = setTimeout(() => { if (!arraste) box.hidden = true; }, 1800);
}
const mesmoAlvo = (a, b) => a && b && a.tipo === b.tipo && (a.tipo !== "elemento" || a.id === b.id);

camada.addEventListener("pointerdown", (e) => {
  if (!P) return;
  const r = camada.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * camada.width, py = ((e.clientY - r.top) / r.height) * camada.height;
  const t = video.currentTime, alvo = alvosNoTempo(t).find((a) => acertou(a, t, px, py));
  arraste = { alvo, x0: e.clientX, y0: e.clientY, moveu: false, r };
  if (alvo) {
    camada.setPointerCapture(e.pointerId);
    const el = alvo.tipo === "elemento" ? P.elementos.find((x) => x.id === alvo.id) : null;
    arraste.ini = ehMidia(alvo) ? { x: el.x ?? 0.5, y: el.y ?? 0.3 } : alvo.tipo === "elemento" ? { dx: el.dx || 0, dy: el.dy || 0 } : alvo.tipo === "legenda" ? { x: P.legenda.posX ?? 0.5, y: P.legenda.posY } : { x: P.logo.x, y: P.logo.y };
    sel = alvo.tipo === "elemento" ? { tipo: "elemento", id: alvo.id } : { tipo: alvo.tipo };
    montarProps(); desenharElementos(); trocarAba("visual");
    mostrarSelecaoPrevia(alvo);
  }
});
camada.addEventListener("pointermove", (e) => {
  if (!arraste || !arraste.alvo) { if (P) camada.style.cursor = alvosNoTempo(video.currentTime).length ? "grab" : "default"; return; }
  const dxp = e.clientX - arraste.x0, dyp = e.clientY - arraste.y0;
  if (!arraste.moveu && Math.hypot(dxp, dyp) < 3) return;
  if (!arraste.moveu) { arraste.moveu = true; marcar(true); camada.style.cursor = "grabbing"; }
  const fx = dxp / arraste.r.width, fy = dyp / arraste.r.height, Hb = 1080 * P.altura / P.largura, a = arraste.alvo;
  const imaX = (v) => (Math.abs(v - 0.5) < 0.012 ? 0.5 : v); // gruda no centro
  if (ehMidia(a)) {
    const el = P.elementos.find((x) => x.id === a.id);
    el.x = +imaX(clamp(arraste.ini.x + fx, 0, 1)).toFixed(3); el.y = +clamp(arraste.ini.y + fy, 0, 1).toFixed(3);
  } else if (a.tipo === "elemento") {
    const el = P.elementos.find((x) => x.id === a.id);
    el.dx = Math.round(arraste.ini.dx + fx * 1080); el.dy = Math.round(arraste.ini.dy + fy * Hb);
    if (Math.abs(el.dx) < 14) el.dx = 0;
  } else if (a.tipo === "legenda") { P.legenda.posX = +imaX(clamp(arraste.ini.x + fx, 0.1, 0.9)).toFixed(3); P.legenda.posY = +clamp(arraste.ini.y + fy, 0.05, 0.95).toFixed(3); }
  else { P.logo.x = +imaX(clamp(arraste.ini.x + fx, 0.02, 0.98)).toFixed(3); P.logo.y = +clamp(arraste.ini.y + fy, 0.02, 0.98).toFixed(3); }
  if (!arraste.raf) arraste.raf = requestAnimationFrame(() => { if (arraste) { arraste.raf = 0; mostrarSelecaoPrevia(a); } });
});
camada.addEventListener("pointerup", () => {
  if (!arraste) return;
  const { alvo, moveu } = arraste; arraste = null; camada.style.cursor = "";
  if (moveu) { salvar(); sincronizarPaineis(); montarProps(); status("Posição salva. Use a roda do mouse em cima do item para mudar o tamanho."); }
  else if (!alvo) tocarPausar();
});
camada.addEventListener("wheel", (e) => {
  if (!P || !sel) return;
  const r = camada.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * camada.width, py = ((e.clientY - r.top) / r.height) * camada.height;
  const alvo = sel.tipo === "elemento" ? { tipo: "elemento", id: sel.id } : sel.tipo === "legenda" || sel.tipo === "logo" ? { tipo: sel.tipo } : null;
  if (!alvo || !acertou(alvo, video.currentTime, px, py)) return;
  e.preventDefault(); marcar();
  const f = e.deltaY < 0 ? 1.05 : 1 / 1.05;
  if (ehMidia(alvo)) { const el = P.elementos.find((x) => x.id === alvo.id); el.largura = +clamp((el.largura ?? 0.45) * f, 0.1, 1).toFixed(3); }
  else if (alvo.tipo === "elemento") { const el = P.elementos.find((x) => x.id === alvo.id); el.escala = +clamp((el.escala || 1) * f, 0.4, 2.5).toFixed(3); }
  else if (alvo.tipo === "legenda") P.legenda.tamanho = Math.round(clamp(P.legenda.tamanho * f, 30, 140));
  else P.logo.tamanho = +clamp(P.logo.tamanho * f, 0.05, 0.6).toFixed(3);
  sincronizarPaineis(); montarProps(); salvar(); mostrarSelecaoPrevia(alvo);
}, { passive: false });

/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Camadas de vídeo/imagem por cima do vídeo principal (picture-in-picture e B-roll).
   Vídeo: tocado por <video> na prévia e montado pelo FFmpeg na exportação.
   Imagem, borda e sombra: desenhadas na camada (iguais na prévia e no MP4). */
"use strict";

NOMES.midia = "Vídeo/imagem por cima";
ANIM_PADRAO.midia = "nenhuma";

function caixaMidia(el, Hb) {
  if (el.telaCheia) return { cx: 540, cy: Hb / 2, w: 1080, h: Hb, forma: "retangulo" };
  const w = clamp(el.largura ?? 0.45, 0.1, 1) * 1080, asp = el.forma === "circulo" ? 1 : el.aspecto || 9 / 16;
  return { cx: (el.x ?? 0.5) * 1080, cy: (el.y ?? 0.3) * Hb, w, h: w / asp, forma: el.forma || "arredondado" };
}
// animação de entrada no tempo final (igual à expressão do FFmpeg)
function animMidia(el, t, Hb, c) {
  const T0 = srcParaSaida(el.ini), T1 = srcParaSaida(el.fim), tau = srcParaSaida(t);
  const e = Math.pow(1 - clamp((tau - T0) / 0.35), 2);
  return {
    dx: el.entrada === "lado" ? -(1080 + c.w) * e : 0, dy: el.entrada === "subir" ? Hb * 0.25 * e : 0,
    alfa: Math.min(clamp((tau - T0) / 0.2), clamp((T1 - tau) / 0.2)),
  };
}
function formaPath(x, c, a, b) {
  const l = a - c.w / 2, tp = b - c.h / 2;
  x.beginPath();
  if (c.forma === "circulo") x.arc(a, b, Math.min(c.w, c.h) / 2, 0, Math.PI * 2);
  else if (c.forma === "arredondado") { const r = Math.min(c.w, c.h) * 0.08; x.moveTo(l + r, tp); x.arcTo(l + c.w, tp, l + c.w, tp + c.h, r); x.arcTo(l + c.w, tp + c.h, l, tp + c.h, r); x.arcTo(l, tp + c.h, l, tp, r); x.arcTo(l, tp, l + c.w, tp, r); x.closePath(); }
  else x.rect(l, tp, c.w, c.h);
}
DESENHO.midia = function (x, el, t, Hb) {
  const c = caixaMidia(el, Hb), an = animMidia(el, t, Hb, c);
  if (an.alfa <= 0) return;
  const a = c.cx + an.dx, b = c.cy + an.dy;
  x.save(); x.globalAlpha *= an.alfa;
  // sombra só por fora da forma (o vídeo fica por baixo da camada)
  if (el.sombra !== false && !el.telaCheia) {
    x.save(); x.shadowColor = "rgba(0,0,0,.55)"; x.shadowBlur = 50; x.shadowOffsetY = 18; x.fillStyle = "#000";
    formaPath(x, c, a, b); x.fill(); x.restore();
  }
  // abre um "buraco" na camada para o vídeo aparecer (e apaga a sombra de dentro)
  if (el.sombra !== false || el.tipoMidia === "video") { x.save(); x.globalCompositeOperation = "destination-out"; x.globalAlpha = 1; formaPath(x, c, a, b); x.fill(); x.restore(); }
  if (el.tipoMidia === "imagem" && el.arquivo) {
    const im = imagem(`/midia/${P.id}/${el.arquivo}`);
    if (im) {
      x.save(); formaPath(x, c, a, b); x.clip();
      const esc = Math.max(c.w / im.naturalWidth, c.h / im.naturalHeight), iw = im.naturalWidth * esc, ih = im.naturalHeight * esc;
      x.drawImage(im, a - iw / 2, b - ih / 2, iw, ih); x.restore();
    }
  }
  const bd = Number(el.borda || 0);
  if (bd > 0 && !el.telaCheia) { x.lineWidth = bd * 2; x.strokeStyle = el.corBorda || "#fff"; x.save(); formaPath(x, c, a, b); x.clip(); formaPath(x, c, a, b); x.stroke(); x.restore(); }
  x.restore();
};

// ---------------------------------------------------------------- prévia dos vídeos
const videosCamada = {};
function sincronizarCamadasVideo(t) {
  const caixa = $("camadasVideo"), Hb = 1080 * P.altura / P.largura, vivos = new Set();
  for (const el of P.elementos) {
    if (el.tipo !== "midia" || el.tipoMidia !== "video" || !el.arquivo) continue;
    vivos.add(el.id);
    let v = videosCamada[el.id];
    if (!v || v.dataset.arq !== el.arquivo) {
      if (v) v.remove();
      v = videosCamada[el.id] = document.createElement("video");
      v.dataset.arq = el.arquivo; v.src = `/midia/${P.id}/${el.arquivo}`; v.playsInline = true; v.preload = "auto"; v.muted = true;
      caixa.appendChild(v);
    }
    const ativo = t >= el.ini && t < el.fim && !corteEm(t);
    if (!ativo || exportando) { v.style.display = "none"; if (!v.paused) v.pause(); continue; }
    const c = caixaMidia(el, Hb), an = animMidia(el, t, Hb, c);
    Object.assign(v.style, {
      display: "block", left: ((c.cx - c.w / 2 + an.dx) / 1080) * 100 + "%", top: ((c.cy - c.h / 2 + an.dy) / Hb) * 100 + "%",
      width: (c.w / 1080) * 100 + "%", height: (c.h / Hb) * 100 + "%", opacity: an.alfa,
      borderRadius: c.forma === "circulo" ? "50%" : c.forma === "arredondado" ? Math.min(c.w, c.h) * 0.08 / c.w * 100 + "% / " + Math.min(c.w, c.h) * 0.08 / c.h * 100 + "%" : "0",
    });
    const alvo = (el.inicioMidia || 0) + (srcParaSaida(t) - srcParaSaida(el.ini));
    if (Math.abs(v.currentTime - alvo) > (video.paused ? 0.04 : 0.3)) v.currentTime = Math.max(0, alvo);
    v.muted = !(el.volume > 0); v.volume = clamp(el.volume || 0);
    if (!video.paused && v.paused) v.play().catch(() => {});
    if (video.paused && !v.paused) v.pause();
  }
  for (const [id, v] of Object.entries(videosCamada)) if (!vivos.has(id)) { v.remove(); delete videosCamada[id]; }
}

// ---------------------------------------------------------------- exportação
function camadasVideoExport() {
  const k = P.largura / 1080, Hb = 1080 * P.altura / P.largura, out = [];
  for (const el of P.elementos) {
    if (el.tipo !== "midia" || el.tipoMidia !== "video" || !el.arquivo) continue;
    const T0 = srcParaSaida(el.ini), D = srcParaSaida(el.fim) - T0;
    if (D < 0.1) continue;
    const c = caixaMidia(el, Hb);
    out.push({ arquivo: el.arquivo, S: el.inicioMidia || 0, T0: +T0.toFixed(3), D: +D.toFixed(3), x: Math.round((c.cx - c.w / 2) * k), y: Math.round((c.cy - c.h / 2) * k),
      w: Math.round(c.w * k), h: Math.round(c.h * k), forma: c.forma, anim: el.entrada || "", volume: el.volume || 0 });
  }
  return out;
}

// ---------------------------------------------------------------- adicionar
$("arquivoCamada").addEventListener("change", async (e) => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f || !P) return;
  abrirModal("Enviando arquivo…", "Vídeos de iPhone são convertidos automaticamente."); barraModal(40);
  try {
    const r = await api("/api/midia/" + P.id, f, { headers: { "X-Nome": encodeURIComponent(f.name) } });
    fecharModal();
    let aspecto = 9 / 16;
    if (r.tipo === "video" && r.largura && r.altura) aspecto = r.largura / r.altura;
    if (r.tipo === "imagem") { const im = new Image(); im.src = `/midia/${P.id}/${r.nome}`; await im.decode().catch(() => {}); if (im.naturalWidth) aspecto = im.naturalWidth / im.naturalHeight; }
    marcar(true);
    const t = video.currentTime, dur = r.tipo === "video" ? Math.min(6, r.duracao || 4) : 4;
    const el = criar("midia", t, Math.min(P.duracao, t + dur), { arquivo: r.nome, tipoMidia: r.tipo, aspecto, nomeArquivo: f.name, duracaoMidia: r.duracao || 0 });
    if (alvoTrocaMidia) { const velho = P.elementos.find((x) => x.id === alvoTrocaMidia); if (velho) Object.assign(velho, { arquivo: r.nome, tipoMidia: r.tipo, aspecto, nomeArquivo: f.name, duracaoMidia: r.duracao || 0 }); sel = { tipo: "elemento", id: alvoTrocaMidia }; }
    else { P.elementos.push(el); sel = { tipo: "elemento", id: el.id }; }
    alvoTrocaMidia = null;
    desenharElementos(); montarProps(); salvar();
    status("Camada adicionada. Arraste na prévia para mover e use a roda do mouse para o tamanho.");
  } catch (err) { textoModal("Erro ao enviar: " + err.message); }
});
let alvoTrocaMidia = null;
function escolherCamada(trocarId) { alvoTrocaMidia = trocarId || null; $("arquivoCamada").click(); }

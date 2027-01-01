/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Cortes na mão (marcar início/fim) e lista de legendas para editar/apagar. */
"use strict";

let marcaIn = null, marcaOut = null;
function atualizarMarcas() {
  const m = $("marcaIO");
  if (marcaIn !== null && marcaOut !== null && marcaOut > marcaIn) {
    Object.assign(m.style, { left: marcaIn * pxSeg + "px", width: (marcaOut - marcaIn) * pxSeg + "px" }); m.hidden = false;
  } else if (marcaIn !== null) { Object.assign(m.style, { left: marcaIn * pxSeg + "px", width: "2px" }); m.hidden = false; }
  else m.hidden = true;
  $("btnCortarMarca").disabled = !(marcaIn !== null && marcaOut !== null && marcaOut - marcaIn > 0.05);
  $("infoMarca").textContent = marcaIn === null ? "Leve a agulha até o ponto e marque o início (I) e o fim (O). Depois corte (X)."
    : marcaOut === null || marcaOut <= marcaIn ? `Início marcado em ${fmt(marcaIn)}. Agora marque o fim (O).`
    : `Trecho marcado: ${fmt(marcaIn)} até ${fmt(marcaOut)} (${(marcaOut - marcaIn).toFixed(1)}s). Aperte X ou o botão para cortar.`;
}
function marcarInicio() { if (!P) return; marcaIn = video.currentTime; if (marcaOut !== null && marcaOut <= marcaIn) marcaOut = null; atualizarMarcas(); }
function marcarFim() { if (!P) return; marcaOut = video.currentTime; if (marcaIn === null || marcaIn >= marcaOut) marcaIn = Math.max(0, marcaOut - 1); atualizarMarcas(); }
function cortarMarcado() {
  if (!P) return;
  if (selPalavras.size > 1) { cortarPalavrasSel(); return; }
  if (marcaIn === null || marcaOut === null || marcaOut - marcaIn < 0.05) return status("Marque o início (I) e o fim (O) primeiro.");
  cortarIntervalo(marcaIn, marcaOut); marcaIn = marcaOut = null; atualizarMarcas();
}
function cortarPalavrasSel() {
  const idx = [...selPalavras].sort((a, b) => a - b), ini = P.palavras[idx[0]].s - 0.03, fim = P.palavras[idx[idx.length - 1]].e + 0.03;
  selPalavras.clear(); cortarIntervalo(ini, fim, `${idx.length} palavras cortadas do vídeo.`);
}
$("btnMarcaIn").addEventListener("click", marcarInicio);
$("btnMarcaOut").addEventListener("click", marcarFim);
$("btnCortarMarca").addEventListener("click", cortarMarcado);
$("btnCortarInicio").addEventListener("click", () => { if (P && video.currentTime > 0.05) cortarIntervalo(0, video.currentTime, `Cortado o começo até ${fmt(video.currentTime)}.`); });
$("btnCortarFim").addEventListener("click", () => { if (P && video.currentTime < P.duracao - 0.05) cortarIntervalo(video.currentTime, P.duracao, `Cortado de ${fmt(video.currentTime)} até o fim.`); });

// ---------------------------------------------------------------- legendas: editar e apagar
function blocosTodos() {  // mesmos blocos da legenda, mas contando também as palavras escondidas
  const L = P.legenda, out = []; let atual = [];
  P.palavras.forEach((p, i) => {
    const prox = P.palavras[i + 1];
    atual.push(i);
    if (atual.length >= L.palavras || !prox || prox.s - p.e > 0.5 || /[.!?;:]$/.test(p.w)) { out.push(atual); atual = []; }
  });
  return out;
}
function montarListaLegendas() {
  const box = $("listaLegendas");
  if (box.hidden || !P) return;
  if (!P.palavras.length) { box.innerHTML = '<p class="dica">Transcreva o vídeo primeiro.</p>'; return; }
  const cs = cortesMesclados();
  box.innerHTML = blocosTodos().map((ids, k) => {
    const ws = ids.map((i) => P.palavras[i]), oculta = ws.every((w) => w.oculta), cortada = cs.some((c) => ws[0].s >= c.ini - 0.01 && ws[ws.length - 1].e <= c.fim + 0.01);
    if (cortada) return "";
    return `<div class="item-leg${oculta ? " oculta" : ""}" data-b="${k}"><span title="Ir para este trecho">${fmt(ws[0].s)}</span>
      <input type="text" value="${esc(ws.map((w) => w.w).join(" "))}"><button title="${oculta ? "Mostrar de novo" : "Apagar esta legenda"}">${oculta ? "↺" : "🗑"}</button></div>`;
  }).join("") || '<p class="dica">Nenhuma legenda.</p>';
  const blocos = blocosTodos();
  box.querySelectorAll(".item-leg").forEach((d) => {
    const ids = blocos[Number(d.dataset.b)];
    d.querySelector("span").onclick = () => (video.currentTime = P.palavras[ids[0]].s + 0.05);
    d.querySelector("button").onclick = () => {
      marcar(true); const esconder = !ids.every((i) => P.palavras[i].oculta);
      ids.forEach((i) => (P.palavras[i].oculta = esconder));
      desenharPalavras(); montarListaLegendas(); salvar();
    };
    d.querySelector("input").onchange = (e) => editarBloco(ids, e.target.value);
  });
}
function editarBloco(ids, texto) {
  const novas = texto.trim().split(/\s+/).filter(Boolean);
  marcar(true);
  if (!novas.length) { ids.forEach((i) => (P.palavras[i].oculta = true)); }
  else if (novas.length === ids.length) ids.forEach((i, k) => (P.palavras[i].w = novas[k]));
  else {
    const s = P.palavras[ids[0]].s, e = P.palavras[ids[ids.length - 1]].e, passo = (e - s) / novas.length;
    const subst = novas.map((w, k) => ({ w, s: +(s + k * passo).toFixed(2), e: +(s + (k + 1) * passo - 0.02).toFixed(2) }));
    P.palavras.splice(ids[0], ids.length, ...subst);
  }
  desenharPalavras(); montarListaLegendas(); salvar(); status("Legenda alterada.");
}
function esconderLegendaAtual() {
  const t = video.currentTime, b = blocosCache().find((b) => t >= b.ini && t < b.fim);
  if (!b) return status("Não tem legenda neste ponto do vídeo.");
  marcar(true); b.ws.forEach((w) => (w.oculta = true)); desenharPalavras(); montarListaLegendas(); salvar();
  status("Legenda apagada. Para trazer de volta, use 📝 Editar ou apagar legendas.");
}
$("btnListaLeg").addEventListener("click", () => { const b = $("listaLegendas"); b.hidden = !b.hidden; montarListaLegendas(); });

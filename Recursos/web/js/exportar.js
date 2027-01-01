/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Exportação: desenha as camadas no tempo do vídeo FINAL (já com cortes) e manda o FFmpeg montar o MP4 */
"use strict";
let exportando = false;

// momentos (no tempo original) em que a camada muda
function mudancasOriginais() {
  const T = new Set([0]), D = P.duracao, add = (t) => { if (t >= 0 && t < D) T.add(Math.round(t * 1000) / 1000); };
  const faixa = (a, b, fps) => { for (let t = a; t < b; t += 1 / fps) add(t); add(b); };
  if (P.legenda.ativa) mudancasLegenda(add, faixa);
  for (const el of P.elementos) {
    add(el.ini); add(el.fim);
    faixa(el.ini, el.ini + duracaoEntrada(el), 30);
    faixa(el.fim - 0.25, el.fim, 30);
    if (CONTINUO[el.tipo]) faixa(el.ini, el.fim, CONTINUO[el.tipo]);
    if (el.tipo === "midia") { faixa(el.ini, el.ini + 0.4, 30); faixa(el.fim - 0.25, el.fim, 30); }
    if (el.tipo === "icone") faixa(el.ini, el.fim, 8); // ícone pulsando
    if (el.tipo === "dividida" && el.movimento === false) { /* imagem parada */ }
  }
  return [...T].sort((a, b) => a - b);
}

// converte para o tempo final: [{tau, src}]
function quadrosFinais() {
  const c = segsCache(), mud = mudancasOriginais(), out = [];
  c.segs.forEach((s, i) => {
    const o = c.offs[i];
    out.push({ tau: o, src: s.a });
    for (const t of mud) if (t > s.a && t < s.b) out.push({ tau: o + (t - s.a), src: t });
  });
  out.sort((a, b) => a.tau - b.tau);
  return out.filter((q, i) => i === 0 || q.tau - out[i - 1].tau >= 1 / 60);
}

$("btnExportar").addEventListener("click", async () => {
  if (!P) return;
  video.pause();
  abrirModal("Exportando vídeo…", "Preparando…");
  exportando = true;
  try {
    await document.fonts.ready; await esperarImagens();
    const segs = segsCache().segs;
    if (!segs.length) throw new Error("O vídeo ficou vazio depois dos cortes.");
    const qs = quadrosFinais(), N = qs.length, total = duracaoFinal();
    const c = document.createElement("canvas"); c.width = P.largura; c.height = P.altura;
    const x = c.getContext("2d");
    await api("/api/camadas-limpar/" + P.id, {});
    const envios = new Set();
    for (let i = 0; i < N; i++) {
      x.clearRect(0, 0, c.width, c.height);
      desenharCamada(x, qs[i].src + 0.0005, c.width, c.height);
      const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
      const p = fetch(`/api/camada/${P.id}/${i}`, { method: "POST", body: blob }).then((r) => { if (!r.ok) throw new Error("falha ao enviar camada"); });
      envios.add(p); p.then(() => envios.delete(p), () => {});
      if (envios.size >= 6) await Promise.race(envios);
      if (i % 5 === 0) { barraModal((i / N) * 40); textoModal(`Desenhando legendas e cards… ${i + 1}/${N}`); }
    }
    await Promise.all(envios);
    const duracoes = qs.map((q, i) => (i + 1 < N ? qs[i + 1].tau : total) - q.tau);
    textoModal("Preparando a cor…");
    const p = paramsDe(P.cor), ex = extrasCor(), usaLut = precisaLUT(p);
    if (usaLut) await api("/api/cor-final/" + P.id, new Blob([textoCube(gerarLUT(33))]));
    await api("/api/exportar/" + P.id, {
      segmentos: segs.map(({ a, b, zoom, fx, fy, flash, g, div, fyDiv }) => ({ a, b, zoom, fx, fy, flash, g, div, fyDiv })),
      juncoes: juncoes().map((j) => ({ tipo: j.tipo, d: j.d })),
      cor: { lut: !!usaLut, nitidez: ex.nitidez, granulado: ex.granulado },
      camadasVideo: camadasVideoExport(),
      sfx: eventosCache(),
      duracoes, audio: P.audio, musica: P.musica, qualidade: "alta",
    });
    textoModal("Montando o MP4 no iPhone…");
    await new Promise((ok, falha) => {
      const tm = setInterval(async () => {
        const s = (await api("/api/status/" + P.id)).export;
        barraModal(40 + s.progresso * 0.6);
        if (s.estado === "erro") { clearInterval(tm); falha(new Error(s.erro)); }
        else if (s.estado === "pronto") { clearInterval(tm); ok(); }
        else textoModal(`Montando o MP4 no iPhone… ${s.progresso}%`);
      }, 600);
    });
    barraModal(100);
    $("modalTitulo").textContent = "Vídeo pronto! 🎉";
    textoModal(`Duração final: ${fmt(total)}. Toque em “Salvar no iPhone” para guardar no app Fotos ou compartilhar.`);
    const a = $("modalBaixar"); a.href = "/api/baixar/" + P.id + "?t=" + Date.now(); a.hidden = false;
  } catch (err) { textoModal("Erro na exportação: " + err.message); }
  exportando = false;
});

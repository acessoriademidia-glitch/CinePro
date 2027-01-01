/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Abrir vídeo, prévia (pulando cortes, com zoom, flash e música) e atalhos */
"use strict";

const camada = $("camada"), ctxPrev = camada.getContext("2d"), tela = $("tela");
let palavraAtual = -1;

// ---------------------------------------------------------------- abrir
$("arquivo").addEventListener("change", (e) => e.target.files[0] && enviarVideo(e.target.files[0]));
["dragenter", "dragover"].forEach((ev) => tela.addEventListener(ev, (e) => { e.preventDefault(); tela.classList.add("arrastando"); }));
["dragleave", "drop"].forEach((ev) => tela.addEventListener(ev, (e) => { e.preventDefault(); tela.classList.remove("arrastando"); }));
tela.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f && f.type.startsWith("video")) enviarVideo(f); });

async function enviarVideo(arquivo) {
  abrirModal("Enviando vídeo…", "Copiando o vídeo para o editor. Vídeos de iPhone são convertidos automaticamente.");
  barraModal(30);
  try {
    const r = await api("/api/upload", arquivo, { headers: { "X-Nome": encodeURIComponent(arquivo.name) } });
    fecharModal();
    P = novoProjeto(r.id, arquivo.name, r.duracao);
    try { P.logo.ativo = (await api("/api/logo-info")).existe; } catch (e) { /* sem logo */ }
    historico = []; futuro = []; botoesHistorico();
    await carregarProjeto();
    salvar();
    listarRecentes();
    if ($("autoTranscrever").checked) {
      await transcrever();
      if (P.palavras.length) status(`${P.palavras.length} palavras transcritas e legenda criada. Próximo passo: ✂ Cortar automaticamente.`);
    } else status("Vídeo carregado. Agora clique em Transcrever.");
  } catch (err) { textoModal("Erro ao enviar: " + err.message); }
}

async function abrirProjeto(id) {
  const d = await api("/api/projeto/" + id);
  if (!d.id) return;
  P = migrar(d);
  historico = []; futuro = []; botoesHistorico();
  await carregarProjeto();
  status(P.palavras.length ? "Projeto aberto." : "Projeto aberto. Falta transcrever.");
}

async function carregarProjeto() {
  $("vazio").hidden = true;
  $("nomeProjeto").textContent = P.nome;
  ["btnTranscrever", "btnSugerir", "btnExportar", "btnCortar", "btnZoom"].forEach((b) => ($(b).disabled = false));
  sel = null;
  video.src = "/media/" + P.id;
  await new Promise((ok) => { video.onloadedmetadata = ok; video.onerror = ok; });
  if (video.videoWidth) { P.largura = video.videoWidth; P.altura = video.videoHeight; }
  if (video.duration && isFinite(video.duration)) P.duracao = video.duration;
  tela.style.aspectRatio = P.largura + " / " + P.altura;
  const k = Math.min(1, 720 / P.largura);
  camada.width = Math.round(P.largura * k); camada.height = Math.round(P.altura * k);
  pxSeg = clamp(($("rolagem").clientWidth - 40) / P.duracao, 10, 400);
  $("zoom").value = pxSeg;
  await carregarLutUsuario(); corChave = "";
  sincronizarPaineis(); carregarMusica();
  desenharLinhaTempo(); montarProps();
  carregarOnda(); carregarMiniaturas();
}
function atualizarTudo() {
  if (!P) return;
  sincronizarPaineis(); desenharLinhaTempo(); montarProps(); montarListaLegendas(); salvar();
}

async function listarRecentes() {
  try {
    const lista = await api("/api/projetos");
    $("recentes").innerHTML = '<option value="">Recentes…</option>' + lista.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join("");
  } catch (e) { /* sem projetos */ }
}
$("recentes").addEventListener("change", (e) => e.target.value && abrirProjeto(e.target.value));

// ---------------------------------------------------------------- player
$("btnPlay").addEventListener("click", tocarPausar);
function tocarPausar() {
  if (!P) return;
  if (video.paused) {
    const c = corteEm(video.currentTime); if (c) video.currentTime = Math.min(c.fim, P.duracao - 0.05);
    if (video.currentTime >= P.duracao - 0.05) video.currentTime = trechosMantidos()[0]?.a || 0;
    video.play();
  } else video.pause();
}
video.addEventListener("play", () => { $("btnPlay").textContent = "❚❚"; sincronizarMusica(true); carregarSons(); });
video.addEventListener("pause", () => { $("btnPlay").textContent = "▶"; sincronizarMusica(); });
video.addEventListener("seeked", () => sincronizarMusica(true));

document.addEventListener("keydown", (e) => {
  const digitando = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !digitando) { e.preventDefault(); e.shiftKey ? refazer() : desfazer(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !digitando) { e.preventDefault(); refazer(); return; }
  if (digitando || !P) return;
  if (e.code === "Space") { e.preventDefault(); tocarPausar(); }
  if (e.key === "Delete" || e.key === "Backspace") {
    if (selCorte) restaurarCorte(selCorte.ids);
    else if (selPalavras.size > 1) { marcar(true); selPalavras.forEach((i) => (P.palavras[i].oculta = true)); selPalavras.clear(); desenharPalavras(); montarListaLegendas(); salvar(); status("Palavras tiradas da legenda (continuam no vídeo)."); }
    else if (sel && sel.tipo === "legenda") esconderLegendaAtual();
    else excluirSelecionado();
  }
  if (e.key === "i" || e.key === "I") marcarInicio();
  if (e.key === "o" || e.key === "O") marcarFim();
  if (e.key === "x" || e.key === "X") cortarMarcado();
  if (e.key === "Escape") { selCorte = null; selPalavras.clear(); marcaIn = marcaOut = null; atualizarMarcas(); desenharCortes(); desenharPalavras(); }
  if (e.key === "ArrowLeft") video.currentTime = Math.max(0, video.currentTime - (e.shiftKey ? 1 : 0.1));
  if (e.key === "ArrowRight") video.currentTime = Math.min(P.duracao, video.currentTime + (e.shiftKey ? 1 : 0.1));
});
$("btnDesfazer").addEventListener("click", desfazer);
$("btnRefazer").addEventListener("click", refazer);

function quadro() {
  if (P && !exportando) {
    let t = video.currentTime;
    // pula os trechos cortados durante o play
    if (!video.paused) {
      const c = corteEm(t);
      if (c) { if (c.fim >= P.duracao - 0.05) { video.pause(); } else { video.currentTime = c.fim; t = c.fim; } }
    }
    // zoom, transições e flash da prévia
    const s = segmentoEm(t), z = s ? s.zoom : 1, tau = srcParaSaida(t), q = $("quadro");
    const ef = efeitoPrevia(tau);
    q.style.transformOrigin = s ? `${s.fx * 100}% ${s.fy * 100}%` : "50% 35%";
    q.style.transform = (ef.transform || "") + (z > 1.001 ? ` scale(${z})` : "");
    q.style.filter = ef.filter || ""; q.style.opacity = ef.opacity ?? 1; q.style.clipPath = ef.clip || "";
    const dv = P.elementos.find((e) => e.tipo === "dividida" && t >= e.ini && t < e.fim);
    q.style.top = dv ? topoVideoDividido(dv) * 100 + "%" : "0";
    const pos = dv ? `50% ${(dv.fy ?? 0.35) * 100}%` : "50% 50%";
    if (video.style.objectPosition !== pos) { video.style.objectPosition = pos; $("corGL").style.objectPosition = pos; }
    $("flash").style.opacity = s && s.flash ? clamp(1 - (t - s.a) / 0.18) : 0;
    atualizarCor(); desenharCorGL(); sincronizarCamadasVideo(t);
    const vol = clamp((P.audio.volumeOriginal ?? 100) / 100); if (Math.abs(video.volume - vol) > 0.01) video.volume = vol;
    sonsDaPrevia(tau, !video.paused);
    tela.style.opacity = corteEm(t) && video.paused ? 0.45 : 1;

    ctxPrev.clearRect(0, 0, camada.width, camada.height);
    desenharCamada(ctxPrev, t, camada.width, camada.height);
    $("tempo").textContent = fmt(srcParaSaida(t)) + " / " + fmt(duracaoFinal());
    $("agulha").style.left = t * pxSeg + "px";
    const rol = $("rolagem");
    if (!video.paused && (t * pxSeg > rol.scrollLeft + rol.clientWidth - 60 || t * pxSeg < rol.scrollLeft)) rol.scrollLeft = t * pxSeg - 80;
    const i = P.palavras.findIndex((p) => t >= p.s && t < p.e);
    if (i !== palavraAtual) {
      const tr = $("trilhaPalavras");
      if (palavraAtual >= 0 && tr.children[palavraAtual]) tr.children[palavraAtual].classList.remove("atual");
      if (i >= 0 && tr.children[i]) tr.children[i].classList.add("atual");
      palavraAtual = i;
    }
    if (!video.paused) sincronizarMusica();
  }
  requestAnimationFrame(quadro);
}
requestAnimationFrame(quadro);

// prévia simplificada das transições (no MP4 elas saem completas, com as duas cenas misturadas)
let cacheJun = { chave: "", j: [] };
function efeitoPrevia(tau) {
  const chave = segsCache().chave + P.transicao.efeito + P.transicao.duracao;
  if (cacheJun.chave !== chave) cacheJun = { chave, j: juncoes() };
  const j = cacheJun.j.find((j) => j.tipo && Math.abs(tau - j.t) < j.d / 2);
  if (!j) return {};
  const p = clamp((tau - (j.t - j.d / 2)) / j.d), pico = Math.sin(Math.PI * p), saindo = p < 0.5, u = saindo ? p / 0.5 : (p - 0.5) / 0.5;
  switch (j.efeito) {
    case "dissolver": return { opacity: 1 - 0.7 * pico };
    case "deslizar": return { transform: `translateX(${saindo ? -u * 60 : (1 - u) * 60}%)` };
    case "subir": return { transform: `translateY(${saindo ? -u * 60 : (1 - u) * 60}%)` };
    case "chicote": return { transform: `translateX(${saindo ? -u * 40 : (1 - u) * 40}%)`, filter: `blur(${(14 * pico).toFixed(1)}px)` };
    case "zoom": return { transform: `scale(${(1 + 0.6 * pico).toFixed(3)})`, filter: `blur(${(6 * pico).toFixed(1)}px)` };
    case "circulo": return saindo ? {} : { clip: `circle(${(u * 75).toFixed(1)}% at 50% 50%)` };
    case "pixelizar": return { filter: `blur(${(10 * pico).toFixed(1)}px)` };
    default: return { opacity: 1 - 0.6 * pico };
  }
}

// ---------------------------------------------------------------- início
(async () => {
  ["400 40px \"Instrument Serif\"", "italic 400 40px \"Instrument Serif\""].forEach((f) => document.fonts.load(f).catch(() => {}));
  listarRecentes(); carregarConfigIA(); montarProps(); mostrarLogoMini();
  try {
    const s = await api("/api/saude");
    if (!s.whisper || !s.ffmpeg) status("⚠ Falta instalar " + [!s.whisper && "Whisper", !s.ffmpeg && "FFmpeg"].filter(Boolean).join(" e ") + ". Rode o instalar.bat.");
  } catch (e) { status("Servidor não respondeu. Abra pelo iniciar.bat."); }
})();

// ---------------------------------------------------------------- layout "vídeo na lateral"
function aplicarLayout(lado) {
  document.body.classList.toggle("lado", lado);
  $("btnLayout").classList.toggle("ativo", lado);
  $("btnLayout").textContent = lado ? "▣ Layout clássico" : "▥ Vídeo na lateral";
  try { localStorage.setItem("cinepro_layout", lado ? "lado" : "classico"); } catch (e) { /* sem armazenamento */ }
  setTimeout(() => { if (P) desenharLinhaTempo(); }, 50);
}
$("btnLayout").addEventListener("click", () => aplicarLayout(!document.body.classList.contains("lado")));
{ let pref = null; try { pref = localStorage.getItem("cinepro_layout"); } catch (e) { /* padrão */ } aplicarLayout(pref !== "classico"); }

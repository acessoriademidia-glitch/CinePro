/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Linha do tempo: régua, miniaturas, onda do áudio, cortes, palavras, cards e zooms */
"use strict";

let picos = null;
let mini = { total: 0, passo: 1, imgs: [] };

$("zoom").addEventListener("input", (e) => { pxSeg = Number(e.target.value); desenharLinhaTempo(); });
window.addEventListener("resize", () => desenharLinhaTempo());

function desenharLinhaTempo() {
  if (!P) return;
  const larg = Math.max($("rolagem").clientWidth, P.duracao * pxSeg + 40);
  $("conteudo").style.width = larg + "px";
  desenharRegua(larg); desenharMiniaturas(); desenharOnda(); desenharCortes(); desenharPalavras(); desenharElementos(); desenharZooms();
  if (typeof atualizarMarcas === "function") atualizarMarcas();
}
function prepararCanvas(c, larg) {
  const dpr = window.devicePixelRatio || 1;
  c.style.width = larg + "px"; c.width = Math.min(32000, larg * dpr); c.height = c.clientHeight * dpr;
  const x = c.getContext("2d"); x.setTransform(c.width / larg, 0, 0, dpr, 0, 0); return x;
}
function largura() { return parseFloat($("conteudo").style.width) || $("rolagem").clientWidth; }

function desenharRegua(larg) {
  const x = prepararCanvas($("regua"), larg);
  x.fillStyle = "#8b90a6"; x.strokeStyle = "#3a4058"; x.font = "10px Segoe UI, sans-serif";
  const passo = pxSeg >= 120 ? 0.5 : pxSeg >= 50 ? 1 : pxSeg >= 25 ? 2 : pxSeg >= 12 ? 5 : 10;
  for (let t = 0; t <= P.duracao; t += passo) {
    const px = t * pxSeg, inteiro = Math.abs(t - Math.round(t)) < 1e-6;
    x.beginPath(); x.moveTo(px + 0.5, inteiro ? 10 : 15); x.lineTo(px + 0.5, 22); x.stroke();
    if (inteiro) x.fillText(fmt(t).replace(/\.0$/, ""), px + 3, 10);
  }
}

// ---------------------------------------------------------------- miniaturas
async function carregarMiniaturas() {
  mini = { total: 0, passo: 1, imgs: [] };
  for (let i = 0; i < 120 && P; i++) {
    const st = await api("/api/miniaturas/" + P.id).catch(() => null);
    if (st && st.estado === "pronto") { mini = { total: st.total, passo: st.passo, imgs: [] }; desenharMiniaturas(); return; }
    await new Promise((r) => setTimeout(r, 1000));
  }
}
let timerMini = null;
function desenharMiniaturas() {
  if (!P) return;
  const c = $("miniaturas"), x = prepararCanvas(c, largura()), h = 48, tw = Math.max(16, Math.round(h * P.largura / P.altura));
  x.fillStyle = "#0b0d16"; x.fillRect(0, 0, largura(), h);
  if (!mini.total) { x.fillStyle = "#8b90a6"; x.font = "11px Segoe UI"; x.fillText("Gerando miniaturas…", 8, 28); return; }
  for (let px = 0; px < P.duracao * pxSeg; px += tw) {
    const n = Math.min(mini.total, Math.floor((px / pxSeg) / mini.passo) + 1);
    let img = mini.imgs[n];
    if (!img) {
      img = mini.imgs[n] = new Image();
      img.onload = () => { clearTimeout(timerMini); timerMini = setTimeout(desenharMiniaturas, 120); };
      img.src = `/miniatura/${P.id}/${n}`;
    }
    if (img.complete && img.naturalWidth) x.drawImage(img, px, 0, tw, h);
  }
}

// ---------------------------------------------------------------- onda
async function carregarOnda() {
  picos = null;
  try {
    const buf = await (await fetch("/media/" + P.id)).arrayBuffer();
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const audio = await ac.decodeAudioData(buf);
    const dados = audio.getChannelData(0), passo = Math.floor(audio.sampleRate / 100);
    picos = new Float32Array(Math.ceil(dados.length / passo));
    for (let i = 0; i < picos.length; i++) {
      let m = 0;
      for (let j = i * passo, f = Math.min(dados.length, j + passo); j < f; j += 4) m = Math.max(m, Math.abs(dados[j]));
      picos[i] = m;
    }
    ac.close();
  } catch (e) { picos = new Float32Array(0); }
  desenharOnda();
}
function desenharOnda() {
  if (!P) return;
  const c = $("onda"), x = prepararCanvas(c, largura()), h = 50, meio = h / 2;
  x.fillStyle = "#0f1220"; x.fillRect(0, 0, largura(), h);
  if (!picos) { x.fillStyle = "#8b90a6"; x.font = "11px Segoe UI"; x.fillText("Carregando áudio…", 8, meio + 4); return; }
  x.fillStyle = "#4ade80";
  for (let px = 0; px < P.duracao * pxSeg; px++) {
    const a = Math.floor((px / pxSeg) * 100), b = Math.floor(((px + 1) / pxSeg) * 100);
    let m = 0; for (let i = a; i <= b && i < picos.length; i++) m = Math.max(m, picos[i]);
    const alt = Math.max(1, m * (h - 6));
    x.fillRect(px, meio - alt / 2, 1, alt);
  }
}

// ---------------------------------------------------------------- cortes
let selCorte = null; // { ini, fim, ids }
function desenharCortes() {
  const tr = $("trilhaCortes"); tr.innerHTML = "";
  for (const c of cortesMesclados()) {
    const d = document.createElement("div"), ehSel = selCorte && Math.abs(selCorte.ini - c.ini) < 0.01 && Math.abs(selCorte.fim - c.fim) < 0.01;
    d.className = "corte" + (ehSel ? " sel" : ""); d.style.left = c.ini * pxSeg + "px"; d.style.width = Math.max(2, (c.fim - c.ini) * pxSeg) + "px";
    d.title = `Corte (${c.motivo}) ${fmt(c.ini)}–${fmt(c.fim)} · arraste as bordas para ajustar · Delete ou duplo clique devolve o trecho`;
    d.innerHTML = ((c.fim - c.ini) * pxSeg > 40 ? `<span>✂ ${esc(c.motivo)}</span>` : "") + '<div class="borda e"></div><div class="borda d"></div>';
    d.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      const borda = e.target.classList.contains("borda") ? (e.target.classList.contains("e") ? "ini" : "fim") : null;
      selCorte = { ini: c.ini, fim: c.fim, ids: c.ids };
      if (!borda) { desenharCortes(); status(`Corte de ${fmt(c.ini)} a ${fmt(c.fim)} selecionado. Delete devolve o trecho; arraste as bordas para ajustar.`); return; }
      d.setPointerCapture(e.pointerId);
      const x0 = e.clientX, v0 = c[borda]; let novo = { ini: c.ini, fim: c.fim }, moveu = false;
      d.onpointermove = (ev) => {
        const dt = (ev.clientX - x0) / pxSeg; if (!moveu && Math.abs(ev.clientX - x0) > 2) { moveu = true; marcar(true); }
        novo[borda] = clamp(v0 + dt, borda === "ini" ? 0 : novo.ini + 0.05, borda === "fim" ? P.duracao : novo.fim - 0.05);
        d.style.left = novo.ini * pxSeg + "px"; d.style.width = (novo.fim - novo.ini) * pxSeg + "px";
        video.currentTime = novo[borda];
      };
      d.onpointerup = () => {
        d.onpointermove = d.onpointerup = null;
        if (!moveu) return;
        P.cortes = P.cortes.filter((x) => !c.ids.includes(x.id));
        const id = uid(); P.cortes.push({ id, ini: +novo.ini.toFixed(3), fim: +novo.fim.toFixed(3), motivo: "manual" });
        selCorte = { ...novo, ids: [id] };
        depoisDeCortar(`Corte ajustado: ${fmt(novo.ini)} a ${fmt(novo.fim)}.`);
      };
    });
    d.addEventListener("dblclick", (e) => { e.stopPropagation(); restaurarCorte(c.ids); });
    tr.appendChild(d);
  }
}
function restaurarCorte(ids) {
  marcar(true); P.cortes = P.cortes.filter((x) => !ids.includes(x.id)); selCorte = null;
  depoisDeCortar("Trecho devolvido ao vídeo.");
}
function cortarIntervalo(ini, fim, msg) {
  ini = clamp(Math.min(ini, fim), 0, P.duracao); fim = clamp(Math.max(ini, fim), 0, P.duracao);
  if (fim - ini < 0.05) return;
  marcar(true); P.cortes.push({ id: uid(), ini: +ini.toFixed(3), fim: +fim.toFixed(3), motivo: "manual" });
  depoisDeCortar(msg || `Cortado de ${fmt(ini)} a ${fmt(fim)}. Clique no corte e aperte Delete para desfazer.`);
}
function depoisDeCortar(msg) {
  desenharCortes(); desenharPalavras(); infoCortes(); salvar();
  if (msg) status(msg);
}
function infoCortes() {
  if (!P) return;
  const n = cortesMesclados().length, D = P.duracao, F = duracaoFinal();
  $("infoCortes").textContent = n ? `${n} cortes · o vídeo foi de ${fmt(D)} para ${fmt(F)} (−${fmt(D - F)}).` : "Os trechos cortados ficam em vermelho na linha do tempo.";
  $("btnRestaurar").disabled = !P.cortes.length;
  $("tempoFinal").textContent = n ? `· vídeo final ${fmt(F)}` : "";
}

// clicar/arrastar na régua, miniaturas ou onda: muda o tempo. Com Shift: cria um corte.
["regua", "miniaturas", "onda"].forEach((id) => $(id).addEventListener("pointerdown", (e) => {
  if (!P) return;
  const c = e.currentTarget; c.setPointerCapture(e.pointerId);
  const tempoDe = (ev) => clamp((ev.clientX - $("conteudo").getBoundingClientRect().left) / pxSeg, 0, P.duracao);
  if (e.shiftKey && id !== "regua") {
    const t0 = tempoDe(e), selc = $("selecaoCorte"); selc.hidden = false;
    const mostrar = (ev) => { const t1 = tempoDe(ev); selc.style.left = Math.min(t0, t1) * pxSeg + "px"; selc.style.width = Math.abs(t1 - t0) * pxSeg + "px"; };
    mostrar(e);
    c.onpointermove = mostrar;
    c.onpointerup = (ev) => {
      c.onpointermove = c.onpointerup = null; selc.hidden = true;
      const t1 = tempoDe(ev), ini = Math.min(t0, t1), fim = Math.max(t0, t1);
      if (fim - ini > 0.05) { marcar(true); P.cortes.push({ id: uid(), ini: +ini.toFixed(3), fim: +fim.toFixed(3), motivo: "manual" }); depoisDeCortar("Trecho cortado. Clique nele para desfazer."); }
    };
    return;
  }
  const ir = (ev) => { video.currentTime = tempoDe(ev); };
  ir(e); c.onpointermove = ir; c.onpointerup = () => (c.onpointermove = null);
}));

// ---------------------------------------------------------------- palavras
const selPalavras = new Set(); let ultimaPalavraSel = null;
function desenharPalavras() {
  const tr = $("trilhaPalavras"); tr.innerHTML = ""; palavraAtual = -1;
  if (!P.palavras.length) { tr.innerHTML = '<span class="dica" style="position:absolute;left:8px;top:6px">As palavras aparecem aqui depois da transcrição. Clique duas vezes numa palavra para corrigir.</span>'; return; }
  const cs = cortesMesclados(), cortada = (p) => cs.some((c) => p.s >= c.ini - 0.01 && p.e <= c.fim + 0.01);
  const frag = document.createDocumentFragment();
  P.palavras.forEach((p, i) => {
    const d = document.createElement("div");
    d.className = "palavra" + (cortada(p) ? " cortada" : "") + (p.oculta ? " oculta" : "") + (selPalavras.has(i) ? " selw" : "");
    d.textContent = p.w; d.title = "Clique: ir até a palavra · Shift+clique: selecionar várias · Duplo clique: corrigir";
    d.style.left = p.s * pxSeg + "px"; d.style.width = Math.max(4, (p.e - p.s) * pxSeg - 1) + "px";
    d.onclick = (e) => {
      if (e.shiftKey) {
        const ult = ultimaPalavraSel ?? i; selPalavras.clear();
        for (let k = Math.min(ult, i); k <= Math.max(ult, i); k++) selPalavras.add(k);
        desenharPalavras(); status(`${selPalavras.size} palavras selecionadas. X = cortar do vídeo · Delete = tirar da legenda.`); return;
      }
      selPalavras.clear(); ultimaPalavraSel = i; selPalavras.add(i); desenharPalavras(); video.currentTime = p.s;
    };
    d.ondblclick = () => {
      const novo = prompt("Corrigir palavra (deixe vazio para apagar):", p.w);
      if (novo === null) return;
      marcar(true);
      if (novo.trim()) p.w = novo.trim(); else P.palavras.splice(i, 1);
      desenharPalavras(); salvar();
    };
    frag.appendChild(d);
  });
  tr.appendChild(frag);
}

// ---------------------------------------------------------------- blocos (cards e zooms)
const resumo = (el) => String(el.nomeArquivo || el.titulo || el.linha1 || el.texto || el.numero || el.palavra || el.esquerda || (el.itens || "").split("\n")[0] || "").replace(/\*/g, "").slice(0, 40);
function desenharElementos() {
  if (!P) return;
  const tr = $("trilhaElementos"); tr.innerHTML = "";
  const ord = [...P.elementos].sort((a, b) => a.ini - b.ini), faixas = [];
  for (const el of ord) {
    let f = faixas.findIndex((fim) => fim <= el.ini + 1e-3);
    if (f < 0) { f = faixas.length; faixas.push(0); }
    faixas[f] = el.fim;
    const d = bloco(el, "elemento", NOMES[el.tipo] + " · " + resumo(el), el.tipo);
    d.style.top = 6 + f * 34 + "px";
    tr.appendChild(d);
  }
  tr.style.height = Math.max(110, 12 + faixas.length * 34) + "px";
}
function desenharZooms() {
  const tr = $("trilhaZooms"); tr.querySelectorAll(".bloco").forEach((b) => b.remove());
  for (const z of P.zooms) { const d = bloco(z, "zoom", "🔍 " + Math.round(z.nivel * 100) + "%", "zoom"); d.style.top = "4px"; tr.appendChild(d); }
}
function bloco(obj, tipoSel, texto, classe) {
  const d = document.createElement("div");
  d.className = "bloco " + classe + (sel && sel.id === obj.id ? " sel" : "");
  d.style.left = obj.ini * pxSeg + "px"; d.style.width = Math.max(10, (obj.fim - obj.ini) * pxSeg) + "px";
  d.textContent = texto;
  d.addEventListener("pointerdown", (e) => arrastar(e, obj, d, tipoSel));
  return d;
}
function arrastar(e, el, d, tipoSel) {
  e.preventDefault(); d.setPointerCapture(e.pointerId);
  const r = d.getBoundingClientRect(), x0 = e.clientX, ini0 = el.ini, fim0 = el.fim;
  const modo = e.clientX - r.left < 8 ? "ini" : r.right - e.clientX < 8 ? "fim" : "mover";
  let moveu = false;
  if (!sel || sel.id !== el.id) {
    sel = { tipo: tipoSel, id: el.id }; montarProps();
    document.querySelectorAll(".bloco.sel").forEach((b) => b.classList.remove("sel")); d.classList.add("sel");
    trocarAba("visual");
  }
  const mover = (ev) => {
    const dt = (ev.clientX - x0) / pxSeg;
    if (!moveu && Math.abs(ev.clientX - x0) > 2) { moveu = true; marcar(true); }
    if (!moveu) return;
    if (modo === "mover") { const dur = fim0 - ini0; el.ini = clamp(ini0 + dt, 0, P.duracao - dur); el.fim = el.ini + dur; }
    if (modo === "ini") el.ini = clamp(ini0 + dt, 0, el.fim - 0.2);
    if (modo === "fim") el.fim = clamp(fim0 + dt, el.ini + 0.2, P.duracao);
    el.ini = +el.ini.toFixed(2); el.fim = +el.fim.toFixed(2);
    d.style.left = el.ini * pxSeg + "px"; d.style.width = (el.fim - el.ini) * pxSeg + "px";
    if (modo !== "fim") video.currentTime = el.ini + 0.35;
  };
  const soltar = () => {
    d.removeEventListener("pointermove", mover); d.removeEventListener("pointerup", soltar);
    if (moveu) { el.auto = false; desenharElementos(); desenharZooms(); montarProps(); salvar(); } else video.currentTime = el.ini + 0.35;
  };
  d.addEventListener("pointermove", mover); d.addEventListener("pointerup", soltar);
}

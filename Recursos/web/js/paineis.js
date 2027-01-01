/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Painéis laterais: Fase 1 Corte, Fase 2 Visual, Fase 3 Áudio */
"use strict";

// ---------------------------------------------------------------- abas
function trocarAba(nome) {
  document.querySelectorAll(".abas button").forEach((b) => b.classList.toggle("ativa", b.dataset.aba === nome));
  document.querySelectorAll(".painel").forEach((p) => (p.hidden = p.dataset.painel !== nome));
  if (nome === "cor") desenharMiniFiltros();
  if (nome === "visual") desenharMiniModelos();
}
document.querySelectorAll(".abas button").forEach((b) => b.addEventListener("click", () => trocarAba(b.dataset.aba)));

// sliders mostram o valor ao lado
function atualizarSaidas() {
  document.querySelectorAll(".props input[type=range]").forEach((r) => {
    if (r.nextElementSibling && r.nextElementSibling.tagName === "OUTPUT") r.nextElementSibling.textContent = r.value;
  });
}
document.addEventListener("input", (e) => {
  const r = e.target;
  if (r.type === "range" && r.nextElementSibling && r.nextElementSibling.tagName === "OUTPUT") r.nextElementSibling.textContent = r.value;
});

// liga um controle a um caminho do projeto, ex.: "legenda.cor"
function ligar(id, caminho, depois) {
  const inp = $(id);
  inp.addEventListener("input", () => {
    if (!P) return;
    marcar();
    const [a, b] = caminho.split(".");
    const v = inp.type === "checkbox" ? inp.checked : inp.type === "range" ? Number(inp.value) : inp.value;
    if (b) P[a][b] = v; else P[a] = v;
    if (depois) depois();
    salvar();
  });
}
$("legEstilo").innerHTML = ESTILOS_LEG.map(([v, n]) => `<option value="${v}">${n}</option>`).join("");
$("legAnimacao").innerHTML = ANIMS_LEG.map(([v, n]) => `<option value="${v}">${n}</option>`).join("");
$("gradeModelos").innerHTML = MODELOS_LEG.map((m) => `<button data-modelo-leg="${m.id}"><canvas></canvas><span>${m.nome}</span></button>`).join("");
document.querySelectorAll("[data-modelo-leg]").forEach((b) => b.addEventListener("click", () => {
  if (!P) return; marcar(true);
  const m = MODELOS_LEG.find((x) => x.id === b.dataset.modeloLeg), { id, nome, ...resto } = m;
  Object.assign(P.legenda, { enfase: false, ...resto, modelo: id, ativa: true });
  sincronizarPaineis(); salvar(); status(`Modelo de legenda "${nome}" aplicado.`);
}));
const CONTROLES = [
  ["legAtiva", "legenda.ativa"], ["legEstilo", "legenda.estilo"], ["legAnimacao", "legenda.animacao"], ["legEnfase", "legenda.enfase"],
  ["temaCards", "tema"], ["legCorTexto", "legenda.corTexto"], ["legCorContorno", "legenda.corContorno"], ["legCorCaixa", "legenda.corCaixa"], ["logoAtivo", "logo.ativo"], ["logoTamanho", "logo.tamanho"], ["logoOpacidade", "logo.opacidade"], ["legFonte", "legenda.fonte"], ["legPalavras", "legenda.palavras"],
  ["legTamanho", "legenda.tamanho"], ["legPosY", "legenda.posY"], ["legMaiusculas", "legenda.maiusculas"], ["legCor", "legenda.cor"],
  ["corMarca", "corMarca"], ["tEfeito", "transicao.efeito"], ["tDuracao", "transicao.duracao"], ["tZoomAlt", "transicao.zoomAlt"],
  ["tNivel", "transicao.nivel"], ["tFy", "transicao.fy"],
  ["sAtivo", "sfx.ativo"], ["sVolume", "sfx.volume"], ["sTransicoes", "sfx.transicoes"], ["sCards", "sfx.cards"], ["sDigitacao", "sfx.digitacao"],
  ["aVolume", "audio.volumeOriginal"], ["aLimpar", "audio.limpar"], ["aForca", "audio.forca"], ["aNormalizar", "audio.normalizar"],
  ["mAtiva", "musica.ativa"], ["mVolume", "musica.volume"], ["mDucking", "musica.ducking"], ["mFade", "musica.fade"],
];
CONTROLES.forEach(([id, c]) => ligar(id, c, () => { if (c.startsWith("transicao")) infoCortes(); if (c.startsWith("musica")) sincronizarMusica(true); }));
function sincronizarPaineis() {
  for (const [id, c] of CONTROLES) {
    const [a, b] = c.split("."), v = b ? P[a][b] : P[a], inp = $(id);
    if (inp.type === "checkbox") inp.checked = !!v; else if (inp.type === "color" && !v) inp.value = P.corMarca; else inp.value = v;
  }
  $("nomeMusica").textContent = P.musica.nome ? "♪ " + P.musica.nome : "Nenhuma música.";
  document.querySelectorAll("[data-modelo-leg]").forEach((b) => b.classList.toggle("ativo", b.dataset.modeloLeg === P.legenda.modelo));
  sincronizarCor(); atualizarSaidas(); infoCortes();
}
atualizarSaidas();

// ---------------------------------------------------------------- Fase 1: transcrição e cortes
$("btnTranscrever").addEventListener("click", () => {
  if (P.palavras.length && !confirm("Transcrever de novo? As palavras corrigidas serão substituídas.")) return;
  transcrever();
});
async function transcrever() {
  await api("/api/transcrever/" + P.id, { modelo: $("modelo").value, idioma: "pt" });
  abrirModal("Transcrevendo…", "A transcrição é feita no próprio iPhone.");
  await new Promise((ok) => {
    const t = setInterval(async () => {
      const s = (await api("/api/status/" + P.id)).transcricao;
      barraModal(s.progresso);
      if (s.estado === "erro") { clearInterval(t); textoModal("Erro: " + s.erro); ok(); }
      else if (s.estado === "pronto") {
        clearInterval(t); fecharModal(); marcar(true);
        P.palavras = s.palavras;
        desenharLinhaTempo(); salvar();
        status(`${P.palavras.length} palavras transcritas. A legenda já está no vídeo. Agora clique em ✂ Cortar automaticamente.`);
        ok();
      } else textoModal(s.estado === "instalando whisper" ? "Instalando o Whisper no seu PC (só na primeira vez, leva alguns minutos)…"
        : s.estado === "carregando modelo" ? "Carregando o modelo de IA (na primeira vez ele baixa uns 500 MB)…" : `Transcrevendo… ${s.progresso}%`);
    }, 700);
  });
}
$("btnCortar").addEventListener("click", () => {
  const n = cortarAutomatico();
  depoisDeCortar(`${n} trechos cortados. Dê play para conferir; clique num corte vermelho para desfazer.`);
});
$("btnRestaurar").addEventListener("click", () => { marcar(true); P.cortes = []; depoisDeCortar("Todos os cortes foram desfeitos."); });
$("btnZoom").addEventListener("click", () => {
  if (!P) return;
  marcar(true);
  const t = video.currentTime, z = { id: uid(), ini: +t.toFixed(2), fim: +Math.min(P.duracao, t + 2).toFixed(2), nivel: 1.3, fx: 0.5, fy: P.transicao.fy };
  P.zooms.push(z); sel = { tipo: "zoom", id: z.id };
  desenharZooms(); montarProps(); salvar();
});

// ---------------------------------------------------------------- Fase 2: cards
function criar(tipo, ini, fim, extra = {}) {
  const base = {
    lista: { numero: "1", titulo: "Principais motivos", destaque: "", icone: "", posY: 0.6 },
    texto: { texto: "Escreva aqui e use *asteriscos* para destacar", posY: 0.6 },
    icone: { icone: "onda", titulo: "Cancelamento de ruído", texto: "pelo *cancelamento*", posY: 0.62 },
    onda: { texto: "*perfeitamente* sem chiado", icone: "usuario", posY: 0.62 },
    comparacao: { esquerda: "Gravar sem roteiro", direita: "Roteiro em *3 tópicos*", posY: 0.6 },
    gancho: { texto: "Ninguém te conta *isso*" },
    numero: { numero: "11", rotulo: "minutos por dia", posY: 0.45 },
    progresso: { texto: "Como eu *ando* pro lado", posY: 0.62 },
    final: { titulo: "Comenta", palavra: "EDITOR", subtitulo: "que eu te mando o link no direct" },
    titulo: { linha1: "Design *bonito*", linha2: "não resolve isso", posY: 0.3 },
    selo: { acima: "Na maioria dos casos, o *problema* é", texto: "Conversão", posY: 0.35 },
    checklist: { titulo: "Se sua *página* não deixa claro:", itens: "o que você vende\npra quem é\npor que comprar", icone: "x", url: "seusite.com.br", posY: 0.5 },
    passos: { itens: "Visitante *entra,*\nNão *entende,*\nSai sem *comprar*", posY: 0.45 },
    cronometro: { texto: "Isso acontece em *segundos,*", subtexto: "antes mesmo de ler *sua oferta.*", posY: 0.7 },
    grafico: { texto: "Tráfego sem *estratégia*", valores: "35,48,60,72,90", posY: 0.5 },
    navegador: { url: "seusite.com.br", titulo: "Sem *clareza*", botao: "Quero agora", posY: 0.5 },
    equacao: { linha1: "Sem *clareza*", linha2: "sem *venda*", simbolo: "=", posY: 0.45 },
    dividida: { imagem: "", altura: 0.5, fy: 0.35, movimento: true },
    midia: { arquivo: "", tipoMidia: "video", x: 0.5, y: 0.3, largura: 0.45, forma: "arredondado", borda: 6, corBorda: "#ffffff", sombra: true, volume: 0, inicioMidia: 0, entrada: "subir", telaCheia: false },
  }[tipo] || {};
  return { id: uid(), tipo, ini: +Number(ini).toFixed(2), fim: +Number(fim).toFixed(2), anim: "", ...base, ...extra };
}
let imagemPara = null; // id do elemento "tela dividida" esperando imagem
$("arquivoImagem").addEventListener("change", async (e) => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f || !P || !imagemPara) return;
  status("Enviando imagem…");
  const r = await api("/api/midia/" + P.id, f, { headers: { "X-Nome": encodeURIComponent(f.name) } });
  const el = P.elementos.find((x) => x.id === imagemPara); if (!el) return;
  marcar(true); el.imagem = r.nome; montarProps(); salvar(); status("Imagem da tela dividida aplicada.");
});
function escolherImagem(id) { imagemPara = id; $("arquivoImagem").click(); }
document.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => {
  if (!P) return alert("Abra um vídeo primeiro.");
  marcar(true);
  const tipo = b.dataset.add, t = video.currentTime;
  if (tipo === "midia") { escolherCamada(); return; }
  if (tipo === "dividida") {
    const el = criar(tipo, t, Math.min(P.duracao, t + 5)); P.elementos.push(el); sel = { tipo: "elemento", id: el.id };
    desenharElementos(); montarProps(); salvar(); escolherImagem(el.id); return;
  }
  const el = tipo === "final" ? criar(tipo, Math.max(0, P.duracao - 4), P.duracao) : criar(tipo, t, Math.min(P.duracao, t + 3));
  P.elementos.push(el); sel = { tipo: "elemento", id: el.id };
  desenharElementos(); montarProps(); salvar();
}));

const OPC_ICONES = Object.keys(ICONES);
const CAMPOS = {
  lista: [["numero", "Número (deixe vazio para usar ícone)"], ["icone", "Ícone", "icone"], ["titulo", "Título"], ["destaque", "Palavra em destaque (itálico)"], ["posY", "Altura", "pos"]],
  texto: [["texto", "Texto (*palavra* = destaque)", "area"], ["posY", "Altura", "pos"]],
  icone: [["icone", "Ícone", "icone"], ["titulo", "Título"], ["texto", "Texto (*palavra* = destaque)", "area"], ["posY", "Altura", "pos"]],
  onda: [["texto", "Texto (*palavra* = destaque)", "area"], ["icone", "Ícone da esquerda", "icone"], ["posY", "Altura", "pos"]],
  comparacao: [["esquerda", "Lado errado ✗", "area"], ["direita", "Lado certo ✓", "area"], ["posY", "Altura", "pos"]],
  gancho: [["texto", "Manchete (*palavra* = destaque)", "area"]],
  numero: [["numero", "Número"], ["rotulo", "Legenda do número"], ["posY", "Altura", "pos"]],
  progresso: [["texto", "Texto (*palavra* = destaque)", "area"], ["posY", "Altura", "pos"]],
  final: [["titulo", "Chamada"], ["palavra", "Palavra para comentar"], ["subtitulo", "Texto de apoio", "area"]],
  titulo: [["linha1", "Linha 1 (*palavra* = itálico)"], ["linha2", "Linha 2"], ["posY", "Altura", "pos"]],
  selo: [["acima", "Texto acima"], ["texto", "Palavra do selo"], ["posY", "Altura", "pos"]],
  checklist: [["titulo", "Título (opcional)"], ["itens", "Itens (um por linha)", "area"], ["icone", "Marcador", "xcheck"], ["url", "Endereço (vazio = sem barra de site)"], ["posY", "Altura", "pos"]],
  passos: [["itens", "Passos (um por linha)", "area"], ["posY", "Altura", "pos"]],
  cronometro: [["texto", "Texto (*palavra* = destaque)"], ["subtexto", "Texto menor"], ["posY", "Altura", "pos"]],
  grafico: [["texto", "Título"], ["valores", "Valores das barras (ex.: 30,45,60,90)"], ["posY", "Altura", "pos"]],
  navegador: [["url", "Endereço do site"], ["titulo", "Título (*palavra* = itálico)"], ["botao", "Texto do botão"], ["posY", "Altura", "pos"]],
  equacao: [["linha1", "Linha de cima"], ["simbolo", "Símbolo do meio"], ["linha2", "Linha de baixo"], ["posY", "Altura", "pos"]],
  midia: [["arquivo", "", "trocarMidia"], ["telaCheia", "Tela cheia (cobre o vídeo todo)", "bool"], ["largura", "Tamanho", "tam"], ["forma", "Formato", "forma"],
    ["borda", "Borda", "borda"], ["corBorda", "Cor da borda", "cor"], ["sombra", "Sombra", "bool"], ["volume", "Volume do vídeo (0 = mudo)", "vol"],
    ["inicioMidia", "Começar o clipe em (segundos)", "num"], ["entrada", "Entrada", "entradaMidia"]],
  dividida: [["imagem", "Imagem de cima", "imagem"], ["altura", "Altura da imagem", "fracao"], ["fy", "Posição do rosto (embaixo)", "fracao"], ["movimento", "Zoom lento na imagem", "bool"]],
};
function montarProps() {
  const painel = $("painelProps");
  if (!P || !sel) { painel.innerHTML = '<h3>Propriedades</h3><p class="dica">Clique num bloco da linha do tempo ou num card na prévia para editar.</p>'; return; }
  if (sel.tipo === "legenda") { painel.innerHTML = '<h3>Legenda selecionada</h3><p class="dica">Arraste na prévia para mover. Roda do mouse = tamanho. Os estilos ficam logo abaixo.</p>'; return; }
  if (sel.tipo === "logo") { painel.innerHTML = '<h3>Logo selecionada</h3><p class="dica">Arraste na prévia para mover. Roda do mouse = tamanho. Opacidade e cantos ficam na seção Logomarca.</p>'; return; }
  if (sel.tipo === "zoom") return montarPropsZoom(painel);
  const el = P.elementos.find((e) => e.id === sel.id);
  if (!el) { sel = null; return montarProps(); }
  let h = `<h3>${NOMES[el.tipo]}</h3>`;
  for (const [k, rot, tipo] of CAMPOS[el.tipo]) {
    const v = el[k] ?? "";
    if (tipo === "imagem") h += `<button class="btn largo" id="btnTrocarImagem">🖼 ${v ? "Trocar imagem" : "Escolher imagem"}</button>`;
    else if (tipo === "trocarMidia") h += `<p class="dica">${el.tipoMidia === "video" ? "🎞" : "🖼"} ${esc(el.nomeArquivo || "")}</p><button class="btn largo" id="btnTrocarMidia">Trocar arquivo</button>`;
    else if (tipo === "tam") h += `<label>${rot} <input type="range" data-k="${k}" min="0.1" max="1" step="0.01" value="${v}"><output>${v}</output></label>`;
    else if (tipo === "vol") { if (el.tipoMidia === "video") h += `<label>${rot} <input type="range" data-k="${k}" min="0" max="1" step="0.05" value="${v}"><output>${v}</output></label>`; }
    else if (tipo === "borda") h += `<label>${rot} <input type="range" data-k="${k}" min="0" max="24" step="1" value="${v}"><output>${v}</output></label>`;
    else if (tipo === "num") { if (el.tipoMidia === "video") h += `<label>${rot}<input type="number" data-k="${k}" min="0" step="0.1" value="${v}"></label>`; }
    else if (tipo === "cor") h += `<label>${rot}<input type="color" data-k="${k}" value="${v || "#ffffff"}"></label>`;
    else if (tipo === "forma") h += `<label>${rot}<select data-k="${k}">${[["retangulo", "Retângulo"], ["arredondado", "Cantos arredondados"], ["circulo", "Círculo"]].map(([a, n]) => `<option value="${a}" ${v === a ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
    else if (tipo === "entradaMidia") h += `<label>${rot}<select data-k="${k}">${[["", "Aparecer suave"], ["subir", "Subir"], ["lado", "Entrar pelo lado"]].map(([a, n]) => `<option value="${a}" ${(v || "") === a ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
    else if (tipo === "fracao") h += `<label>${rot} <input type="range" data-k="${k}" min="0.2" max="0.8" step="0.01" value="${v}"><output>${v}</output></label>`;
    else if (tipo === "bool") h += `<label class="linha"><input type="checkbox" data-k="${k}" ${v !== false ? "checked" : ""}> ${rot}</label>`;
    else if (tipo === "xcheck") h += `<label>${rot}<select data-k="${k}"><option value="x" ${v === "x" ? "selected" : ""}>✗ vermelho</option><option value="check" ${v === "check" ? "selected" : ""}>✓ verde</option></select></label>`;
    else if (tipo === "area") h += `<label>${rot}<textarea data-k="${k}">${esc(v)}</textarea></label>`;
    else if (tipo === "pos") h += `<label>${rot} <input type="range" data-k="${k}" min="0.08" max="0.92" step="0.01" value="${v}"><output>${v}</output></label>`;
    else if (tipo === "icone") h += `<label>${rot}<select data-k="${k}">${el.tipo === "lista" ? '<option value="">(nenhum)</option>' : ""}${OPC_ICONES.map((i) => `<option ${i === v ? "selected" : ""}>${i}</option>`).join("")}</select></label>`;
    else h += `<label>${rot}<input type="text" data-k="${k}" value="${esc(v)}"></label>`;
  }
  const opc = (k, lista) => lista.map(([v, n]) => `<option value="${v}" ${(el[k] || "") === v ? "selected" : ""}>${n}</option>`).join("");
  if (!["dividida", "midia"].includes(el.tipo)) {
    h += `<h3>Cores deste elemento</h3><div class="cores3">
      <label>Destaque<input type="color" data-k="corAcento" value="${el.corAcento || P.corMarca}"></label>
      <label>Texto<input type="color" data-k="corTexto" value="${el.corTexto || (["claro"].includes(el.tema || P.tema) && !["titulo", "equacao", "cronometro", "gancho", "final", "selo"].includes(el.tipo) ? "#141414" : "#ffffff")}"></label>
      <label>Card<input type="color" data-k="corCard" value="${el.corCard || ((el.tema || P.tema) === "vidro" ? "#1c1c20" : "#ffffff")}"></label></div>
      <button class="btn sec largo" id="btnCoresPadrao">Usar as cores padrão</button>`;
  }
  if (!["final", "dividida", "midia"].includes(el.tipo)) {
    h += `<label>Tamanho <input type="range" data-k="escala" min="0.4" max="2.5" step="0.01" value="${el.escala || 1}"><output>${el.escala || 1}</output></label>`;
    h += `<div class="dupla"><label>Entrada<select data-k="anim">${opc("anim", [["", "Padrão"], ["subir", "Subir"], ["pop", "Pop"], ["elastico", "Elástico"], ["lado", "Deslizar do lado"], ["zoom", "Zoom"], ["blur", "Desfoque"], ["girar", "Girar"], ["mascara", "Revelar de baixo"], ["nenhuma", "Só aparecer"]])}</select></label>
      <label>Saída<select data-k="saida">${opc("saida", [["", "Sumir"], ["reverso", "Animação ao contrário"]])}</select></label></div>`;
    h += `<div class="dupla"><label>Fundo<select data-k="fundo">${opc("fundo", [["", "Nenhum (sobre o vídeo)"], ["escurecer", "Escurecer o vídeo"], ["tela", "Tela cheia com brilho"]])}</select></label>
      <label>Tema<select data-k="tema">${opc("tema", [["", "Igual aos outros"], ["claro", "Claro"], ["vidro", "Vidro escuro"], ["marca", "Cor da marca"]])}</select></label></div>`;
    h += `<button class="btn sec largo" id="btnCentralizar">Voltar para a posição original</button>`;
  } else if (el.tipo === "dividida") h += `<button class="btn sec largo" id="btnVideoInteiro">Usar no vídeo inteiro</button>`;
  h += camposTempo(el);
  painel.innerHTML = h;
  ligarCampos(painel, el, () => desenharElementos());
  if ($("btnTrocarImagem")) $("btnTrocarImagem").onclick = () => escolherImagem(el.id);
  if ($("btnTrocarMidia")) $("btnTrocarMidia").onclick = () => escolherCamada(el.id);
  if ($("btnCoresPadrao")) $("btnCoresPadrao").onclick = () => { marcar(true); delete el.corAcento; delete el.corTexto; delete el.corCard; montarProps(); salvar(); };
  if ($("btnCentralizar")) $("btnCentralizar").onclick = () => { marcar(true); el.dx = 0; el.dy = 0; el.escala = 1; montarProps(); salvar(); };
  if ($("btnVideoInteiro")) $("btnVideoInteiro").onclick = () => { marcar(true); el.ini = 0; el.fim = +P.duracao.toFixed(2); montarProps(); desenharElementos(); salvar(); };
}
function camposTempo(o) {
  return `<div class="dupla"><label>Início (s)<input type="number" data-k="ini" step="0.05" value="${o.ini}"></label>
    <label>Fim (s)<input type="number" data-k="fim" step="0.05" value="${o.fim}"></label></div>
    <div class="botoes"><button class="btn" id="btnIrPara">Ir para</button><button class="btn" id="btnDuplicar">Duplicar</button>
    <button class="btn perigo" id="btnExcluir">Excluir</button></div>`;
}
function ligarCampos(painel, o, redesenhar) {
  painel.querySelectorAll("[data-k]").forEach((inp) => inp.addEventListener("input", () => {
    marcar();
    const k = inp.dataset.k;
    o[k] = inp.type === "checkbox" ? inp.checked : ["ini", "fim", "posY", "nivel", "fx", "fy", "escala", "altura", "largura", "borda", "volume", "inicioMidia"].includes(k) ? Number(inp.value) : inp.value;
    if (k === "ini" || k === "fim") { o.ini = clamp(o.ini, 0, P.duracao); o.fim = clamp(o.fim, o.ini + 0.2, P.duracao); }
    o.auto = false; redesenhar(); salvar();
  }));
  $("btnIrPara").onclick = () => { video.currentTime = o.ini + 0.35; };
  $("btnDuplicar").onclick = () => {
    marcar(true);
    const lista = sel.tipo === "zoom" ? P.zooms : P.elementos, d = o.fim - o.ini;
    const c = { ...o, id: uid(), ini: Math.min(P.duracao - 0.5, o.fim), auto: false };
    c.fim = Math.min(P.duracao, c.ini + d); lista.push(c); sel = { tipo: sel.tipo, id: c.id };
    desenharElementos(); desenharZooms(); montarProps(); salvar();
  };
  $("btnExcluir").onclick = excluirSelecionado;
}
function montarPropsZoom(painel) {
  const z = P.zooms.find((z) => z.id === sel.id);
  if (!z) { sel = null; return montarProps(); }
  trocarAba("visual");
  painel.innerHTML = `<h3>Zoom no rosto</h3>
    <label>Quanto aproxima <input type="range" data-k="nivel" min="1.05" max="1.8" step="0.01" value="${z.nivel}"><output>${z.nivel}</output></label>
    <label>Posição horizontal <input type="range" data-k="fx" min="0" max="1" step="0.05" value="${z.fx}"><output>${z.fx}</output></label>
    <label>Posição vertical <input type="range" data-k="fy" min="0" max="1" step="0.05" value="${z.fy}"><output>${z.fy}</output></label>
    ${camposTempo(z)}`;
  ligarCampos(painel, z, () => desenharZooms());
}
function excluirSelecionado() {
  if (!P || !sel) return;
  marcar(true);
  P.elementos = P.elementos.filter((e) => e.id !== sel.id); P.zooms = P.zooms.filter((z) => z.id !== sel.id); sel = null;
  desenharElementos(); desenharZooms(); montarProps(); salvar();
}

// ---------------------------------------------------------------- sugestão automática de cards
const ORDINAIS = { primeiro: 1, primeira: 1, segundo: 2, segunda: 2, terceiro: 3, terceira: 3, quarto: 4, quarta: 4,
  quinto: 5, quinta: 5, sexto: 6, sexta: 6, setimo: 7, "sétimo": 7, "sétima": 7, oitavo: 8, nono: 9, decimo: 10, "décimo": 10 };
const PALAVRAS_ICONE = [[/(audio|áudio|som|ruído|ruido|voz|microfone)/, "mic"], [/(tempo|hora|minuto|rápido|rapido)/, "relogio"],
  [/(dinheiro|reais|vender|venda|lucro|grana)/, "dinheiro"], [/(crescer|cresc|seguidores|alcance|resultado)/, "grafico"],
  [/(ideia|dica|segredo)/, "lampada"], [/(erro|cuidado|nunca|evite)/, "alerta"], [/(vídeo|video|gravar|câmera|camera)/, "camera"],
  [/(meta|objetivo|foco)/, "alvo"], [/(amor|gostar|ama)/, "coracao"]];
function iconePara(texto) { const t = texto.toLowerCase(); for (const [re, ic] of PALAVRAS_ICONE) if (re.test(t)) return ic; return ""; }
function destacarMaior(ws) {
  let mi = 0; ws.forEach((x, i) => { if (limpa(x.w).length > limpa(ws[mi].w).length) mi = i; });
  return ws.map((x, i) => (i === mi ? "*" + x.w.replace(/[.,!?;:]+$/, "") + "*" : x.w)).join(" ");
}
function sugerirCards() {
  if (!P.palavras.length) { alert("Transcreva o vídeo primeiro."); return 0; }
  marcar(true);
  P.elementos = P.elementos.filter((e) => !e.auto);
  const cs = cortesMesclados(), noCorte = (t) => cs.some((c) => t >= c.ini && t < c.fim);
  const fs = frases().filter((f) => !f.every((w) => noCorte(w.s))), novos = [], D = P.duracao;
  const livre = (a, b) => novos.every((e) => b <= e.ini || a >= e.fim);
  if (fs[0]) {
    const ws = fs[0].slice(0, 6);
    while (ws.length > 3 && limpa(ws[ws.length - 1].w).length <= 3) ws.pop();
    novos.push(criar("gancho", 0, clamp(ws[ws.length - 1].e + 0.3, 2.5, 4.5), { texto: destacarMaior(ws).replace(/[.,]$/, ""), auto: true }));
  }
  fs.forEach((f) => {
    const k = f.slice(0, 3).findIndex((x) => ORDINAIS[limpa(x.w)]);
    if (k < 0 || noCorte(f[k].s)) return;
    const n = ORDINAIS[limpa(f[k].w)], resto = f.slice(k + 1).filter((x) => !/^(é|e|lugar)$/i.test(limpa(x.w)));
    if (!resto.length) return;
    const titulo = textoDe(resto.slice(0, 7)).replace(/^[,\s]+/, "").replace(/[.,!?]$/, "");
    const ini = f[k].s, fim = clamp(f[f.length - 1].e + 0.4, ini + 2, ini + 5);
    novos.push(criar("lista", ini, fim, { numero: String(n), titulo: maiuscula(titulo), auto: true }));
  });
  const cards = novos.filter((e) => e.tipo === "lista").sort((a, b) => a.ini - b.ini);
  cards.forEach((c, i) => { if (cards[i + 1] && c.fim > cards[i + 1].ini) c.fim = +(cards[i + 1].ini - 0.02).toFixed(2); });
  // números fortes
  let nums = 0;
  P.palavras.forEach((p, i) => {
    const w = limpa(p.w);
    if (nums >= 3 || noCorte(p.s) || !/^\d+%?$/.test(w) || Number(w.replace("%", "")) < 2) return;
    const ini = p.s, fim = Math.min(D, ini + 2.2);
    if (!livre(ini, fim)) return;
    const rot = P.palavras.slice(i + 1, i + 4).map((x) => x.w).join(" ").replace(/[.,!?]$/, "");
    novos.push(criar("numero", ini, fim, { numero: w, rotulo: rot, auto: true })); nums++;
  });
  // cards com ícone em frases com palavras-chave (até 2)
  let ics = 0;
  fs.forEach((f) => {
    if (ics >= 2 || f.length < 4) return;
    const txt = textoDe(f), ic = iconePara(txt), ini = f[0].s, fim = Math.min(D, f[f.length - 1].e + 0.3);
    if (!ic || !livre(ini, fim) || fim - ini < 1.2) return;
    const ws = f.slice(0, 7);
    novos.push(criar("icone", ini, fim, { icone: ic, titulo: maiuscula(textoDe(ws.slice(0, 4)).replace(/[.,!?]$/, "")), texto: destacarMaior(ws.slice(4)).replace(/[.,!?]$/, ""), auto: true }));
    ics++;
  });
  // tela final
  const fimF = fs.filter((f) => f[0].s > D * 0.6).find((f) => f.some((x) => /^(comenta|comente|comentem|segue|siga|digita|escreve)$/.test(limpa(x.w))));
  if (fimF) {
    const iv = fimF.findIndex((x) => /^(comenta|comente|comentem|digita|escreve)$/.test(limpa(x.w)));
    const caps = fimF.find((x) => x.w.length >= 3 && x.w === x.w.toUpperCase() && /\p{L}/u.test(x.w));
    const palavra = (caps ? caps.w : (fimF[iv + 1] || fimF[fimF.length - 1]).w).replace(/[^\p{L}\p{N}]/gu, "").toUpperCase();
    const ini = fimF[0].s;
    P.elementos = P.elementos.filter((e) => e.tipo !== "final");
    novos.forEach((e) => { if (e.fim > ini) e.fim = Math.max(e.ini + 0.5, ini); });
    novos.push(criar("final", ini, D, { titulo: iv >= 0 ? "Comenta" : "Segue a gente", palavra, subtitulo: "que eu te mando no direct", auto: true }));
  }
  P.elementos.push(...novos);
  desenharElementos(); salvar();
  return novos.length;
}
$("btnSugerir").addEventListener("click", () => {
  const n = sugerirCards();
  if (n) status(`${n} elementos sugeridos. Clique neles para ajustar o texto ou arraste para mudar o tempo.`);
});

// ---------------------------------------------------------------- Fase 3: música
$("arquivoMusica").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f || !P) return;
  status("Enviando música…");
  await api("/api/musica/" + P.id, f, { headers: { "X-Nome": encodeURIComponent(f.name) } });
  marcar(true);
  P.musica.nome = f.name; P.musica.ativa = true; P._temMusica = true;
  sincronizarPaineis(); carregarMusica(); salvar();
  status("Música adicionada. Ela toca junto na prévia; o volume abaixa sozinho quando você fala no vídeo final.");
});
const musica = $("musica");
function carregarMusica() { if (P && P.musica.nome) { musica.src = "/musica/" + P.id + "?t=" + Date.now(); } else musica.removeAttribute("src"); }
function sincronizarMusica(forcar) {
  if (!P || !musica.src) return;
  musica.volume = clamp(P.musica.volume * 2.2);
  const deve = P.musica.ativa && !video.paused;
  if (!deve) { if (!musica.paused) musica.pause(); return; }
  const alvo = musica.duration ? srcParaSaida(video.currentTime) % musica.duration : 0;
  if (forcar || Math.abs(musica.currentTime - alvo) > 0.3) musica.currentTime = alvo;
  if (musica.paused) musica.play().catch(() => {});
}

// ---------------------------------------------------------------- logomarca
$("arquivoLogo").addEventListener("change", async (e) => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  try { await api("/api/logo", f, { headers: { "X-Nome": encodeURIComponent(f.name) } }); }
  catch (err) { return alert("Não consegui salvar a logo: " + err.message); }
  const v = Date.now(); mostrarLogoMini(v);
  if (!P) return status("Logomarca salva. Ela vai aparecer nos vídeos que você abrir.");
  marcar(true); P.logo.ativo = true; P.logo.versao = v;
  sincronizarPaineis(); salvar(); status("Logomarca aplicada e já aparece na prévia. Arraste ela para mudar o lugar.");
});
async function mostrarLogoMini(v) {
  try { if (!(await api("/api/logo-info")).existe) return; } catch (e) { return; }
  const im = $("logoMini"); im.src = "/logo?v=" + (v || (P && P.logo.versao) || Date.now()); im.hidden = false;
}
document.querySelectorAll("[data-canto]").forEach((b) => b.addEventListener("click", () => {
  if (!P) return; marcar(true);
  const [x, y] = b.dataset.canto.split(",").map(Number); Object.assign(P.logo, { x, y, ativo: true }); sincronizarPaineis(); salvar();
}));
$("btnLegCentro").addEventListener("click", () => { if (!P) return; marcar(true); P.legenda.posX = 0.5; sincronizarPaineis(); salvar(); });

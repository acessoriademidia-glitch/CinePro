/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Chat com IA: entende pedidos e aplica no projeto.
   Sem IA configurada, usa "comandos básicos" (regras). Com Ollama ou Claude, entende pedidos livres. */
"use strict";

let conversa = [];
let configIA = { provedor: "regras" };

const CORES = { amarel: "#ffe14d", branc: "#ffffff", vermelh: "#ef4444", verde: "#22c55e", azul: "#3b82f6", roxo: "#7c3aed",
  roxa: "#7c3aed", lilas: "#a78bfa", "lilás": "#a78bfa", rosa: "#ec4899", laranja: "#f97316", pret: "#111111", ciano: "#06b6d4", dourad: "#f5c542" };
function corNoTexto(t) { for (const [k, v] of Object.entries(CORES)) if (t.includes(k)) return v; const h = t.match(/#[0-9a-f]{6}\b/); return h ? h[0] : null; }
function tempoNoTexto(t) {
  const mm = t.match(/(\d+):(\d{2})/); if (mm) return Number(mm[1]) * 60 + Number(mm[2]);
  const s = t.match(/(\d+(?:[.,]\d+)?)\s*(?:s\b|seg|segundo)/); if (s) return Number(s[1].replace(",", "."));
  return null;
}
function temposNoTexto(t) {
  const r = [...t.matchAll(/(\d+:\d{2}|\d+(?:[.,]\d+)?)\s*(?:s\b|seg|segundos?)?/g)].map((m) => m[1].includes(":") ? Number(m[1].split(":")[0]) * 60 + Number(m[1].split(":")[1]) : Number(m[1].replace(",", ".")));
  return r;
}
function textoEntreAspas(orig) {
  const m = orig.match(/["“”'‘’]([^"“”'‘’]+)["“”'‘’]/); if (m) return m[1].trim();
  const d = orig.match(/(?:escrito|com o texto|dizendo|falando|texto)\s*:?\s*(.+)$/i); return d ? d[1].trim() : null;
}

// ---------------------------------------------------------------- comandos básicos
function entenderRegras(orig) {
  const t = orig.toLowerCase(), acoes = [], ditos = [];
  const quer = (re) => re.test(t);
  const tirar = /(corta|cortar|tira|tirar|remove|remover|elimina|apaga|apagar)/;

  if (quer(/^(desfaz|desfazer|volta|voltar)\b/) && !quer(/corte/)) return { local: "desfazer", resposta: "Desfeito." };
  if (quer(/((v[ií]deo|imagem|foto).*(por cima|em cima|sobrepost|na frente)|camada de v[ií]deo|\bpip\b|b-?roll)/)) return { local: "camada", resposta: "Escolha o vídeo ou a imagem. Depois é só arrastar na prévia para posicionar." };
  if (quer(/export/)) return { local: "exportar", resposta: "Exportando o vídeo…" };

  // cortes
  if (tirar.test(t) && quer(/(pausa|silêncio|silencio|respiro|espaço|espaco|buraco)/)) {
    const n = t.match(/(\d+(?:[.,]\d+)?)\s*(?:s|seg)/); acoes.push({ tipo: "cortar_silencios", limite: n ? Number(n[1].replace(",", ".")) : undefined }); ditos.push("cortei as pausas");
  }
  if (tirar.test(t) && quer(/(repeti|erro|errei|gaguej|regrav)/)) { acoes.push({ tipo: "cortar_repeticoes" }); ditos.push("tirei as frases repetidas"); }
  if (tirar.test(t) && quer(/(ahn|hum|vício|vicio|éé|ééé)/)) { acoes.push({ tipo: "cortar_vicios" }); ditos.push("tirei os vícios de linguagem"); }
  if (quer(/(restaura|desfaz|volta|tira).*(os )?cortes/)) { acoes.push({ tipo: "restaurar_cortes" }); ditos.push("restaurei todos os cortes"); }
  const ts = temposNoTexto(t);
  if (tirar.test(t) && quer(/\b(de|do|entre)\b.*\b(até|ate|a|e)\b/) && ts.length >= 2 && !quer(/card|legenda/)) {
    acoes.push({ tipo: "cortar", ini: Math.min(ts[0], ts[1]), fim: Math.max(ts[0], ts[1]) }); ditos.push(`cortei de ${ts[0]}s até ${ts[1]}s`);
  }

  // transições e zoom
  const EFEITOS = [[/dissolv/, "dissolver"], [/(desliza|slide)/, "deslizar"], [/(chicote|whip)/, "chicote"], [/c[ií]rculo/, "circulo"],
    [/pixel/, "pixelizar"], [/radial/, "radial"], [/variar|variad|aleat/, "variar"], [/flash/, "flash"]];
  if (quer(/(sem|tira|remove|desliga).*(transi|zoom alternado|flash)/)) { acoes.push({ tipo: "transicao", efeito: "nenhuma", zoomAlt: false }); ditos.push("tirei as transições"); }
  else if (quer(/(zoom alternado|jump ?cut|zoom nos cortes|zoom em cada corte)/)) {
    const ef = EFEITOS.find(([re]) => re.test(t));
    acoes.push({ tipo: "transicao", zoomAlt: true, ...(ef ? { efeito: ef[1] } : {}) }); ditos.push("coloquei zoom alternado nos cortes" + (ef ? " com " + ef[1] : ""));
  } else if (quer(/(transi|flash)/) && (EFEITOS.some(([re]) => re.test(t)) || quer(/zoom/))) {
    const ef = (EFEITOS.find(([re]) => re.test(t)) || [0, "zoom"])[1];
    acoes.push({ tipo: "transicao", efeito: ef }); ditos.push(`coloquei a transição "${ef}" nos cortes`);
  }
  else if (quer(/zoom/) && quer(/(rosto|cara|aproxima|aos|em \d|no \d)/)) {
    const ini = tempoNoTexto(t) ?? video.currentTime; acoes.push({ tipo: "zoom", ini, fim: ini + 2, nivel: 1.3 }); ditos.push(`coloquei um zoom em ${fmt(ini)}`);
  }

  // legenda
  const leg = {};
  if (quer(/legenda/)) {
    if (quer(/(tira|remove|desliga|esconde|sem) (a )?legenda/)) leg.ativa = false;
    else if (quer(/(coloca|liga|mostra|ativa|põe|poe|gera|cria) (a )?legenda/)) leg.ativa = true;
    const c = corNoTexto(t);
    if (c && quer(/contorno/)) leg.corContorno = c;
    else if (c && quer(/(letra|texto)/) && !quer(/destaque/)) leg.corTexto = c;
    else if (c && quer(/(caixa|brilho|fundo)/)) leg.corCaixa = c;
    else if (c) leg.cor = c;
    if (quer(/(maior|grande|aumenta)/)) leg.tamanho = clamp(P.legenda.tamanho + 12, 40, 110);
    if (quer(/(menor|pequena|diminui)/)) leg.tamanho = clamp(P.legenda.tamanho - 12, 40, 110);
    if (quer(/(em cima|no topo|para cima|pra cima|lá em cima)/)) leg.posY = 0.25;
    if (quer(/(embaixo|em baixo|para baixo|pra baixo)/)) leg.posY = 0.8;
    if (quer(/(no meio|centro|centraliz)/)) leg.posY = 0.55;
    for (const e of ["karaoke", "caixa", "neon", "minimal"]) if (t.includes(e.replace("karaoke", "karaok"))) leg.estilo = e;
    if (quer(/colorida/)) leg.estilo = "cor";
    for (const f of ["Anton", "Bebas Neue", "Poppins", "Montserrat"]) if (t.includes(f.toLowerCase().split(" ")[0])) leg.fonte = f;
    const np = t.match(/(\d)\s*palavras?/); if (np) leg.palavras = clamp(Number(np[1]), 1, 6);
    if (quer(/min[uú]scul/)) leg.maiusculas = false; else if (quer(/mai[uú]scul/)) leg.maiusculas = true;
  }
  if (Object.keys(leg).length) { acoes.push({ tipo: "legenda", props: leg }); ditos.push("ajustei a legenda"); }

  // coloração
  const FILT = [[/cinema|cinematogr/, "cinema"], [/quente/, "quente"], [/frio/, "frio"], [/v[ií]vido/, "vivido"], [/pele/, "pele"], [/clean|limpo/, "clean"],
    [/noturno|moody|escuro e/, "noturno"], [/vintage|retr[ôo]/, "vintage"], [/(p&b|preto e branco|pb\b)/, "pb"], [/original|sem filtro|tira o filtro/, "nenhum"]];
  if (quer(/(filtro|look|deixa|cor do v[ií]deo|coloração|coloracao)/) && FILT.some(([re]) => re.test(t)) && !quer(/legenda/) && !quer(/mais (quente|frio)/)) {
    const f = FILT.find(([re]) => re.test(t))[1]; acoes.push({ tipo: "cor", props: { filtro: f } }); ditos.push(`apliquei o filtro ${FILTROS.find((x) => x[0] === f)[1]}`);
  }
  const ajuste = {};
  if (quer(/mais quente/)) ajuste.temperatura = clamp((P.cor.temperatura || 0) + 25, -100, 100);
  if (quer(/mais frio/)) ajuste.temperatura = clamp((P.cor.temperatura || 0) - 25, -100, 100);
  if (quer(/mais claro|mais brilho|clareia/)) ajuste.brilho = clamp((P.cor.brilho || 0) + 20, -100, 100);
  if (quer(/mais escuro|escurece/)) ajuste.brilho = clamp((P.cor.brilho || 0) - 20, -100, 100);
  if (quer(/mais contraste/)) ajuste.contraste = clamp((P.cor.contraste || 0) + 20, -100, 100);
  if (quer(/(mais satur|cores mais vivas|mais cor)/)) ajuste.saturacao = clamp((P.cor.saturacao || 0) + 20, -100, 100);
  if (quer(/(menos satur|menos cor)/)) ajuste.saturacao = clamp((P.cor.saturacao || 0) - 20, -100, 100);
  if (quer(/(mais nitidez|mais n[ií]tido)/)) ajuste.nitidez = clamp((P.cor.nitidez || 0) + 30, 0, 100);
  if (quer(/vinheta/)) ajuste.vinheta = quer(/(tira|sem|remove)/) ? 0 : 40;
  if (quer(/granulad|gr[ãa]o/)) ajuste.granulado = quer(/(tira|sem|remove)/) ? 0 : 35;
  if (Object.keys(ajuste).length) { acoes.push({ tipo: "cor", props: ajuste }); ditos.push("ajustei a cor"); }
  if (quer(/(corrige a cor|corre[çc][ãa]o autom|arruma a cor|ajusta a cor sozinho)/)) return { local: "corAuto", resposta: "Analisando e corrigindo a cor do vídeo…" };

  // modelos de legenda, tema e logo
  const mod = MODELOS_LEG.find((m) => t.includes(m.nome.toLowerCase()) || t.includes(m.id));
  if (quer(/legenda/) && mod && quer(/(modelo|estilo|tipo|coloca|usa|muda)/)) { const { id, nome, ...r } = mod; acoes.push({ tipo: "legenda", props: { enfase: false, ...r, modelo: id } }); ditos.push(`apliquei o modelo de legenda ${nome}`); }
  const anl = ANIMS_LEG.find(([v, n]) => quer(new RegExp("anima[çc][ãa]o.*" + n.toLowerCase().split(" ")[0])));
  if (quer(/legenda/) && anl) { acoes.push({ tipo: "legenda", props: { animacao: anl[0] } }); ditos.push(`a legenda agora anima com "${anl[1]}"`); }
  if (quer(/tema (escuro|vidro|preto)/)) { acoes.push({ tipo: "tema", tema: "vidro" }); ditos.push("deixei os cards no tema vidro escuro"); }
  else if (quer(/tema (claro|branco)/)) { acoes.push({ tipo: "tema", tema: "claro" }); ditos.push("deixei os cards no tema claro"); }
  else if (quer(/tema (da marca|colorido)/)) { acoes.push({ tipo: "tema", tema: "marca" }); ditos.push("deixei os cards na cor da marca"); }
  if (quer(/\blogo/)) {
    if (quer(/(tira|remove|esconde|sem)/)) { acoes.push({ tipo: "logo", props: { ativo: false } }); ditos.push("escondi a logo"); }
    else { const c = quer(/esquerd/) ? (quer(/baixo/) ? [0.15, 0.93] : [0.15, 0.07]) : quer(/direit/) ? (quer(/baixo/) ? [0.85, 0.93] : [0.85, 0.07]) : null;
      acoes.push({ tipo: "logo", props: { ativo: true, ...(c ? { x: c[0], y: c[1] } : {}), ...(quer(/maior/) ? { tamanho: clamp(P.logo.tamanho * 1.25, 0.05, 0.6) } : quer(/menor/) ? { tamanho: clamp(P.logo.tamanho / 1.25, 0.05, 0.6) } : {}) } }); ditos.push("ajustei a logo"); }
  }

  // cores do elemento selecionado
  if (sel && sel.tipo === "elemento" && !quer(/legenda/)) {
    const c = corNoTexto(t), props = {};
    if (c && quer(/(card|fundo do card|caixa)/)) props.corCard = c;
    else if (c && quer(/(texto|letra)/)) props.corTexto = c;
    else if (c && quer(/(destaque|n[uú]mero|acento)/)) props.corAcento = c;
    if (Object.keys(props).length) { acoes.push({ tipo: "editar", id: sel.id, props }); ditos.push("troquei a cor do elemento selecionado"); }
  }

  // efeitos sonoros
  if (quer(/(efeitos? sonoros?|sons? de efeito|whoosh|sfx)/)) {
    const liga = !quer(/(tira|sem|desliga|remove)/);
    acoes.push({ tipo: "sfx", props: quer(/(mais alto|aumenta)/) ? { volume: clamp(P.sfx.volume + 15, 0, 100) } : quer(/(mais baixo|abaixa|diminui)/) ? { volume: clamp(P.sfx.volume - 15, 0, 100) } : { ativo: liga } });
    ditos.push(liga ? "ajustei os efeitos sonoros" : "desliguei os efeitos sonoros");
  }

  // cor da marca
  if (quer(/cor (da marca|dos cards|principal|do vídeo|do video)/)) { const c = corNoTexto(t.split(/cor (da marca|dos cards|principal|do vídeo|do video)/).pop()); if (c) { acoes.push({ tipo: "cor_marca", cor: c }); ditos.push("troquei a cor da marca"); } }

  // cards
  if (quer(/(sugere|sugerir|sugestão|cria|criar|gera|gerar|faz|fazer|monta).*(cards|elementos|automátic|automatic|edição|edicao)/)) { acoes.push({ tipo: "sugerir" }); ditos.push("criei os cards automaticamente"); }
  else if (quer(/(apaga|remove|tira|limpa).*(todos os cards|os cards|todos os elementos)/)) { acoes.push({ tipo: "remover_todos" }); ditos.push("removi todos os cards"); }
  else if (quer(/(adiciona|coloca|põe|poe|cria|bota|insere|faz)/) && quer(/(card|cartão|cartao|manchete|título|titulo|número grande|numero grande|tela final|cta|barra|comparação|comparacao|certo|ícone|icone|onda|tela dividida|dividid)/)) {
    const txt = textoEntreAspas(orig) || "";
    const ini = tempoNoTexto(t) ?? (quer(/(começo|comeco|início|inicio)/) ? 0 : video.currentTime);
    let el;
    if (quer(/(manchete|título|titulo|gancho)/)) el = { tipo: "gancho", ini, fim: ini + 3.5, texto: txt || "Ninguém te conta *isso*" };
    else if (quer(/(tela final|cta|final)/)) el = { tipo: "final", ini: Math.max(0, P.duracao - 4), fim: P.duracao, palavra: (txt || "EDITOR").toUpperCase() };
    else if (quer(/(número grande|numero grande)/)) { const n = (txt.match(/\d+%?/) || ["10"])[0]; el = { tipo: "numero", ini, fim: ini + 2.5, numero: n, rotulo: txt.replace(n, "").trim() }; }
    else if (quer(/barra/)) el = { tipo: "progresso", ini, fim: ini + 3, texto: txt || "Carregando…" };
    else if (quer(/(comparação|comparacao|certo|errado)/)) { const [e, d] = txt.split(/\s*[x×|]\s*|\s+vs\.?\s+/i); el = { tipo: "comparacao", ini, fim: ini + 3.5, esquerda: e || "Errado", direita: d || "Certo" }; }
    else if (quer(/onda/)) el = { tipo: "onda", ini, fim: ini + 3, texto: txt || "*perfeitamente* sem chiado" };
    else if (quer(/(tela dividida|dividid)/)) el = { tipo: "dividida", ini, fim: ini + 5 };
    else if (quer(/(ícone|icone)/)) { const ic = Object.keys(ICONES).find((i) => t.includes(i)) || iconePara(t) || "estrela"; el = { tipo: "icone", ini, fim: ini + 3, icone: ic, titulo: txt || "Título", texto: "" }; }
    else { const n = t.match(/(?:card|cartão|cartao)\s*(?:numerado\s*)?(\d+)/); el = n ? { tipo: "lista", ini, fim: ini + 3, numero: n[1], titulo: txt || "Título" } : { tipo: "texto", ini, fim: ini + 3, texto: txt || "Escreva aqui" }; }
    acoes.push({ tipo: "adicionar", elemento: el }); ditos.push(`adicionei ${NOMES[el.tipo].toLowerCase()} em ${fmt(el.ini)}`);
  }

  // áudio
  if (quer(/(ruído|ruido|chiado|barulho|limpa (a )?voz|limpar (a )?voz)/)) { acoes.push({ tipo: "audio", props: { limpar: !quer(/(sem|tira|desliga)/), forca: quer(/(muito|forte|bastante)/) ? "forte" : "media" } }); ditos.push("ajustei a limpeza de ruído"); }
  if (quer(/(normaliza|volume da voz|voz mais alta|aumenta a voz)/)) { acoes.push({ tipo: "audio", props: { normalizar: true } }); ditos.push("deixei a voz no volume padrão"); }
  if (quer(/(música|musica|trilha)/)) {
    if (quer(/(tira|remove|sem|desliga)/)) { acoes.push({ tipo: "musica", props: { ativa: false } }); ditos.push("desliguei a música"); }
    else if (quer(/(mais alta|aumenta|mais alto)/)) { acoes.push({ tipo: "musica", props: { volume: clamp(P.musica.volume + 0.05, 0, 0.6) } }); ditos.push("aumentei a música"); }
    else if (quer(/(mais baixa|abaixa|diminui|mais baixo)/)) { acoes.push({ tipo: "musica", props: { volume: clamp(P.musica.volume - 0.05, 0, 0.6) } }); ditos.push("abaixei a música"); }
    else if (!P.musica.nome) return { local: "musica", resposta: "Escolha a música no botão ♪ da aba Áudio (abri ela pra você)." };
    else { acoes.push({ tipo: "musica", props: { ativa: true } }); ditos.push("liguei a música"); }
  }

  if (!acoes.length) return { resposta: "Não entendi esse pedido com os comandos básicos. Tente algo como: \"corta as pausas\", \"legenda amarela e maior\", \"coloca uma manchete escrito 'X'\", \"zoom alternado\", \"limpa o ruído\".\nPara pedidos livres, configure a IA em ⚙ abaixo.", acoes: [] };
  return { resposta: maiuscula(ditos.join(", ")) + ".", acoes };
}

// ---------------------------------------------------------------- executar ações (vindas das regras ou da IA)
function executarAcoes(acoes) {
  if (!acoes || !acoes.length) return;
  marcar(true);
  for (const a of acoes) {
    try {
      switch (a.tipo) {
        case "adicionar": {
          const e = a.elemento || {}; if (!DESENHO[e.tipo]) break;
          const ini = clamp(Number(e.ini ?? video.currentTime), 0, P.duracao), fim = clamp(Number(e.fim ?? ini + 3), ini + 0.3, P.duracao);
          const el = criar(e.tipo, ini, fim, { ...e, ini, fim }); el.id = uid(); P.elementos.push(el); sel = { tipo: "elemento", id: el.id }; break;
        }
        case "editar": { const el = P.elementos.find((x) => x.id === a.id) || P.zooms.find((x) => x.id === a.id); if (el) Object.assign(el, a.props || {}); break; }
        case "remover": P.elementos = P.elementos.filter((x) => x.id !== a.id); P.zooms = P.zooms.filter((x) => x.id !== a.id); break;
        case "remover_todos": P.elementos = []; break;
        case "legenda": Object.assign(P.legenda, a.props || {}); break;
        case "cor_marca": if (/^#[0-9a-f]{6}$/i.test(a.cor)) P.corMarca = a.cor; break;
        case "cortar": P.cortes.push({ id: uid(), ini: clamp(+a.ini, 0, P.duracao), fim: clamp(+a.fim, 0, P.duracao), motivo: "manual" }); break;
        case "cortar_silencios": { const h = historico.length; cortarAutomatico({ limite: a.limite || Number($("cLimite").value), silencios: true, repeticoes: $("cRepeticoes").checked, vicios: $("cVicios").checked }); historico.length = h; break; }
        case "cortar_repeticoes": { const h = historico.length, manter = P.cortes; cortarAutomatico({ silencios: false, repeticoes: true, vicios: false }); P.cortes = [...manter.filter((c) => c.motivo !== "repetição"), ...P.cortes.filter((c) => c.motivo === "repetição")]; historico.length = h; break; }
        case "cortar_vicios": { const h = historico.length, manter = P.cortes; cortarAutomatico({ silencios: false, repeticoes: false, vicios: true }); P.cortes = [...manter.filter((c) => c.motivo !== "vício"), ...P.cortes.filter((c) => c.motivo === "vício")]; historico.length = h; break; }
        case "restaurar_cortes": P.cortes = []; break;
        case "zoom": P.zooms.push({ id: uid(), ini: clamp(+a.ini, 0, P.duracao), fim: clamp(+(a.fim ?? +a.ini + 2), 0, P.duracao), nivel: clamp(+(a.nivel || 1.3), 1.05, 1.8), fx: clamp(+(a.fx ?? 0.5)), fy: clamp(+(a.fy ?? P.transicao.fy)) }); break;
        case "transicao":
          if (a.modo) { a.zoomAlt = a.modo.includes("zoom"); a.efeito = a.modo.includes("flash") ? "flash" : a.efeito; }
          if (a.efeito) P.transicao.efeito = a.efeito;
          if (a.zoomAlt !== undefined) P.transicao.zoomAlt = !!a.zoomAlt;
          if (a.duracao) P.transicao.duracao = clamp(+a.duracao, 0.15, 0.6);
          if (a.nivel) P.transicao.nivel = clamp(+a.nivel, 1.05, 1.35); break;
        case "cor": Object.assign(P.cor, a.props || {}); break;
        case "sfx": Object.assign(P.sfx, a.props || {}); break;
        case "tema": if (TEMAS[a.tema]) P.tema = a.tema; break;
        case "logo": Object.assign(P.logo, a.props || {}); break;
        case "audio": Object.assign(P.audio, a.props || {}); break;
        case "musica": Object.assign(P.musica, a.props || {}); break;
        case "sugerir": { const h = historico.length; sugerirCards(); historico.length = h; break; }
      }
    } catch (e) { console.warn("ação falhou", a, e); }
  }
  atualizarTudo();
}

function contextoIA() {
  const cs = cortesMesclados();
  return {
    duracao: +P.duracao.toFixed(2), tempoAtual: +video.currentTime.toFixed(2),
    frases: frases().map((f) => ({ ini: f[0].s, fim: f[f.length - 1].e, texto: textoDe(f), cortada: cs.some((c) => f[0].s >= c.ini && f[f.length - 1].e <= c.fim) })),
    elementos: P.elementos.map(({ auto, ...e }) => e), zooms: P.zooms, cortes: cs.map((c) => ({ ini: +c.ini.toFixed(2), fim: +c.fim.toFixed(2), motivo: c.motivo })),
    legenda: P.legenda, corMarca: P.corMarca, transicao: P.transicao, audio: P.audio, musica: { ...P.musica, temArquivo: !!P.musica.nome },
    cor: P.cor, sfx: P.sfx,
  };
}

// ---------------------------------------------------------------- interface do chat
function addMsg(texto, quem, erro) {
  const d = document.createElement("div"); d.className = "msg " + quem + (erro ? " erro" : ""); d.textContent = texto;
  $("mensagens").appendChild(d); $("mensagens").scrollTop = 1e9; return d;
}
async function enviarChat(texto) {
  texto = (texto ?? $("chatTexto").value).trim();
  if (!texto) return;
  if (!P) { addMsg("Abra um vídeo primeiro.", "ia", true); return; }
  $("chatTexto").value = ""; addMsg(texto, "voce");
  if (configIA.provedor === "regras") return responder(texto, entenderRegras(texto));
  const pensando = addMsg("Pensando…", "ia");
  try {
    const r = await api("/api/chat", { mensagem: texto, contexto: contextoIA(), historico: conversa });
    pensando.remove();
    if (r.erro) { addMsg(r.erro, "ia", true); return; }
    responder(texto, r.semIA ? entenderRegras(texto) : r);
  } catch (e) { pensando.remove(); addMsg("Erro: " + e.message, "ia", true); }
}
function responder(texto, r) {
  if (r.local === "desfazer") desfazer();
  if (r.local === "exportar") $("btnExportar").click();
  if (r.local === "musica") trocarAba("audio");
  if (r.local === "corAuto") $("btnCorAuto").click();
  if (r.local === "camada") escolherCamada();
  executarAcoes(r.acoes);
  addMsg(r.resposta || "Feito.", "ia");
  conversa.push({ papel: "user", texto }, { papel: "assistant", texto: JSON.stringify({ resposta: r.resposta, acoes: r.acoes || [] }) });
  conversa = conversa.slice(-12);
}
$("chatEnviar").addEventListener("click", () => enviarChat());
$("chatTexto").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviarChat(); } });
document.querySelectorAll(".chips button").forEach((b) => b.addEventListener("click", () => enviarChat(b.textContent)));

async function carregarConfigIA() {
  try { configIA = await api("/api/config"); } catch (e) { return; }
  $("iaProvedor").value = configIA.provedor; $("iaModelo").value = configIA.modelo || "";
  $("iaChave").placeholder = configIA.temChave ? "(chave salva)" : "sk-ant-...";
  $("linhaChave").hidden = configIA.provedor !== "claude";
}
$("iaProvedor").addEventListener("change", () => ($("linhaChave").hidden = $("iaProvedor").value !== "claude"));
$("iaSalvar").addEventListener("click", async () => {
  await api("/api/config", { provedor: $("iaProvedor").value, modelo: $("iaModelo").value.trim(), chave: $("iaChave").value.trim() });
  $("iaChave").value = ""; await carregarConfigIA(); addMsg("Configuração salva.", "ia");
});

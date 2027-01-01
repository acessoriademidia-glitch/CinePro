/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Estado do projeto, utilidades, salvar e desfazer */
"use strict";

const $ = (id) => document.getElementById(id);
const video = $("video");
const SANS = '"Montserrat", "Segoe UI", Arial, sans-serif';
const SERIF = '"Playfair Display", Georgia, serif';

const NOMES = { lista: "Card numerado", texto: "Card de texto", gancho: "Manchete", numero: "Número grande",
  progresso: "Barra de progresso", final: "Tela final", icone: "Card com ícone", onda: "Onda + check",
  comparacao: "Certo × errado", zoom: "Zoom" };

let P = null;          // projeto atual
let sel = null;        // { tipo: "elemento" | "zoom", id }
let pxSeg = 80;        // zoom da linha do tempo

const PADRAO = {
  versao: 2, palavras: [], elementos: [], cortes: [], zooms: [],
  legenda: { ativa: true, estilo: "cor", animacao: "pop", enfase: false, modelo: "viral", fonte: "Montserrat", palavras: 3, tamanho: 72, posX: 0.5, posY: 0.8, maiusculas: true, cor: "#ffe14d",
    corTexto: "#ffffff", corContorno: "#000000", corCaixa: "" },
  corMarca: "#7c3aed", tema: "claro",
  logo: { ativo: false, x: 0.85, y: 0.07, tamanho: 0.2, opacidade: 1 },
  transicao: { efeito: "nenhuma", duracao: 0.3, zoomAlt: false, nivel: 1.15, fy: 0.35 },
  cor: { filtro: "nenhum", intensidade: 100, brilho: 0, contraste: 0, saturacao: 0, temperatura: 0, tom: 0,
    realces: 0, sombras: 0, desbotado: 0, nitidez: 0, vinheta: 0, granulado: 0, lut: "", lutIntensidade: 100 },
  sfx: { ativo: true, volume: 50, transicoes: true, cards: true, digitacao: true },
  audio: { limpar: false, forca: "media", normalizar: true, volumeOriginal: 100 },
  musica: { ativa: false, nome: "", volume: 0.15, ducking: true, fade: true },
};
function completar(obj, padrao) {
  for (const [k, v] of Object.entries(padrao)) {
    if (obj[k] === undefined) obj[k] = JSON.parse(JSON.stringify(v));
    else if (v && typeof v === "object" && !Array.isArray(v)) completar(obj[k], v);
  }
  return obj;
}
function migrar(p) {
  const t = p.transicao || {};
  if (t.modo !== undefined) {  // versão antiga
    t.zoomAlt = t.modo === "zoom" || t.modo === "zoom_flash";
    t.efeito = t.modo === "flash" || t.modo === "zoom_flash" ? "flash" : "nenhuma";
    delete t.modo;
  }
  return completar(p, PADRAO);
}
function novoProjeto(id, nome, duracao) {
  return completar({ id, nome, duracao, largura: 1080, altura: 1920 }, PADRAO);
}

// ---------------------------------------------------------------- servidor
async function api(url, corpo, extra = {}) {
  const op = corpo === undefined ? {} : { method: "POST", body: corpo instanceof Blob ? corpo : JSON.stringify(corpo), ...extra };
  let r;
  try { r = await fetch(url, op); }
  catch (e) { throw new Error("Não consegui falar com o CinePro. Feche e abra o app de novo."); }
  let j = null;
  try { j = await r.json(); } catch (e) { throw new Error(`O CinePro respondeu com erro ${r.status}.`); }
  if (!r.ok || (j && j.erro && !j.ok)) throw new Error((j && j.erro) || r.statusText);
  return j;
}
let timerSalvar = null;
function salvar() {
  if (!P) return;
  clearTimeout(timerSalvar);
  timerSalvar = setTimeout(() => api("/api/projeto/" + P.id, P).catch(() => {}), 600);
}

// ---------------------------------------------------------------- desfazer / refazer
let historico = [], futuro = [], ultimaMarca = 0;
function marcar(forcar = false) {
  if (!P) return;
  const agora = Date.now();
  if (!forcar && agora - ultimaMarca < 700) { ultimaMarca = agora; return; }
  ultimaMarca = agora;
  historico.push(JSON.stringify(P));
  if (historico.length > 80) historico.shift();
  futuro = [];
  botoesHistorico();
}
function desfazer() {
  if (!historico.length) return;
  futuro.push(JSON.stringify(P)); P = JSON.parse(historico.pop()); ultimaMarca = 0;
  atualizarTudo(); botoesHistorico(); status("Desfeito.");
}
function refazer() {
  if (!futuro.length) return;
  historico.push(JSON.stringify(P)); P = JSON.parse(futuro.pop()); ultimaMarca = 0;
  atualizarTudo(); botoesHistorico(); status("Refeito.");
}
function botoesHistorico() { $("btnDesfazer").disabled = !historico.length; $("btnRefazer").disabled = !futuro.length; }

// ---------------------------------------------------------------- utilidades
function status(txt) { $("statusTxt").textContent = txt; }
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (p) => 1 - Math.pow(1 - p, 3);
const easeBack = (p) => { const c = 1.7; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };
const elastico = (p) => (p <= 0 ? 0.3 : p >= 1 ? 1 : 1 + Math.pow(2, -9 * p) * Math.sin((p * 10 - 0.75) * (2 * Math.PI) / 3) * 0.7);
const fmt = (t) => { t = Math.max(0, t || 0); const m = Math.floor(t / 60); return m + ":" + (t % 60).toFixed(1).padStart(4, "0"); };
const limpa = (w) => String(w).toLowerCase().replace(/[^\p{L}\p{N}%]/gu, "");
const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

function abrirModal(titulo, texto) { $("modalTitulo").textContent = titulo; textoModal(texto); barraModal(0); $("modalBaixar").hidden = true; $("modal").hidden = false; }
function fecharModal() { $("modal").hidden = true; }
function textoModal(t) { $("modalTexto").textContent = t; }
function barraModal(p) { $("modalBarra").style.width = clamp(p, 0, 100) + "%"; }
$("modalFechar").addEventListener("click", fecharModal);

// frases da transcrição (usadas pelo corte e pelas sugestões)
function frases() {
  const out = []; let atual = [];
  P.palavras.forEach((p, i) => {
    atual.push({ ...p, i });
    const prox = P.palavras[i + 1];
    if (/[.!?]$/.test(p.w) || !prox || prox.s - p.e > 0.9) { out.push(atual); atual = []; }
  });
  return out;
}
const textoDe = (ws) => ws.map((x) => x.w).join(" ");

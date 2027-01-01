/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Coloração: filtros, ajustes, correção automática e LUT (.cube).
   Tudo vira UM LUT 3D gerado aqui. A prévia aplica esse LUT com WebGL e a exportação manda o mesmo LUT
   para o FFmpeg (lut3d), então a cor do MP4 é igual à da prévia. */
"use strict";

const FILTROS = [
  ["nenhum", "Original", {}],
  ["cinema", "Cinema", { tealOrange: 80, contraste: 20, saturacao: -10, desbotado: 15, realces: -10 }],
  ["quente", "Quente", { temperatura: 45, saturacao: 12, realces: -10 }],
  ["frio", "Frio", { temperatura: -45, tom: -5, contraste: 10 }],
  ["vivido", "Vívido", { saturacao: 35, contraste: 25, sombras: 10 }],
  ["pele", "Pele bonita", { temperatura: 15, tom: 8, sombras: 20, realces: -15, saturacao: 5, brilho: 8 }],
  ["clean", "Clean", { brilho: 20, sombras: 25, contraste: -5, saturacao: 10 }],
  ["noturno", "Noturno", { brilho: -15, contraste: 30, saturacao: -25, tealOrange: 35, vinheta: 40, sombras: -10 }],
  ["vintage", "Vintage", { desbotado: 55, temperatura: 30, saturacao: -30, contraste: -15, granulado: 30, vinheta: 30 }],
  ["pb", "P&B", { saturacao: -100, contraste: 30 }],
];
const AJUSTES = [
  ["brilho", "Brilho", -100, 100], ["contraste", "Contraste", -100, 100], ["saturacao", "Saturação", -100, 100],
  ["temperatura", "Temperatura", -100, 100], ["tom", "Tom (verde ↔ magenta)", -100, 100], ["realces", "Realces", -100, 100],
  ["sombras", "Sombras", -100, 100], ["desbotado", "Desbotado", 0, 100], ["nitidez", "Nitidez", 0, 100],
  ["vinheta", "Vinheta", 0, 100], ["granulado", "Granulado", 0, 100],
];
const SO_POSITIVO = new Set(["desbotado", "nitidez", "vinheta", "granulado", "tealOrange"]);

// ---------------------------------------------------------------- parâmetros finais (filtro × intensidade + ajustes)
function paramsDe(cor, semManual) {
  const f = (FILTROS.find((x) => x[0] === cor.filtro) || FILTROS[0])[2], k = (cor.intensidade ?? 100) / 100, out = {};
  for (const ch of [...AJUSTES.map((a) => a[0]), "tealOrange"]) {
    const v = (f[ch] || 0) * k + (semManual ? 0 : cor[ch] || 0);
    out[ch] = SO_POSITIVO.has(ch) ? clamp(v, 0, 100) : clamp(v, -100, 100);
  }
  return out;
}
function curvas(p) {
  const n = (k) => (p[k] || 0) / 100;
  const b = n("brilho"), c = n("contraste"), sh = n("sombras"), hi = n("realces"), fd = n("desbotado"), T = n("temperatura"), G = n("tom"), to = n("tealOrange");
  const R = new Float32Array(256), Gc = new Float32Array(256), B = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    let y = i / 255;
    y = Math.pow(y, Math.pow(2, -b * 0.8));
    if (c >= 0) { const s = y * y * (3 - 2 * y); y = y + (s - y) * c * 1.3; } else y = 0.5 + (y - 0.5) * (1 + c * 0.6);
    y += sh * 0.15 * 6.75 * y * (1 - y) * (1 - y);
    y += hi * 0.15 * 6.75 * y * y * (1 - y);
    y = fd * 0.15 + y * (1 - fd * 0.2);
    y = clamp(y);
    const wm = 4 * y * (1 - y), ws = 6.75 * y * (1 - y) * (1 - y), wh = 6.75 * y * y * (1 - y);
    R[i] = clamp(y + T * (0.08 * wm + 0.03 * y) + G * 0.02 * wm + to * (-0.06 * ws + 0.07 * wh));
    Gc[i] = clamp(y - G * 0.06 * wm + to * (0.01 * ws - 0.01 * wh));
    B[i] = clamp(y - T * (0.08 * wm + 0.03 * y) + G * 0.02 * wm + to * (0.08 * ws - 0.08 * wh));
  }
  return { R, G: Gc, B, sat: clamp(1 + n("saturacao"), 0, 2) };
}
const curvaEm = (arr, v) => { const x = clamp(v) * 255, i = Math.min(254, Math.floor(x)), f = x - i; return arr[i] * (1 - f) + arr[i + 1] * f; };
function saturar(r, g, b, s) {
  return [
    (0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b,
    (0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b,
    (0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b,
  ];
}

// ---------------------------------------------------------------- LUT do usuário (.cube)
let lutUsuario = null; // { N, d: Float32Array }
function lerCube(txt) {
  let N = 0; const v = [];
  for (const linha of txt.split(/\r?\n/)) {
    const l = linha.trim();
    if (!l || l[0] === "#") continue;
    if (/^LUT_3D_SIZE/i.test(l)) { N = parseInt(l.split(/\s+/)[1]); continue; }
    if (/^[A-Za-z_]/.test(l)) continue;
    const p = l.split(/\s+/).map(Number);
    if (p.length >= 3 && !isNaN(p[0])) v.push(p[0], p[1], p[2]);
  }
  if (!N || v.length < N * N * N * 3) throw new Error("Arquivo .cube inválido (precisa ser LUT 3D).");
  return { N, d: Float32Array.from(v.slice(0, N * N * N * 3)) };
}
function amostrarLUT(L, r, g, b) {
  const N = L.N, m = N - 1, x = clamp(r) * m, y = clamp(g) * m, z = clamp(b) * m;
  const x0 = Math.min(m - 1, Math.floor(x)), y0 = Math.min(m - 1, Math.floor(y)), z0 = Math.min(m - 1, Math.floor(z));
  const fx = x - x0, fy = y - y0, fz = z - z0, out = [0, 0, 0];
  for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    const w = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * (dz ? fz : 1 - fz);
    const i = (((z0 + dz) * N + (y0 + dy)) * N + (x0 + dx)) * 3;
    out[0] += L.d[i] * w; out[1] += L.d[i + 1] * w; out[2] += L.d[i + 2] * w;
  }
  return out;
}

// ---------------------------------------------------------------- LUT final
function corDoPixel(r, g, b, cv, L, li) {
  if (L && li > 0) { const o = amostrarLUT(L, r, g, b); r += (o[0] - r) * li; g += (o[1] - g) * li; b += (o[2] - b) * li; }
  r = curvaEm(cv.R, r); g = curvaEm(cv.G, g); b = curvaEm(cv.B, b);
  const s = saturar(r, g, b, cv.sat);
  return [clamp(s[0]), clamp(s[1]), clamp(s[2])];
}
function precisaLUT(p) {
  return ["brilho", "contraste", "saturacao", "temperatura", "tom", "realces", "sombras", "desbotado", "tealOrange"].some((k) => Math.abs(p[k]) > 0.5)
    || (lutUsuario && P.cor.lut && P.cor.lutIntensidade > 0);
}
function gerarLUT(N = 33) {
  const p = paramsDe(P.cor), cv = curvas(p), L = P.cor.lut ? lutUsuario : null, li = (P.cor.lutIntensidade ?? 100) / 100;
  const d = new Float32Array(N * N * N * 3); let i = 0;
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    const c = corDoPixel(r / (N - 1), g / (N - 1), b / (N - 1), cv, L, li);
    d[i++] = c[0]; d[i++] = c[1]; d[i++] = c[2];
  }
  return { N, d };
}
function textoCube(lut) {
  const linhas = ['TITLE "CinePro"', "LUT_3D_SIZE " + lut.N];
  for (let i = 0; i < lut.d.length; i += 3) linhas.push(lut.d[i].toFixed(5) + " " + lut.d[i + 1].toFixed(5) + " " + lut.d[i + 2].toFixed(5));
  return linhas.join("\n") + "\n";
}
function extrasCor() {
  const p = paramsDe(P.cor);
  return { nitidez: Math.round(p.nitidez / 100 * 6), granulado: Math.round(p.granulado * 0.25), vinheta: p.vinheta / 100 };
}

// ---------------------------------------------------------------- prévia com WebGL2
const gl = { ok: false };
(function iniciarGL() {
  const cv = $("corGL"), c = cv.getContext("webgl2", { premultipliedAlpha: false, preserveDrawingBuffer: false });
  if (!c) return;
  const vs = `#version 300 es
    in vec2 p; out vec2 uv; void main(){ uv = p * 0.5 + 0.5; uv.y = 1.0 - uv.y; gl_Position = vec4(p, 0.0, 1.0); }`;
  const fs = `#version 300 es
    precision highp float; precision highp sampler3D;
    uniform sampler2D v; uniform sampler3D lut; uniform float usaLut, n, a, grao, semente; uniform vec2 px;
    in vec2 uv; out vec4 o;
    vec3 L(vec3 c){ return usaLut > 0.5 ? texture(lut, (c * (n - 1.0) + 0.5) / n).rgb : c; }
    vec3 T(vec2 q){ return L(texture(v, q).rgb); }
    void main(){
      vec3 c = T(uv);
      if (a > 0.0) { vec3 viz = T(uv + vec2(px.x, 0.0)) + T(uv - vec2(px.x, 0.0)) + T(uv + vec2(0.0, px.y)) + T(uv - vec2(0.0, px.y)); c = c * (1.0 + 4.0 * a) - a * viz; }
      if (grao > 0.0) { float r = fract(sin(dot(uv * 1000.0 + semente, vec2(12.9898, 78.233))) * 43758.5453); c += (r * 2.0 - 1.0) * grao; }
      o = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`;
  const sh = (t, src) => { const s = c.createShader(t); c.shaderSource(s, src); c.compileShader(s); if (!c.getShaderParameter(s, c.COMPILE_STATUS)) throw new Error(c.getShaderInfoLog(s)); return s; };
  try {
    const pr = c.createProgram(); c.attachShader(pr, sh(c.VERTEX_SHADER, vs)); c.attachShader(pr, sh(c.FRAGMENT_SHADER, fs)); c.linkProgram(pr); c.useProgram(pr);
    const buf = c.createBuffer(); c.bindBuffer(c.ARRAY_BUFFER, buf); c.bufferData(c.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), c.STATIC_DRAW);
    const loc = c.getAttribLocation(pr, "p"); c.enableVertexAttribArray(loc); c.vertexAttribPointer(loc, 2, c.FLOAT, false, 0, 0);
    gl.texV = c.createTexture(); c.activeTexture(c.TEXTURE0); c.bindTexture(c.TEXTURE_2D, gl.texV);
    for (const [k, v] of [[c.TEXTURE_MIN_FILTER, c.LINEAR], [c.TEXTURE_MAG_FILTER, c.LINEAR], [c.TEXTURE_WRAP_S, c.CLAMP_TO_EDGE], [c.TEXTURE_WRAP_T, c.CLAMP_TO_EDGE]]) c.texParameteri(c.TEXTURE_2D, k, v);
    gl.texL = c.createTexture(); c.activeTexture(c.TEXTURE1); c.bindTexture(c.TEXTURE_3D, gl.texL);
    for (const [k, v] of [[c.TEXTURE_MIN_FILTER, c.LINEAR], [c.TEXTURE_MAG_FILTER, c.LINEAR], [c.TEXTURE_WRAP_S, c.CLAMP_TO_EDGE], [c.TEXTURE_WRAP_T, c.CLAMP_TO_EDGE], [c.TEXTURE_WRAP_R, c.CLAMP_TO_EDGE]]) c.texParameteri(c.TEXTURE_3D, k, v);
    const u = (n) => c.getUniformLocation(pr, n);
    gl.u = { v: u("v"), lut: u("lut"), usaLut: u("usaLut"), n: u("n"), a: u("a"), grao: u("grao"), semente: u("semente"), px: u("px") };
    c.uniform1i(gl.u.v, 0); c.uniform1i(gl.u.lut, 1);
    Object.assign(gl, { ok: true, c, cv });
  } catch (e) { console.warn("WebGL2 indisponível para a prévia de cor:", e); }
})();

let corChave = "", corAtiva = false, corExtras = { nitidez: 0, granulado: 0 }, usaLutGL = false, antesDepois = false;
function atualizarCor() {
  if (!P) return;
  const chave = JSON.stringify(P.cor) + (lutUsuario ? lutUsuario.N : 0);
  if (chave === corChave) return;
  corChave = chave;
  const p = paramsDe(P.cor);
  corExtras = extrasCor();
  usaLutGL = precisaLUT(p);
  corAtiva = gl.ok && (usaLutGL || corExtras.nitidez > 0 || corExtras.granulado > 0);
  if (gl.ok && usaLutGL) {
    const L = gerarLUT(33), N = L.N, rgba = new Uint8Array(N * N * N * 4);
    for (let i = 0, j = 0; i < L.d.length; i += 3, j += 4) { rgba[j] = L.d[i] * 255 + 0.5; rgba[j + 1] = L.d[i + 1] * 255 + 0.5; rgba[j + 2] = L.d[i + 2] * 255 + 0.5; rgba[j + 3] = 255; }
    const c = gl.c; c.activeTexture(c.TEXTURE1); c.bindTexture(c.TEXTURE_3D, gl.texL);
    c.pixelStorei(c.UNPACK_FLIP_Y_WEBGL, false);
    c.texImage3D(c.TEXTURE_3D, 0, c.RGBA8, N, N, N, 0, c.RGBA, c.UNSIGNED_BYTE, rgba);
    gl.N = N;
  }
}
function desenharCorGL() {
  const mostrar = corAtiva && !antesDepois && video.readyState >= 2;
  $("corGL").style.visibility = mostrar ? "visible" : "hidden";
  if (!mostrar) return;
  const c = gl.c, cv = gl.cv, k = Math.min(1, 720 / (video.videoWidth || 720));
  const w = Math.round((video.videoWidth || 720) * k), h = Math.round((video.videoHeight || 1280) * k);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  c.viewport(0, 0, w, h);
  c.activeTexture(c.TEXTURE0); c.bindTexture(c.TEXTURE_2D, gl.texV);
  c.pixelStorei(c.UNPACK_FLIP_Y_WEBGL, false);
  try { c.texImage2D(c.TEXTURE_2D, 0, c.RGBA, c.RGBA, c.UNSIGNED_BYTE, video); } catch (e) { return; }
  c.uniform1f(gl.u.usaLut, usaLutGL ? 1 : 0); c.uniform1f(gl.u.n, gl.N || 33);
  c.uniform1f(gl.u.a, corExtras.nitidez / 10); c.uniform1f(gl.u.grao, corExtras.granulado / 255);
  c.uniform1f(gl.u.semente, Math.random() * 100); c.uniform2f(gl.u.px, 1 / (video.videoWidth || 720), 1 / (video.videoHeight || 1280));
  c.drawArrays(c.TRIANGLE_STRIP, 0, 4);
}

// vinheta: desenhada na camada (por baixo da legenda), igual na prévia e no MP4
function desenharVinheta(x, Hb) {
  const v = extrasCor().vinheta;
  if (v <= 0.005) return;
  const g = x.createRadialGradient(540, Hb / 2, Hb * 0.22, 540, Hb / 2, Hb * 0.62);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${(v * 0.8).toFixed(3)})`);
  x.fillStyle = g; x.fillRect(0, 0, 1080, Hb);
}

// ---------------------------------------------------------------- miniaturas dos filtros
function desenharMiniFiltros() {
  if (!P || video.readyState < 2) return;
  const w = 54, h = Math.round(54 * P.altura / P.largura), base = document.createElement("canvas");
  base.width = w; base.height = h;
  const bx = base.getContext("2d", { willReadFrequently: true }); bx.drawImage(video, 0, 0, w, h);
  const orig = bx.getImageData(0, 0, w, h);
  document.querySelectorAll("[data-filtro] canvas").forEach((cv) => {
    const id = cv.parentElement.dataset.filtro, p = paramsDe({ filtro: id, intensidade: 100 }, true), c = curvas(p);
    cv.width = w; cv.height = h;
    const img = new ImageData(new Uint8ClampedArray(orig.data), w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const o = corDoPixel(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, c, null, 0); d[i] = o[0] * 255; d[i + 1] = o[1] * 255; d[i + 2] = o[2] * 255; }
    cv.getContext("2d").putImageData(img, 0, 0);
  });
}

// ---------------------------------------------------------------- correção automática
async function correcaoAutomatica() {
  const v = document.createElement("video"); v.muted = true; v.src = video.currentSrc || video.src; v.preload = "auto";
  await new Promise((ok) => { v.onloadeddata = ok; v.onerror = ok; });
  const cv = document.createElement("canvas"); cv.width = 64; cv.height = 114;
  const x = cv.getContext("2d", { willReadFrequently: true });
  let sr = 0, sg = 0, sb = 0, n = 0; const lum = [];
  for (let k = 1; k <= 8; k++) {
    v.currentTime = (P.duracao * k) / 9;
    await new Promise((ok) => { v.onseeked = ok; setTimeout(ok, 1500); });
    x.drawImage(v, 0, 0, 64, 114);
    const d = x.getImageData(0, 0, 64, 114).data;
    for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255; sr += r; sg += g; sb += b; n++; lum.push(0.2126 * r + 0.7152 * g + 0.0722 * b); }
  }
  v.removeAttribute("src");
  if (!n) return null;
  lum.sort((a, b) => a - b);
  const mr = sr / n, mg = sg / n, mb = sb / n, ml = lum[lum.length >> 1], p2 = lum[Math.floor(lum.length * 0.02)], p98 = lum[Math.floor(lum.length * 0.98)];
  return {
    brilho: Math.round(clamp((0.47 - ml) * 220, -60, 60)),
    contraste: Math.round(clamp((0.8 - (p98 - p2)) * 120, -20, 45)),
    temperatura: Math.round(clamp((mb - mr) * 300, -60, 60)),
    tom: Math.round(clamp((mg - (mr + mb) / 2) * 300, -40, 40)),
  };
}

// ---------------------------------------------------------------- painel
(function montarPainelCor() {
  $("gradeFiltros").innerHTML = FILTROS.map(([id, nome]) => `<button data-filtro="${id}"><canvas></canvas><span>${nome}</span></button>`).join("");
  $("ajustesCor").innerHTML = AJUSTES.map(([k, nome, mn, mx]) =>
    `<label>${nome} <input type="range" id="cor_${k}" data-cor="${k}" min="${mn}" max="${mx}" step="1" value="0"><output>0</output></label>`).join("");
})();
document.querySelectorAll("[data-filtro]").forEach((b) => b.addEventListener("click", () => {
  if (!P) return; marcar(true); P.cor.filtro = b.dataset.filtro; sincronizarCor(); salvar();
}));
document.querySelectorAll("[data-cor]").forEach((inp) => inp.addEventListener("input", () => {
  if (!P) return; marcar(); P.cor[inp.dataset.cor] = Number(inp.value); salvar();
}));
$("corIntensidade").addEventListener("input", (e) => { if (!P) return; marcar(); P.cor.intensidade = Number(e.target.value); salvar(); });
$("corLutIntensidade").addEventListener("input", (e) => { if (!P) return; marcar(); P.cor.lutIntensidade = Number(e.target.value); salvar(); });
$("btnCorAuto").addEventListener("click", async () => {
  if (!P) return;
  status("Analisando a cor do vídeo…");
  const r = await correcaoAutomatica();
  if (!r) return status("Não consegui analisar o vídeo.");
  marcar(true); Object.assign(P.cor, r); sincronizarCor(); salvar();
  status(`Correção automática: brilho ${r.brilho}, contraste ${r.contraste}, temperatura ${r.temperatura}, tom ${r.tom}. Ajuste à vontade.`);
});
$("btnCorZerar").addEventListener("click", () => {
  if (!P) return; marcar(true);
  const { lut, lutIntensidade } = P.cor; P.cor = { ...JSON.parse(JSON.stringify(PADRAO.cor)), lut, lutIntensidade };
  sincronizarCor(); salvar();
});
const ad = $("btnAntesDepois");
["pointerdown"].forEach((ev) => ad.addEventListener(ev, () => { antesDepois = true; ad.classList.add("ativo"); }));
["pointerup", "pointerleave"].forEach((ev) => ad.addEventListener(ev, () => { antesDepois = false; ad.classList.remove("ativo"); }));
$("arquivoLut").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f || !P) return;
  try {
    const txt = await f.text(); lutUsuario = lerCube(txt);
    await api("/api/lut/" + P.id, new Blob([txt]));
    marcar(true); P.cor.lut = f.name; sincronizarCor(); salvar();
    status(`LUT "${f.name}" aplicado (${lutUsuario.N}×${lutUsuario.N}×${lutUsuario.N}).`);
  } catch (err) { alert(err.message); }
  e.target.value = "";
});
$("btnLutRemover").addEventListener("click", () => { if (!P) return; marcar(true); P.cor.lut = ""; lutUsuario = null; sincronizarCor(); salvar(); });
async function carregarLutUsuario() {
  lutUsuario = null;
  if (!P || !P.cor.lut) return;
  try { lutUsuario = lerCube(await (await fetch("/lut/" + P.id)).text()); } catch (e) { lutUsuario = null; }
  corChave = "";
}
function sincronizarCor() {
  if (!P) return;
  document.querySelectorAll("[data-filtro]").forEach((b) => b.classList.toggle("ativo", b.dataset.filtro === P.cor.filtro));
  document.querySelectorAll("[data-cor]").forEach((inp) => { inp.value = P.cor[inp.dataset.cor] || 0; inp.nextElementSibling.textContent = inp.value; });
  $("corIntensidade").value = P.cor.intensidade; $("corLutIntensidade").value = P.cor.lutIntensidade;
  $("nomeLut").textContent = P.cor.lut ? "🎨 " + P.cor.lut : "Nenhum LUT.";
  $("btnLutRemover").disabled = !P.cor.lut;
  atualizarSaidas();
}

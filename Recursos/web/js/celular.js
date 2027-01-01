/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Modo celular: liga o acesso pelo Wi-Fi e mostra o QR code com a senha. */
"use strict";

function desenharQR(texto) {
  const cv = $("celQR"), x = cv.getContext("2d"), { QRCode, nivel } = window.QRCodeLib;
  const q = new QRCode(-1, nivel.M); q.addData(texto); q.make();
  const n = q.getModuleCount(), margem = 4, tam = cv.width / (n + margem * 2);
  x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = "#111";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect(Math.floor((c + margem) * tam), Math.floor((r + margem) * tam), Math.ceil(tam), Math.ceil(tam));
}
function mostrarCelular(info) {
  $("celAtivo").checked = !!info.ativo; $("celInfo").hidden = !info.ativo;
  if (!info.ativo) return;
  $("celUrl").textContent = info.url; $("celPin").textContent = info.pin;
  try { desenharQR(info.link); } catch (e) { console.warn("QR", e); }
}
$("btnCelular").addEventListener("click", async () => {
  $("modalCelular").hidden = false;
  try { mostrarCelular(await api("/api/celular")); } catch (e) { alert(e.message); }
});
$("celAtivo").addEventListener("change", async (e) => {
  try { mostrarCelular(await api("/api/celular", { ativo: e.target.checked })); }
  catch (err) { alert("Não consegui ligar o modo celular: " + err.message); e.target.checked = false; }
});
$("celNovoPin").addEventListener("click", async () => { mostrarCelular(await api("/api/celular", { ativo: true, novoPin: true })); });
$("celFechar").addEventListener("click", () => ($("modalCelular").hidden = true));
// no celular o botão não aparece
api("/api/celular").then((i) => { if (!i.local) $("btnCelular").style.display = "none"; }).catch(() => {});

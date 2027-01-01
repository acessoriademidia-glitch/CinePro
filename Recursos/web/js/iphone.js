/* CinePro © 2026 Antonio Gomes de Souza. Todos os direitos reservados. */
/* Ajustes do app do iPhone: barra em cima do vídeo para excluir/editar o que está selecionado
   (card, legenda, logo ou zoom) — no celular não tem a tecla Delete. */
"use strict";
(function () {
  const tela = $("tela");
  const barra = document.createElement("div");
  barra.className = "barra-sel"; barra.id = "barraSel"; barra.hidden = true;
  barra.innerHTML = '<button id="bsEditar" title="Editar">✎</button>' +
    '<button id="bsExcluir" class="perigo">🗑<span class="txt"> Excluir</span></button><button id="bsFechar" title="Tirar a seleção">✕</button>';
  tela.appendChild(barra);
  // toques na barra não podem virar "arrastar" na prévia
  ["pointerdown", "mousedown", "touchstart"].forEach((ev) => barra.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));

  function elementoSel() { return sel && sel.tipo === "elemento" ? P.elementos.find((e) => e.id === sel.id) : null; }

  function atualizarBarraSel() {
    if (!P || !sel) { barra.hidden = true; return; }
    let exc = "Excluir";
    if (sel.tipo === "legenda") exc = "Apagar frase";
    else if (sel.tipo === "logo") exc = "Tirar logo";
    else if (sel.tipo === "elemento" && !elementoSel()) { barra.hidden = true; return; }
    $("bsExcluir").innerHTML = '🗑<span class="txt"> ' + exc + "</span>"; barra.hidden = false;
  }

  function excluirAtual() {
    if (!P || !sel) return;
    if (sel.tipo === "legenda") { esconderLegendaAtual(); return; }
    if (sel.tipo === "logo") {
      marcar(true); P.logo.ativo = false; sel = null;
      sincronizarPaineis(); montarProps(); salvar();
      status("Logo tirada do vídeo. Para voltar, marque “Mostrar a logo no vídeo” na Fase 2.");
      return;
    }
    excluirSelecionado(); status("Excluído. Toque em ↶ para desfazer.");
  }

  $("bsExcluir").onclick = (e) => { e.stopPropagation(); excluirAtual(); };
  $("bsFechar").onclick = (e) => { e.stopPropagation(); sel = null; montarProps(); desenharElementos(); };
  $("bsEditar").onclick = (e) => {
    e.stopPropagation(); trocarAba("visual");
    setTimeout(() => $("painelProps").scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  // botões extras no painel de propriedades
  function melhorarProps() {
    const p = $("painelProps");
    if (!P || !sel) return;
    if (sel.tipo === "legenda") {
      p.insertAdjacentHTML("beforeend",
        '<div class="botoes"><button class="btn perigo" id="ppApagarFrase">🗑 Apagar a frase deste ponto</button>' +
        '<button class="btn" id="ppListaLeg">📝 Editar ou apagar legendas</button></div>' +
        '<label class="linha"><input type="checkbox" id="ppSemLeg"> Tirar toda a legenda do vídeo</label>');
      $("ppApagarFrase").onclick = excluirAtual;
      $("ppListaLeg").onclick = () => {
        const b = $("listaLegendas"); b.hidden = false; montarListaLegendas();
        b.scrollIntoView({ behavior: "smooth", block: "start" });
      };
      $("ppSemLeg").checked = !P.legenda.ativa;
      $("ppSemLeg").onchange = (e) => { marcar(true); P.legenda.ativa = !e.target.checked; sincronizarPaineis(); salvar(); };
    } else if (sel.tipo === "logo") {
      p.insertAdjacentHTML("beforeend", '<button class="btn perigo largo" id="ppTirarLogo">🗑 Tirar a logo do vídeo</button>');
      $("ppTirarLogo").onclick = excluirAtual;
    } else {
      const h3 = p.querySelector("h3");
      if (h3) {
        h3.insertAdjacentHTML("afterend", '<button class="btn perigo largo" id="ppExcluirTopo">🗑 Excluir ' + (sel.tipo === "zoom" ? "este zoom" : "este card") + "</button>");
        $("ppExcluirTopo").onclick = excluirAtual;
      }
    }
  }

  const original = montarProps;
  montarProps = function () {
    const r = original.apply(this, arguments);
    try { atualizarBarraSel(); melhorarProps(); } catch (e) { console.error(e); }
    return r;
  };
  window.atualizarBarraSel = atualizarBarraSel;
})();

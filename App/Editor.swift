// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import Foundation
import SwiftUI
import AVFoundation
import UIKit
import CineCore

enum Aba: String, CaseIterable, Identifiable {
    case corte, legenda, cards, cor, audio
    var id: String { rawValue }
    var nome: String {
        switch self {
        case .corte: return "Corte"
        case .legenda: return "Legenda"
        case .cards: return "Cards"
        case .cor: return "Cor e logo"
        case .audio: return "Áudio"
        }
    }
    var icone: String {
        switch self {
        case .corte: return "scissors"
        case .legenda: return "captions.bubble"
        case .cards: return "rectangle.on.rectangle"
        case .cor: return "camera.filters"
        case .audio: return "music.note"
        }
    }
}

enum Impacto {
    case visual, frases, cortes, audio, musica
}

@MainActor
final class Editor: ObservableObject {
    @Published var projeto: Projeto
    @Published private(set) var frases: [Frase] = []
    @Published private(set) var mapa: Mapa
    @Published var tempoSaida: Double = 0
    @Published private(set) var tocando = false
    @Published var status: String? = nil
    @Published var erro: String? = nil
    @Published private(set) var miniaturas: [UIImage] = []
    @Published var aba: Aba = .corte
    @Published var painelAberto = true
    @Published var selecao: Alvo? = nil {
        didSet {
            cena.selecionar(selecao)
            refrescar()
        }
    }
    @Published var marcaInicio: Double? = nil
    @Published private(set) var podeDesfazer = false
    @Published private(set) var podeRefazer = false
    @Published private(set) var logo: UIImage? = nil

    // exportação
    @Published var exportando = false
    @Published var progressoExport: Double = 0
    @Published var arquivoExportado: URL? = nil
    @Published var salvoNaGaleria = false

    let player = AVPlayer()
    let cena: Cena
    private var montado: Montado?
    private var observador: Any?
    private var versao = 0
    private var historico: [Projeto] = []
    private var futuro: [Projeto] = []
    private var tarefaSalvar: Task<Void, Never>?
    private var buscando = false
    private var buscaPendente = false
    private var aberto = false

    init(projeto: Projeto) {
        self.projeto = projeto
        let m = Mapa(trechos: Edicao.trechos(duracao: projeto.duracao, cortes: projeto.cortes))
        self.mapa = m
        self.cena = Cena(quadro: Quadro(projeto: projeto, frases: [], logo: nil, versao: 0), mapa: m)
    }

    var tempoFonte: Double { mapa.fonte(deSaida: tempoSaida) }
    var duracaoSaida: Double { mapa.duracaoSaida }

    // MARK: abrir

    func abrir() async {
        guard !aberto else { return }
        aberto = true
        logo = Armazem.logo()
        player.actionAtItemEnd = .pause
        recalcularFrases()
        await recompor(manterFonte: 0)
        observador = player.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 15), queue: .main) { [weak self] t in
            MainActor.assumeIsolated {
                guard let self else { return }
                let s = t.seconds
                if s.isFinite { self.tempoSaida = s }
                let toca = self.player.timeControlStatus != .paused
                if toca != self.tocando { self.tocando = toca }
            }
        }
        carregarMiniaturas()
        if !projeto.transcrito { await transcrever() }
    }

    func fechar() {
        player.pause()
        if let observador { player.removeTimeObserver(observador) }
        observador = nil
        salvarAgora()
    }

    var quadroAtual: Quadro {
        Quadro(projeto: projeto, frases: frases, logo: logo, versao: versao)
    }

    func recalcularFrases() {
        frases = Legendas.frases(projeto.palavras, maxPalavras: projeto.legenda.palavrasPorFrase)
    }

    func atualizarCena() {
        versao += 1
        cena.atualizar(quadroAtual)
        refrescar()
    }

    func recompor(manterFonte tf: Double?) async {
        let alvo = tf ?? tempoFonte
        do {
            let m = try await Montagem.montar(projeto)
            montado = m
            mapa = m.mapa
            versao += 1
            cena.atualizar(quadroAtual, mapa: m.mapa)
            let item = AVPlayerItem(asset: m.composicao)
            item.videoComposition = Montagem.composicaoVideo(m, cena: cena, tamanho: Montagem.tamanhoPrevia, previa: true)
            item.audioMix = Montagem.mixagem(m, projeto)
            player.replaceCurrentItem(with: item)
            let ts = m.mapa.saida(deFonte: alvo)
            tempoSaida = ts
            _ = await player.seek(to: Montagem.tempo(ts), toleranceBefore: .zero, toleranceAfter: .zero)
        } catch {
            erro = error.localizedDescription
        }
    }

    /// Redesenha o quadro parado depois de uma mudança.
    func refrescar() {
        guard !tocando, let item = player.currentItem, let m = montado else { return }
        if buscando {
            buscaPendente = true
            return
        }
        buscando = true
        item.videoComposition = Montagem.composicaoVideo(m, cena: cena, tamanho: Montagem.tamanhoPrevia, previa: true)
        let t = player.currentTime()
        player.seek(to: t, toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
            Task { @MainActor in
                guard let self else { return }
                self.buscando = false
                if self.buscaPendente {
                    self.buscaPendente = false
                    self.refrescar()
                }
            }
        }
    }

    // MARK: tocar

    func tocarPausar() {
        if tocando {
            player.pause()
            tocando = false
            refrescar()
        } else {
            if tempoSaida >= duracaoSaida - 0.05 {
                player.seek(to: .zero)
            }
            player.play()
            tocando = true
        }
    }

    func irParaSaida(_ t: Double) {
        let ts = min(max(0, t), duracaoSaida)
        tempoSaida = ts
        player.seek(to: Montagem.tempo(ts), toleranceBefore: .zero, toleranceAfter: .zero)
    }

    func irParaFonte(_ t: Double) {
        irParaSaida(mapa.saida(deFonte: t))
    }

    // MARK: mudanças com desfazer

    func pontoDeDesfazer() {
        historico.append(projeto)
        if historico.count > 80 { historico.removeFirst() }
        futuro.removeAll()
        podeDesfazer = true
        podeRefazer = false
    }

    func alterar(registrar: Bool = true, _ impacto: Impacto = .visual, _ mudanca: (inout Projeto) -> Void) {
        let tfAntes = tempoFonte
        if registrar { pontoDeDesfazer() }
        mudanca(&projeto)
        aplicar(impacto, tempo: tfAntes)
        agendarSalvar()
    }

    private func aplicar(_ impacto: Impacto, tempo tf: Double) {
        switch impacto {
        case .visual:
            atualizarCena()
        case .frases:
            recalcularFrases()
            atualizarCena()
        case .cortes, .musica:
            recalcularFrases()
            Task { await recompor(manterFonte: tf) }
        case .audio:
            if let m = montado { player.currentItem?.audioMix = Montagem.mixagem(m, projeto) }
        }
    }

    func desfazer() {
        guard let anterior = historico.popLast() else { return }
        futuro.append(projeto)
        projeto = anterior
        podeDesfazer = !historico.isEmpty
        podeRefazer = true
        aplicar(.cortes, tempo: tempoFonte)
        agendarSalvar()
    }

    func refazer() {
        guard let proximo = futuro.popLast() else { return }
        historico.append(projeto)
        projeto = proximo
        podeDesfazer = true
        podeRefazer = !futuro.isEmpty
        aplicar(.cortes, tempo: tempoFonte)
        agendarSalvar()
    }

    func agendarSalvar() {
        tarefaSalvar?.cancel()
        let p = projeto
        tarefaSalvar = Task {
            try? await Task.sleep(nanoseconds: 700_000_000)
            if Task.isCancelled { return }
            Armazem.salvar(p)
        }
    }

    func salvarAgora() {
        tarefaSalvar?.cancel()
        Armazem.salvar(projeto)
    }

    /// Liga um controle da tela a um campo do projeto.
    func vinculo<T>(_ caminho: WritableKeyPath<Projeto, T>, _ impacto: Impacto = .visual, historico: Bool = false) -> Binding<T> {
        Binding(
            get: { self.projeto[keyPath: caminho] },
            set: { novo in self.alterar(registrar: historico, impacto) { $0[keyPath: caminho] = novo } }
        )
    }

    func vinculoCor(_ caminho: WritableKeyPath<Projeto, String>) -> Binding<Color> {
        Binding(
            get: { Color(hex: self.projeto[keyPath: caminho]) },
            set: { novo in self.alterar(registrar: false) { $0[keyPath: caminho] = novo.hex } }
        )
    }

    // MARK: transcrição

    func transcrever() async {
        status = "Preparando a transcrição…"
        do {
            let pals = try await Transcricao.transcrever(video: Armazem.video(projeto), duracao: projeto.duracao) { [weak self] f in
                self?.status = "Transcrevendo… \(Int(f * 100))%"
            }
            alterar(registrar: true, .cortes) { p in
                p.palavras = pals
                p.transcrito = true
                p.cortes = p.cortes.filter { $0.origem == .manual } +
                    Edicao.cortesAutomaticos(palavras: pals, duracao: p.duracao)
            }
            if pals.isEmpty {
                erro = "Não encontrei fala nesse vídeo. Você ainda pode cortar, colocar cards, cor e música."
            } else if projeto.cards.isEmpty {
                let sugestoes = Sugestoes.cards(palavras: projeto.palavras, frases: frases, duracao: projeto.duracao)
                alterar(registrar: false) { $0.cards = sugestoes }
            }
            status = nil
        } catch {
            status = nil
            erro = error.localizedDescription
        }
    }

    // MARK: miniaturas

    func carregarMiniaturas() {
        let url = Armazem.video(projeto)
        let dur = projeto.duracao
        Task {
            let asset = AVURLAsset(url: url)
            let gerador = AVAssetImageGenerator(asset: asset)
            gerador.appliesPreferredTrackTransform = true
            gerador.maximumSize = CGSize(width: 150, height: 150)
            let tol = CMTime(seconds: 0.4, preferredTimescale: 600)
            gerador.requestedTimeToleranceBefore = tol
            gerador.requestedTimeToleranceAfter = tol
            let n = max(6, min(36, Int(dur / 1.5)))
            var imagens: [UIImage] = []
            for i in 0..<n {
                let t = dur * (Double(i) + 0.5) / Double(n)
                if let r = try? await gerador.image(at: Montagem.tempo(t)) {
                    imagens.append(UIImage(cgImage: r.image))
                }
            }
            self.miniaturas = imagens
        }
    }

    // MARK: cortes

    func marcarInicioCorte() {
        marcaInicio = tempoFonte
    }

    func marcarFimCorte() {
        guard let a = marcaInicio else { return }
        let b = tempoFonte
        marcaInicio = nil
        guard abs(b - a) > 0.1 else { return }
        alterar(.cortes) {
            $0.cortes.append(Corte(inicio: min(a, b), fim: max(a, b), origem: .manual, motivo: "corte manual"))
            $0.cortes.sort { $0.inicio < $1.inicio }
        }
    }

    func alternarCorte(_ id: UUID) {
        alterar(.cortes) { p in
            if let i = p.cortes.firstIndex(where: { $0.id == id }) { p.cortes[i].ativo.toggle() }
        }
    }

    func apagarCorte(_ id: UUID) {
        alterar(.cortes) { $0.cortes.removeAll { $0.id == id } }
    }

    func refazerCortesAutomaticos(pausa: Double, vicios: Bool) {
        alterar(.cortes) { p in
            p.cortes = p.cortes.filter { $0.origem == .manual } +
                Edicao.cortesAutomaticos(palavras: p.palavras, duracao: p.duracao, pausaMinima: pausa, removerVicios: vicios)
            p.cortes.sort { $0.inicio < $1.inicio }
        }
    }

    func restaurarTodosCortes() {
        alterar(.cortes) { p in
            for i in p.cortes.indices { p.cortes[i].ativo = false }
        }
    }

    var tempoCortado: Double {
        max(0, projeto.duracao - mapa.duracaoSaida)
    }

    // MARK: cards

    func adicionarCard(_ tipo: TipoCard) {
        let t = min(tempoFonte, max(0, projeto.duracao - 1))
        var card: Card
        switch tipo {
        case .manchete:
            card = Card(tipo: .manchete, titulo: "Seu título aqui", inicio: t, duracao: 3)
        case .numero:
            let n = projeto.cards.filter { $0.tipo == .numero }.count + 1
            card = Card(tipo: .numero, titulo: "Escreva o ponto \(n)", numero: n, inicio: t, duracao: 3)
        case .texto:
            card = Card(tipo: .texto, titulo: "Escreva aqui", inicio: t, duracao: 3)
        case .final:
            card = Card(tipo: .final, titulo: "Segue para mais", texto: "Salve e mande para alguém", inicio: t, duracao: 3)
        }
        let novo = card
        alterar { $0.cards.append(novo) }
        selecao = .card(novo.id)
    }

    func sugerirCards() {
        let s = Sugestoes.cards(palavras: projeto.palavras, frases: frases, duracao: projeto.duracao)
        alterar { $0.cards = s }
    }

    func card(_ id: UUID) -> Card? { projeto.cards.first { $0.id == id } }

    func vinculoCard<T>(_ id: UUID, _ caminho: WritableKeyPath<Card, T>, padrao: T) -> Binding<T> {
        Binding(
            get: { self.card(id)?[keyPath: caminho] ?? padrao },
            set: { novo in
                self.alterar(registrar: false) { p in
                    if let i = p.cards.firstIndex(where: { $0.id == id }) { p.cards[i][keyPath: caminho] = novo }
                }
            }
        )
    }

    func vinculoCorCard(_ id: UUID, _ caminho: WritableKeyPath<Card, String>) -> Binding<Color> {
        Binding(
            get: { Color(hex: self.card(id)?[keyPath: caminho] ?? "#FFFFFF") },
            set: { novo in
                self.alterar(registrar: false) { p in
                    if let i = p.cards.firstIndex(where: { $0.id == id }) { p.cards[i][keyPath: caminho] = novo.hex }
                }
            }
        )
    }

    func apagarCard(_ id: UUID) {
        if selecao == .card(id) { selecao = nil }
        alterar { $0.cards.removeAll { $0.id == id } }
    }

    func moverCardParaAgora(_ id: UUID) {
        let t = tempoFonte
        alterar { p in
            if let i = p.cards.firstIndex(where: { $0.id == id }) { p.cards[i].inicio = t }
        }
    }

    // MARK: legendas

    /// Frases de todas as palavras (inclusive as escondidas), para a lista de edição.
    var frasesParaLista: [Frase] {
        var todas = projeto.palavras
        for i in todas.indices { todas[i].oculta = false }
        return Legendas.frases(todas, maxPalavras: projeto.legenda.palavrasPorFrase)
    }

    func textoFrase(_ f: Frase) -> String {
        f.indices.map { projeto.palavras[$0].texto }.joined(separator: " ")
    }

    func fraseOculta(_ f: Frase) -> Bool {
        f.indices.allSatisfy { projeto.palavras[$0].oculta }
    }

    func alternarOculta(_ f: Frase) {
        let esconder = !fraseOculta(f)
        alterar(.frases) { p in
            for i in f.indices where i < p.palavras.count { p.palavras[i].oculta = esconder }
        }
    }

    func editarFrase(_ f: Frase, texto: String) {
        guard let a = f.indices.first, let b = f.indices.last, b < projeto.palavras.count else { return }
        let partes = texto.split(whereSeparator: { $0.isWhitespace }).map(String.init)
        alterar(.frases) { p in
            if partes.count == f.indices.count {
                for (k, i) in f.indices.enumerated() { p.palavras[i].texto = partes[k] }
            } else {
                let ini = p.palavras[a].inicio
                let fim = p.palavras[b].fim
                let passo = (fim - ini) / Double(max(1, partes.count))
                let novas = partes.enumerated().map { k, s in
                    Palavra(texto: s, inicio: ini + passo * Double(k), fim: ini + passo * Double(k + 1))
                }
                p.palavras.replaceSubrange(a...b, with: novas)
            }
        }
    }

    // MARK: arrastar no vídeo

    func alvoEm(_ ponto: CGPoint) -> Alvo? {
        let rets = cena.retangulos()
        let folga: CGFloat = -0.03
        if let r = rets[.logo], r.insetBy(dx: folga, dy: folga).contains(ponto) { return .logo }
        for c in projeto.cards.reversed() {
            if let r = rets[.card(c.id)], r.insetBy(dx: folga, dy: folga).contains(ponto) { return .card(c.id) }
        }
        if let r = rets[.legenda], r.insetBy(dx: folga, dy: folga).contains(ponto) { return .legenda }
        return nil
    }

    func posicao(_ a: Alvo) -> CGPoint {
        switch a {
        case .legenda: return CGPoint(x: projeto.legenda.posX, y: projeto.legenda.posY)
        case .logo: return CGPoint(x: projeto.logo.posX, y: projeto.logo.posY)
        case .card(let id):
            let c = card(id)
            return CGPoint(x: c?.posX ?? 0.5, y: c?.posY ?? 0.5)
        }
    }

    func mover(_ a: Alvo, para pt: CGPoint) {
        let x = Double(min(0.98, max(0.02, pt.x)))
        let y = Double(min(0.98, max(0.02, pt.y)))
        alterar(registrar: false) { p in
            switch a {
            case .legenda:
                p.legenda.posX = x
                p.legenda.posY = y
            case .logo:
                p.logo.posX = x
                p.logo.posY = y
            case .card(let id):
                if let i = p.cards.firstIndex(where: { $0.id == id }) {
                    p.cards[i].posX = x
                    p.cards[i].posY = y
                }
            }
        }
    }

    func escala(_ a: Alvo) -> Double {
        switch a {
        case .legenda: return projeto.legenda.tamanho
        case .logo: return projeto.logo.tamanho
        case .card(let id): return card(id)?.escala ?? 1
        }
    }

    func definirEscala(_ a: Alvo, _ v: Double) {
        alterar(registrar: false) { p in
            switch a {
            case .legenda: p.legenda.tamanho = min(2.2, max(0.5, v))
            case .logo: p.logo.tamanho = min(0.6, max(0.05, v))
            case .card(let id):
                if let i = p.cards.firstIndex(where: { $0.id == id }) { p.cards[i].escala = min(1.6, max(0.6, v)) }
            }
        }
    }

    func escolherAba(_ nova: Aba) {
        if nova == aba {
            painelAberto.toggle()
            return
        }
        aba = nova
        painelAberto = true
        switch nova {
        case .legenda: selecao = .legenda
        case .cards:
            if case .card? = selecao {} else { selecao = nil }
        case .cor: selecao = projeto.logo.ligado ? .logo : nil
        default: selecao = nil
        }
    }

    func selecionarNoVideo(_ a: Alvo) {
        selecao = a
        painelAberto = true
        switch a {
        case .legenda: aba = .legenda
        case .logo: aba = .cor
        case .card: aba = .cards
        }
    }

    // MARK: logo e música

    func definirLogo(_ dados: Data) {
        Armazem.salvarLogo(dados)
        logo = Armazem.logo()
        alterar { $0.logo.ligado = true }
        selecao = .logo
    }

    func importarMusica(_ url: URL) {
        let acesso = url.startAccessingSecurityScopedResource()
        defer { if acesso { url.stopAccessingSecurityScopedResource() } }
        let ext = url.pathExtension.isEmpty ? "m4a" : url.pathExtension.lowercased()
        let nome = "musica-\(UUID().uuidString.prefix(6)).\(ext)"
        let destino = Armazem.pasta(projeto.id).appendingPathComponent(nome)
        do {
            try FileManager.default.copyItem(at: url, to: destino)
            if let antiga = Armazem.musica(projeto) { try? FileManager.default.removeItem(at: antiga) }
            let titulo = url.deletingPathExtension().lastPathComponent
            alterar(.musica) {
                $0.audio.musica = nome
                $0.audio.nomeMusica = titulo
            }
        } catch {
            erro = "Não consegui usar essa música: \(error.localizedDescription)"
        }
    }

    func removerMusica() {
        alterar(.musica) {
            $0.audio.musica = nil
            $0.audio.nomeMusica = nil
        }
    }

    // MARK: exportar

    func exportar() async {
        player.pause()
        tocando = false
        salvarAgora()
        exportando = true
        progressoExport = 0
        arquivoExportado = nil
        salvoNaGaleria = false
        do {
            let url = try await Montagem.exportar(projeto, frases: frases, logo: logo) { [weak self] f in
                self?.progressoExport = f
            }
            arquivoExportado = url
            try await Montagem.salvarNaGaleria(url)
            salvoNaGaleria = true
        } catch {
            erro = error.localizedDescription
        }
        exportando = false
    }
}

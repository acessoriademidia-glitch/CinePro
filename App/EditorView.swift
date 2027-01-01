// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import SwiftUI
import AVFoundation
import UIKit
import CineCore

final class CamadaPlayer: UIView {
    override class var layerClass: AnyClass { AVPlayerLayer.self }
    var camada: AVPlayerLayer { layer as! AVPlayerLayer }
}

struct VisorPlayer: UIViewRepresentable {
    let player: AVPlayer
    func makeUIView(context: Context) -> CamadaPlayer {
        let v = CamadaPlayer()
        v.camada.player = player
        v.camada.videoGravity = .resizeAspect
        v.backgroundColor = .black
        return v
    }
    func updateUIView(_ v: CamadaPlayer, context: Context) {
        if v.camada.player !== player { v.camada.player = player }
    }
}

/// Margens da tela (relógio/Wi‑Fi em cima, barrinha de início embaixo) lidas direto do iPhone.
enum Janela {
    @MainActor static var margens: UIEdgeInsets {
        let cenas = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let janelas = cenas.flatMap { $0.windows }
        let janela = janelas.first { $0.isKeyWindow } ?? janelas.first
        var m = janela?.safeAreaInsets ?? .zero
        let barra = cenas.first?.statusBarManager?.statusBarFrame.height ?? 0
        m.top = max(m.top, barra, 24)
        if m.top > 30 { m.bottom = max(m.bottom, 20) }
        return m
    }
}

struct EditorView: View {
    @StateObject private var ed: Editor
    @Environment(\.dismiss) private var fechar
    @State private var renomeando = false
    @State private var novoNome = ""
    @State private var mostrarExportar = false

    init(projeto: Projeto) {
        _ed = StateObject(wrappedValue: Editor(projeto: projeto))
    }

    var body: some View {
        // Alturas fixas calculadas pela tela: nada passa por baixo da barra de status nem da barra de início.
        GeometryReader { geo in
            let margem = Janela.margens
            let topo = max(geo.safeAreaInsets.top, margem.top)
            let baixo = max(geo.safeAreaInsets.bottom, margem.bottom)
            let altura = geo.size.height + geo.safeAreaInsets.top + geo.safeAreaInsets.bottom - topo - baixo
            let alturaTopo: CGFloat = 52
            let alturaControles: CGFloat = 56
            let alturaLinha: CGFloat = 62
            let alturaAbas: CGFloat = 56
            let alturaPainel: CGFloat = ed.painelAberto ? min(236, max(150, altura * 0.28)) : 0
            let alturaVideo = max(140, altura - alturaTopo - alturaControles - alturaLinha - alturaAbas - alturaPainel)
            VStack(spacing: 0) {
                Color.clear.frame(height: topo)
                barraTopo
                    .frame(height: alturaTopo)
                VisorEditavel(ed: ed)
                    .frame(maxWidth: .infinity)
                    .frame(height: alturaVideo)
                    .padding(.horizontal, 12)
                controles
                    .frame(height: alturaControles)
                LinhaTempo(ed: ed)
                    .frame(height: alturaLinha)
                    .padding(.horizontal, 10)
                if ed.painelAberto {
                    Painel(ed: ed)
                        .frame(height: alturaPainel)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                }
                barraAbas
                    .frame(height: alturaAbas)
                Color(hex: "#120E1C").frame(height: baixo)
            }
            .frame(width: geo.size.width + geo.safeAreaInsets.leading + geo.safeAreaInsets.trailing,
                   height: geo.size.height + geo.safeAreaInsets.top + geo.safeAreaInsets.bottom, alignment: .top)
            .clipped()
            .ignoresSafeArea()
        }
        .ignoresSafeArea()
        .background(Tema.fundo.ignoresSafeArea())
        .animation(.easeOut(duration: 0.2), value: ed.painelAberto)
        .task { await ed.abrir() }
        .alert("Aviso", isPresented: Binding(get: { ed.erro != nil }, set: { if !$0 { ed.erro = nil } })) {
            Button("OK", role: .cancel) {}
        } message: { Text(ed.erro ?? "") }
        .alert("Nome do projeto", isPresented: $renomeando) {
            TextField("Nome", text: $novoNome)
            Button("Salvar") {
                let n = novoNome.trimmingCharacters(in: .whitespaces)
                if !n.isEmpty { ed.alterar { $0.nome = n } }
            }
            Button("Cancelar", role: .cancel) {}
        }
        .sheet(isPresented: $mostrarExportar) {
            ExportarView(ed: ed)
                .presentationDetents([.large])
                .interactiveDismissDisabled(ed.exportando)
        }
    }

    var barraTopo: some View {
        HStack(spacing: 10) {
            Button {
                ed.fechar()
                fechar()
            } label: {
                Image(systemName: "chevron.left").font(.system(size: 17, weight: .semibold))
                    .frame(width: 36, height: 36).background(Tema.cartao2, in: RoundedRectangle(cornerRadius: 12))
            }
            Button {
                novoNome = ed.projeto.nome
                renomeando = true
            } label: {
                Text(ed.projeto.nome).font(.system(size: 15, weight: .bold)).lineLimit(1).truncationMode(.tail).foregroundStyle(.white)
            }
            Spacer(minLength: 4)
            Button { ed.desfazer() } label: { Image(systemName: "arrow.uturn.backward").frame(width: 34, height: 36) }
                .disabled(!ed.podeDesfazer)
            Button { ed.refazer() } label: { Image(systemName: "arrow.uturn.forward").frame(width: 34, height: 36) }
                .disabled(!ed.podeRefazer)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 6)
    }

    var controles: some View {
        HStack {
            Text("\(formatarTempo(ed.tempoSaida)) / \(formatarTempo(ed.duracaoSaida))")
                .font(.system(size: 13, design: .monospaced)).foregroundStyle(Tema.apagado)
                .frame(width: 130, alignment: .leading)
            Spacer()
            Button { ed.tocarPausar() } label: {
                Image(systemName: ed.tocando ? "pause.fill" : "play.fill")
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(.black)
                    .frame(width: 40, height: 40)
                    .background(Color.white, in: Circle())
            }
            Spacer()
            Button {
                mostrarExportar = true
                Task { await ed.exportar() }
            } label: {
                Label("Exportar", systemImage: "square.and.arrow.up")
            }
            .buttonStyle(BotaoPrincipal())
            .disabled(ed.status != nil)
            .frame(width: 130, alignment: .trailing)
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 6)
    }

    var barraAbas: some View {
        HStack(spacing: 0) {
            ForEach(Aba.allCases) { a in
                Button { ed.escolherAba(a) } label: {
                    VStack(spacing: 4) {
                        Image(systemName: a.icone).font(.system(size: 19))
                        Text(a.nome).font(.system(size: 10.5, weight: .medium))
                    }
                    .foregroundStyle(ed.aba == a ? Color(hex: "#E3B8FF") : Tema.apagado)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                }
                .buttonStyle(.plain)
            }
        }
        .background(Color(hex: "#120E1C").ignoresSafeArea(edges: .bottom))
        .overlay(Rectangle().fill(Color(hex: "#241D36")).frame(height: 1), alignment: .top)
    }
}

/// Vídeo com legenda, cards e logo que dá para arrastar e aumentar com os dedos.
struct VisorEditavel: View {
    @ObservedObject var ed: Editor
    @State private var alvoArraste: Alvo? = nil
    @State private var deslocamento: CGSize = .zero
    @State private var comecou = false
    @State private var moveu = false
    @State private var escalaBase: Double? = nil

    var body: some View {
        VisorPlayer(player: ed.player)
            .aspectRatio(9.0 / 16.0, contentMode: .fit)
            .clipShape(RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color(hex: "#2E2347")))
            .overlay {
                GeometryReader { geo in
                    Color.clear
                        .contentShape(Rectangle())
                        .gesture(arrastar(geo.size))
                        .simultaneousGesture(pinca)
                }
            }
            .overlay {
                if let s = ed.status {
                    VStack(spacing: 10) {
                        ProgressView().tint(.white)
                        Text(s).font(.system(size: 14, weight: .semibold)).multilineTextAlignment(.center)
                    }
                    .padding(18)
                    .background(Color.black.opacity(0.7), in: RoundedRectangle(cornerRadius: 16))
                }
            }
    }

    func normal(_ p: CGPoint, _ tam: CGSize) -> CGPoint {
        CGPoint(x: p.x / max(1, tam.width), y: p.y / max(1, tam.height))
    }

    func arrastar(_ tam: CGSize) -> some Gesture {
        DragGesture(minimumDistance: 0)
            .onChanged { v in
                let pt = normal(v.location, tam)
                if !comecou {
                    comecou = true
                    moveu = false
                    let ini = normal(v.startLocation, tam)
                    alvoArraste = ed.alvoEm(ini)
                    if let a = alvoArraste {
                        let pos = ed.posicao(a)
                        deslocamento = CGSize(width: pos.x - ini.x, height: pos.y - ini.y)
                        ed.pontoDeDesfazer()
                        if ed.selecao != a { ed.selecionarNoVideo(a) }
                    }
                }
                if hypot(v.translation.width, v.translation.height) > 6 { moveu = true }
                if let a = alvoArraste, moveu {
                    ed.mover(a, para: CGPoint(x: pt.x + deslocamento.width, y: pt.y + deslocamento.height))
                }
            }
            .onEnded { _ in
                if alvoArraste == nil && !moveu { ed.tocarPausar() }
                comecou = false
                alvoArraste = nil
                moveu = false
            }
    }

    var pinca: some Gesture {
        MagnifyGesture()
            .onChanged { v in
                guard let sel = ed.selecao else { return }
                if escalaBase == nil {
                    escalaBase = ed.escala(sel)
                    ed.pontoDeDesfazer()
                }
                ed.definirEscala(sel, (escalaBase ?? 1) * Double(v.magnification))
            }
            .onEnded { _ in escalaBase = nil }
    }
}

/// Linha do tempo do vídeo original, com os cortes em vermelho.
struct LinhaTempo: View {
    @ObservedObject var ed: Editor
    @State private var zoom: CGFloat = 1

    var body: some View {
        HStack(spacing: 6) {
            GeometryReader { geo in
                let largura = max(1, geo.size.width * zoom)
                let dur = max(0.1, ed.projeto.duracao)
                let px = largura / CGFloat(dur)
                ScrollView(.horizontal, showsIndicators: false) {
                    ZStack(alignment: .topLeading) {
                        HStack(spacing: 0) {
                            ForEach(Array(ed.miniaturas.enumerated()), id: \.offset) { _, img in
                                Image(uiImage: img).resizable().scaledToFill()
                                    .frame(width: largura / CGFloat(max(1, ed.miniaturas.count)), height: 42)
                                    .clipped()
                            }
                        }
                        .frame(width: largura, height: 42, alignment: .leading)
                        .background(Tema.cartao2)
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                        .offset(y: 4)

                        ForEach(ed.projeto.cortes) { c in
                            Rectangle()
                                .fill(c.ativo ? Color(hex: "#FF3B5C").opacity(0.55) : Color.clear)
                                .overlay(Rectangle().stroke(c.ativo ? Color(hex: "#FF3B5C") : Color.white.opacity(0.5),
                                                            style: StrokeStyle(lineWidth: 1, dash: c.ativo ? [] : [3, 2])))
                                .frame(width: max(2, CGFloat(c.duracao) * px), height: 42)
                                .offset(x: CGFloat(c.inicio) * px, y: 4)
                                .allowsHitTesting(false)
                        }

                        // falas
                        Canvas { ctx, tam in
                            for p in ed.projeto.palavras where !p.oculta {
                                let r = CGRect(x: CGFloat(p.inicio) * px, y: 0, width: max(1, CGFloat(p.fim - p.inicio) * px - 1), height: tam.height)
                                ctx.fill(Path(roundedRect: r, cornerRadius: 1.5), with: .color(Tema.roxo.opacity(0.9)))
                            }
                        }
                        .frame(width: largura, height: 6)
                        .offset(y: 50)
                        .allowsHitTesting(false)

                        if let m = ed.marcaInicio {
                            Rectangle().fill(Color.yellow).frame(width: 3, height: 54)
                                .offset(x: CGFloat(m) * px - 1.5)
                                .allowsHitTesting(false)
                        }
                        Rectangle().fill(Color.white).frame(width: 2, height: 58)
                            .shadow(radius: 2)
                            .offset(x: CGFloat(ed.tempoFonte) * px - 1)
                            .allowsHitTesting(false)
                    }
                    .frame(width: largura, height: 58, alignment: .topLeading)
                    .contentShape(Rectangle())
                    .onTapGesture(coordinateSpace: .local) { p in
                        ed.irParaFonte(Double(p.x / px))
                    }
                    .highPriorityGesture(
                        DragGesture(minimumDistance: 2).onChanged { v in
                            ed.irParaFonte(Double(max(0, v.location.x) / px))
                        },
                        including: zoom > 1.01 ? .subviews : .all
                    )
                }
            }
            VStack(spacing: 4) {
                Button { zoom = min(8, zoom * 2) } label: { Image(systemName: "plus.magnifyingglass") }
                Button { zoom = max(1, zoom / 2) } label: { Image(systemName: "minus.magnifyingglass") }
            }
            .font(.system(size: 15))
            .foregroundStyle(Tema.apagado)
        }
    }
}

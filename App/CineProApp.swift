// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import SwiftUI
import PhotosUI
import AVFoundation
import CineCore

@main
struct CineProApp: App {
    init() {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
    }
    var body: some Scene {
        WindowGroup {
            InicioView()
                .preferredColorScheme(.dark)
                .tint(Tema.roxo)
        }
    }
}

enum Tema {
    static let roxo = Color(hex: "#C04DFF")
    static let azul = Color(hex: "#6A2BFF")
    static let fundo = Color(hex: "#0D0B14")
    static let cartao = Color(hex: "#15111F")
    static let cartao2 = Color(hex: "#221B33")
    static let apagado = Color(hex: "#8F87A6")
    static let gradiente = LinearGradient(colors: [Color(hex: "#D43CFF"), Color(hex: "#6A2BFF")],
                                          startPoint: .topLeading, endPoint: .bottomTrailing)
}

struct BotaoPrincipal: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 16, weight: .bold))
            .foregroundStyle(.white)
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .background(Tema.gradiente, in: RoundedRectangle(cornerRadius: 14))
            .opacity(configuration.isPressed ? 0.75 : 1)
    }
}

struct Chip: View {
    let texto: String
    var icone: String? = nil
    let ligado: Bool
    let acao: () -> Void
    var body: some View {
        Button(action: acao) {
            HStack(spacing: 5) {
                if let icone { Image(systemName: icone) }
                Text(texto)
            }
            .font(.system(size: 13, weight: .semibold))
            .padding(.horizontal, 11)
            .padding(.vertical, 8)
            .foregroundStyle(ligado ? Color.white : Color(hex: "#D8CCF7"))
            .background(ligado ? Color(hex: "#2D1D48") : Tema.cartao2, in: RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(ligado ? Tema.roxo : Color.clear, lineWidth: 1.5))
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Início

struct InicioView: View {
    @State private var projetos: [Projeto] = []
    @State private var escolhido: PhotosPickerItem? = nil
    @State private var importando = false
    @State private var aberto: Projeto? = nil
    @State private var erro: String? = nil
    @State private var paraApagar: Projeto? = nil
    @State private var mostrarSobre = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    cabecalho
                    if !projetos.isEmpty {
                        Text("RECENTES").font(.system(size: 12, weight: .bold)).foregroundStyle(Tema.apagado)
                            .padding(.top, 8)
                        ForEach(projetos) { p in
                            Button { aberto = p } label: { LinhaProjeto(projeto: p) }
                                .buttonStyle(.plain)
                                .contextMenu {
                                    Button(role: .destructive) { paraApagar = p } label: { Label("Apagar", systemImage: "trash") }
                                }
                        }
                    }
                    Text("O QUE ELE FAZ SOZINHO").font(.system(size: 12, weight: .bold)).foregroundStyle(Tema.apagado)
                        .padding(.top, 8)
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                        Recurso(icone: "scissors", texto: "Corta pausas e silêncios")
                        Recurso(icone: "captions.bubble", texto: "Legenda palavra por palavra")
                        Recurso(icone: "rectangle.on.rectangle", texto: "Sugere cards nos momentos certos")
                        Recurso(icone: "camera.filters", texto: "Cor, música e logo")
                    }
                    Text("© 2026 Antonio Gomes de Souza")
                        .font(.footnote).foregroundStyle(Tema.apagado)
                        .frame(maxWidth: .infinity).padding(.top, 20)
                }
                .padding(18)
            }
            .background(Tema.fundo.ignoresSafeArea())
            .navigationTitle("CinePro")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { mostrarSobre = true } label: { Image(systemName: "info.circle") }
                }
            }
        }
        .onAppear { projetos = Armazem.listar() }
        .onChange(of: escolhido) { _, novo in
            guard let novo else { return }
            Task { await importar(novo) }
        }
        .fullScreenCover(item: $aberto, onDismiss: { projetos = Armazem.listar() }) { p in
            EditorView(projeto: p)
        }
        .overlay {
            if importando {
                ZStack {
                    Color.black.opacity(0.6).ignoresSafeArea()
                    VStack(spacing: 12) {
                        ProgressView().controlSize(.large)
                        Text("Trazendo o vídeo da galeria…").font(.headline)
                    }
                    .padding(28)
                    .background(Tema.cartao, in: RoundedRectangle(cornerRadius: 20))
                }
            }
        }
        .alert("Ops", isPresented: Binding(get: { erro != nil }, set: { if !$0 { erro = nil } })) {
            Button("OK", role: .cancel) {}
        } message: { Text(erro ?? "") }
        .confirmationDialog("Apagar este projeto?", isPresented: Binding(get: { paraApagar != nil }, set: { if !$0 { paraApagar = nil } }),
                            titleVisibility: .visible) {
            Button("Apagar", role: .destructive) {
                if let p = paraApagar { Armazem.apagar(p) }
                paraApagar = nil
                projetos = Armazem.listar()
            }
        } message: { Text("O vídeo original continua na sua galeria.") }
        .sheet(isPresented: $mostrarSobre) { SobreView() }
    }

    var cabecalho: some View {
        VStack(alignment: .leading, spacing: 10) {
            Image("LogoApp").resizable().frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 16))
            Text("Edite seu vídeo falado").font(.system(size: 26, weight: .bold))
            Text("Escolha um vídeo da galeria. O app transcreve, corta as pausas e coloca legenda sozinho — tudo no próprio iPhone.")
                .font(.system(size: 14)).foregroundStyle(Color(hex: "#B6A9D6"))
            PhotosPicker(selection: $escolhido, matching: .videos) {
                Label("Novo vídeo da galeria", systemImage: "plus")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(BotaoPrincipal())
            .padding(.top, 6)
        }
        .padding(20)
        .background(
            RadialGradient(colors: [Color(hex: "#3A1470"), Color(hex: "#160F26")], center: .topLeading, startRadius: 0, endRadius: 380),
            in: RoundedRectangle(cornerRadius: 26)
        )
        .overlay(RoundedRectangle(cornerRadius: 26).stroke(Color(hex: "#2E2347")))
    }

    func importar(_ item: PhotosPickerItem) async {
        importando = true
        defer {
            importando = false
            escolhido = nil
        }
        do {
            guard let filme = try await item.loadTransferable(type: FilmeArquivo.self) else {
                erro = "Não consegui abrir esse vídeo."
                return
            }
            let p = try await Armazem.criar(de: filme.url)
            try? FileManager.default.removeItem(at: filme.url)
            projetos = Armazem.listar()
            aberto = p
        } catch {
            erro = "Não consegui abrir esse vídeo: \(error.localizedDescription)"
        }
    }
}

struct Recurso: View {
    let icone: String
    let texto: String
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Image(systemName: icone).font(.system(size: 20)).foregroundStyle(Tema.roxo)
            Text(texto).font(.system(size: 13)).foregroundStyle(Color(hex: "#CFC3EF"))
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(Tema.cartao, in: RoundedRectangle(cornerRadius: 16))
    }
}

struct LinhaProjeto: View {
    let projeto: Projeto
    @State private var capa: UIImage? = nil
    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                Tema.cartao2
                if let capa { Image(uiImage: capa).resizable().scaledToFill() }
            }
            .frame(width: 46, height: 74)
            .clipShape(RoundedRectangle(cornerRadius: 10))
            VStack(alignment: .leading, spacing: 4) {
                Text(projeto.nome).font(.system(size: 15, weight: .semibold)).lineLimit(1)
                Text("\(formatarTempo(projeto.duracao)) · \(projeto.alterado.formatted(date: .abbreviated, time: .shortened))")
                    .font(.system(size: 12.5)).foregroundStyle(Tema.apagado)
            }
            Spacer()
            Image(systemName: "chevron.right").foregroundStyle(Tema.apagado)
        }
        .padding(10)
        .background(Tema.cartao, in: RoundedRectangle(cornerRadius: 18))
        .task {
            let g = AVAssetImageGenerator(asset: AVURLAsset(url: Armazem.video(projeto)))
            g.appliesPreferredTrackTransform = true
            g.maximumSize = CGSize(width: 140, height: 140)
            if let r = try? await g.image(at: CMTime(seconds: 0.5, preferredTimescale: 600)) {
                capa = UIImage(cgImage: r.image)
            }
        }
    }
}

struct SobreView: View {
    @Environment(\.dismiss) private var fechar
    var body: some View {
        NavigationStack {
            List {
                Section {
                    HStack(spacing: 14) {
                        Image("LogoApp").resizable().frame(width: 56, height: 56).clipShape(RoundedRectangle(cornerRadius: 14))
                        VStack(alignment: .leading) {
                            Text("CinePro").font(.headline)
                            Text("Versão \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")")
                                .font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                }
                Section("Direitos autorais") {
                    Text("Copyright © 2026 Antonio Gomes de Souza. Todos os direitos reservados.")
                }
                Section("Privacidade") {
                    Text("Seus vídeos ficam só no seu iPhone. A transcrição usa o reconhecimento de fala da Apple, no próprio aparelho quando disponível.")
                }
                Section("Onde ficam os projetos") {
                    Text("App Arquivos › No meu iPhone › CinePro")
                }
            }
            .navigationTitle("Sobre")
            .toolbar { Button("OK") { fechar() } }
        }
    }
}

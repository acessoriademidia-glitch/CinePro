// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import SwiftUI
import PhotosUI
import UniformTypeIdentifiers
import CineCore

struct Painel: View {
    @ObservedObject var ed: Editor
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                switch ed.aba {
                case .corte: PainelCorte(ed: ed)
                case .legenda: PainelLegenda(ed: ed)
                case .cards: PainelCards(ed: ed)
                case .cor: PainelCor(ed: ed)
                case .audio: PainelAudio(ed: ed)
                }
            }
            .padding(16)
        }
        .background(Tema.cartao)
        .clipShape(UnevenRoundedRectangle(topLeadingRadius: 22, topTrailingRadius: 22))
        .overlay(alignment: .top) {
            // puxador: toque para esconder o painel e ver o vídeo maior
            Button { ed.painelAberto = false } label: {
                Capsule().fill(Color.white.opacity(0.25)).frame(width: 40, height: 5)
                    .frame(width: 90, height: 16)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
    }
}

struct Titulo: View {
    let texto: String
    var detalhe: String? = nil
    var body: some View {
        HStack {
            Text(texto).font(.system(size: 15, weight: .bold))
            Spacer()
            if let detalhe { Text(detalhe).font(.system(size: 12.5)).foregroundStyle(Tema.apagado) }
        }
    }
}

struct Deslizante: View {
    let nome: String
    @Binding var valor: Double
    let faixa: ClosedRange<Double>
    var formato: (Double) -> String = { "\(Int(($0 * 100).rounded()))%" }
    var aoComecar: @MainActor () -> Void = {}
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack {
                Text(nome).font(.system(size: 13)).foregroundStyle(Color(hex: "#CFC3EF"))
                Spacer()
                Text(formato(valor)).font(.system(size: 12.5, design: .monospaced)).foregroundStyle(Tema.apagado)
            }
            Slider(value: $valor, in: faixa, onEditingChanged: { if $0 { aoComecar() } })
        }
    }
}

struct Amostras: View {
    let nome: String
    @Binding var cor: Color
    let opcoes: [String]
    var body: some View {
        HStack(spacing: 9) {
            Text(nome).font(.system(size: 13)).foregroundStyle(Color(hex: "#CFC3EF")).frame(width: 66, alignment: .leading)
            ForEach(opcoes, id: \.self) { h in
                Button { cor = Color(hex: h) } label: {
                    Circle().fill(Color(hex: h)).frame(width: 24, height: 24)
                        .overlay(Circle().stroke(cor.hex == h ? Color.white : Color(hex: "#2A2240"), lineWidth: 2))
                }
                .buttonStyle(.plain)
            }
            ColorPicker("", selection: $cor, supportsOpacity: false).labelsHidden()
        }
    }
}

// MARK: - Corte

struct PainelCorte: View {
    @ObservedObject var ed: Editor
    @State private var pausa: Double = 0.6
    @State private var vicios = false

    var body: some View {
        Titulo(texto: "Cortes", detalhe: "\(ed.projeto.cortes.filter { $0.ativo }.count) cortes · −\(formatarTempoFino(ed.tempoCortado))")
        HStack(spacing: 8) {
            if ed.marcaInicio == nil {
                Button { ed.marcarInicioCorte() } label: { Label("Início do corte", systemImage: "arrow.right.to.line") }
                    .buttonStyle(BotaoPrincipal())
            } else {
                Button { ed.marcarFimCorte() } label: { Label("Fim do corte", systemImage: "scissors") }
                    .buttonStyle(BotaoPrincipal())
                Button("Cancelar") { ed.marcaInicio = nil }
                    .buttonStyle(.bordered)
            }
        }
        Text(ed.marcaInicio == nil
             ? "Pare o vídeo onde começa a parte ruim e toque em “Início do corte”. Depois vá até o fim dela e toque em “Fim do corte”."
             : "Agora toque no play ou arraste a linha do tempo até onde a parte ruim termina.")
            .font(.system(size: 12.5)).foregroundStyle(Tema.apagado)

        if ed.projeto.transcrito && !ed.projeto.palavras.isEmpty {
            Divider().overlay(Color(hex: "#2A2240"))
            Titulo(texto: "Corte automático")
            Deslizante(nome: "Cortar pausas maiores que", valor: $pausa, faixa: 0.3...1.5, formato: { String(format: "%.1f s", $0) })
            Toggle("Cortar vícios (é, hã, tipo, né)", isOn: $vicios).font(.system(size: 13))
            HStack {
                Button("Aplicar") { ed.refazerCortesAutomaticos(pausa: pausa, vicios: vicios) }.buttonStyle(BotaoPrincipal())
                Button("Tirar todos os cortes") { ed.restaurarTodosCortes() }.buttonStyle(.bordered)
            }
        }

        if !ed.projeto.cortes.isEmpty {
            Divider().overlay(Color(hex: "#2A2240"))
            ForEach(ed.projeto.cortes) { c in
                HStack {
                    Button { ed.irParaFonte(max(0, c.inicio - 0.8)) } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(formatarTempoFino(c.inicio)) – \(formatarTempoFino(c.fim))").font(.system(size: 13, weight: .semibold))
                            Text(c.motivo).font(.system(size: 12)).foregroundStyle(Tema.apagado)
                        }
                    }
                    .buttonStyle(.plain)
                    Spacer()
                    Button { ed.alternarCorte(c.id) } label: {
                        Text(c.ativo ? "↺ Voltar" : "✂ Cortar")
                            .font(.system(size: 13, weight: .bold))
                            .foregroundStyle(c.ativo ? Color(hex: "#7DFFB0") : Color(hex: "#FF6B8A"))
                    }
                    if c.origem == .manual {
                        Button { ed.apagarCorte(c.id) } label: { Image(systemName: "trash").foregroundStyle(Tema.apagado) }
                    }
                }
                .padding(10)
                .background(Color(hex: "#1D1729"), in: RoundedRectangle(cornerRadius: 12))
                .opacity(c.ativo ? 1 : 0.6)
            }
        }
    }
}

// MARK: - Legenda

struct PainelLegenda: View {
    @ObservedObject var ed: Editor
    @State private var mostrarLista = false

    var body: some View {
        Titulo(texto: "Legenda", detalhe: "arraste no vídeo · pinça = tamanho")
        Toggle("Mostrar legenda", isOn: ed.vinculo(\.legenda.ligada, historico: true)).font(.system(size: 13))
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(EstiloLegenda.allCases) { e in
                    Chip(texto: e.nome, ligado: ed.projeto.legenda.estilo == e) {
                        ed.alterar { $0.legenda.estilo = e }
                    }
                }
            }
        }
        Group {
            Amostras(nome: "Texto", cor: ed.vinculoCor(\.legenda.corTexto), opcoes: ["#FFFFFF", "#000000", "#FFD21F"])
            Amostras(nome: "Destaque", cor: ed.vinculoCor(\.legenda.corDestaque), opcoes: ["#FFD21F", "#C04DFF", "#FF8A2B", "#3DE0FF", "#7DFFB0"])
            if ed.projeto.legenda.estilo == .caixa || ed.projeto.legenda.estilo == .marcador {
                Amostras(nome: ed.projeto.legenda.estilo == .caixa ? "Caixa" : "Letra", cor: ed.vinculoCor(\.legenda.corCaixa),
                         opcoes: ["#000000", "#FFFFFF", "#6A2BFF"])
            }
        }
        Deslizante(nome: "Tamanho", valor: ed.vinculo(\.legenda.tamanho), faixa: 0.5...2.2, aoComecar: ed.pontoDeDesfazer)
        Stepper("Palavras por vez: \(ed.projeto.legenda.palavrasPorFrase)",
                value: ed.vinculo(\.legenda.palavrasPorFrase, .frases, historico: true), in: 1...6)
            .font(.system(size: 13))
        Toggle("LETRAS MAIÚSCULAS", isOn: ed.vinculo(\.legenda.maiusculas, historico: true)).font(.system(size: 13))
        HStack {
            Button { mostrarLista = true } label: { Label("Editar texto / apagar frases", systemImage: "list.bullet") }
                .buttonStyle(BotaoPrincipal())
            Button { Task { await ed.transcrever() } } label: { Image(systemName: "arrow.clockwise") }
                .buttonStyle(.bordered)
                .disabled(ed.status != nil)
        }
        .sheet(isPresented: $mostrarLista) { ListaFrasesView(ed: ed) }
    }
}

struct ListaFrasesView: View {
    @ObservedObject var ed: Editor
    @Environment(\.dismiss) private var fechar
    @State private var editando: Frase? = nil
    @State private var texto = ""

    var body: some View {
        NavigationStack {
            List {
                if ed.projeto.palavras.isEmpty {
                    Text("Ainda não há legenda. Espere a transcrição terminar.").foregroundStyle(.secondary)
                }
                ForEach(ed.frasesParaLista) { f in
                    let oculta = ed.fraseOculta(f)
                    HStack(alignment: .top) {
                        Button { ed.irParaFonte(f.inicio) } label: {
                            Text(formatarTempo(f.inicio)).font(.system(size: 12, design: .monospaced)).foregroundStyle(Tema.apagado)
                        }
                        .buttonStyle(.plain)
                        Text(ed.textoFrase(f))
                            .strikethrough(oculta)
                            .foregroundStyle(oculta ? Tema.apagado : Color.white)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .contentShape(Rectangle())
                            .onTapGesture {
                                texto = ed.textoFrase(f)
                                editando = f
                            }
                        Button { ed.alternarOculta(f) } label: {
                            Image(systemName: oculta ? "eye.slash" : "trash")
                                .foregroundStyle(oculta ? Tema.apagado : Color(hex: "#FF6B8A"))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .navigationTitle("Frases da legenda")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("OK") { fechar() } }
            .alert("Editar frase", isPresented: Binding(get: { editando != nil }, set: { if !$0 { editando = nil } })) {
                TextField("Texto", text: $texto)
                Button("Salvar") {
                    if let f = editando { ed.editarFrase(f, texto: texto) }
                    editando = nil
                }
                Button("Cancelar", role: .cancel) { editando = nil }
            } message: {
                Text("Toque na lixeira para tirar a frase do vídeo. Toque de novo para ela voltar.")
            }
        }
    }
}

// MARK: - Cards

struct PainelCards: View {
    @ObservedObject var ed: Editor

    var selecionado: UUID? {
        if case .card(let id)? = ed.selecao { return id }
        return nil
    }

    var body: some View {
        Titulo(texto: "Cards", detalhe: "entram no ponto atual do vídeo")
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(TipoCard.allCases) { t in
                    Chip(texto: t.nome, icone: t.icone, ligado: false) { ed.adicionarCard(t) }
                }
                Chip(texto: "Sugerir sozinho", icone: "sparkles", ligado: false) { ed.sugerirCards() }
                    .disabled(ed.projeto.palavras.isEmpty)
            }
        }
        if let id = selecionado, let c = ed.card(id) {
            EditorCard(ed: ed, card: c)
        }
        ForEach(ed.projeto.cards.sorted { $0.inicio < $1.inicio }) { c in
            Button {
                ed.selecao = .card(c.id)
                ed.irParaFonte(c.inicio + 0.5)
            } label: {
                HStack {
                    Image(systemName: c.tipo.icone).foregroundStyle(Color(hex: c.corAcento))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(c.tipo == .numero ? "\(c.numero). \(c.titulo)" : c.titulo).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                        Text("\(formatarTempoFino(c.inicio)) · \(String(format: "%.1f", c.duracao)) s").font(.system(size: 12)).foregroundStyle(Tema.apagado)
                    }
                    Spacer()
                    if selecionado == c.id { Image(systemName: "checkmark.circle.fill").foregroundStyle(Tema.roxo) }
                }
                .padding(10)
                .background(Color(hex: "#1D1729"), in: RoundedRectangle(cornerRadius: 12))
            }
            .buttonStyle(.plain)
        }
    }
}

struct EditorCard: View {
    @ObservedObject var ed: Editor
    let card: Card
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            TextField("Título", text: ed.vinculoCard(card.id, \.titulo, padrao: ""), axis: .vertical)
                .textFieldStyle(.roundedBorder)
            if card.tipo == .final || card.tipo == .texto || card.tipo == .numero {
                TextField("Texto menor (opcional)", text: ed.vinculoCard(card.id, \.texto, padrao: ""), axis: .vertical)
                    .textFieldStyle(.roundedBorder)
            }
            if card.tipo == .numero {
                Stepper("Número: \(card.numero)", value: ed.vinculoCard(card.id, \.numero, padrao: 1), in: 1...20)
                    .font(.system(size: 13))
            }
            Deslizante(nome: "Duração", valor: ed.vinculoCard(card.id, \.duracao, padrao: 3), faixa: 1...10,
                       formato: { String(format: "%.1f s", $0) }, aoComecar: ed.pontoDeDesfazer)
            Amostras(nome: "Cor", cor: ed.vinculoCorCard(card.id, \.corAcento), opcoes: ["#FF8A2B", "#C04DFF", "#FFD21F", "#3DE0FF"])
            Amostras(nome: "Fundo", cor: ed.vinculoCorCard(card.id, \.corCard), opcoes: ["#120E1C", "#FFFFFF", "#1B2A4A"])
            HStack {
                Button { ed.moverCardParaAgora(card.id) } label: { Label("Começar aqui", systemImage: "clock") }
                    .buttonStyle(.bordered)
                Spacer()
                Button(role: .destructive) { ed.apagarCard(card.id) } label: { Label("Apagar", systemImage: "trash") }
                    .buttonStyle(.bordered)
            }
        }
        .padding(12)
        .background(Color(hex: "#1D1729"), in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Tema.roxo.opacity(0.6)))
    }
}

// MARK: - Cor e logo

struct PainelCor: View {
    @ObservedObject var ed: Editor
    @State private var itemLogo: PhotosPickerItem? = nil

    var body: some View {
        Group {
            Titulo(texto: "Cor do vídeo")
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(FiltroCor.allCases) { f in
                        Chip(texto: f.nome, ligado: ed.projeto.cor.filtro == f) { ed.alterar { $0.cor.filtro = f } }
                    }
                }
            }
            if ed.projeto.cor.filtro != .original {
                Deslizante(nome: "Intensidade", valor: ed.vinculo(\.cor.intensidade), faixa: 0...1, aoComecar: ed.pontoDeDesfazer)
            }
            Deslizante(nome: "Brilho", valor: ed.vinculo(\.cor.brilho), faixa: -0.3...0.3,
                       formato: { String(format: "%+.0f", $0 * 100) }, aoComecar: ed.pontoDeDesfazer)
            Deslizante(nome: "Contraste", valor: ed.vinculo(\.cor.contraste), faixa: 0.6...1.6, aoComecar: ed.pontoDeDesfazer)
            Deslizante(nome: "Saturação", valor: ed.vinculo(\.cor.saturacao), faixa: 0...2, aoComecar: ed.pontoDeDesfazer)
        }
        Group {
            Divider().overlay(Color(hex: "#2A2240"))
            Titulo(texto: "Logomarca", detalhe: ed.logo == nil ? nil : "arraste no vídeo")
            HStack(spacing: 12) {
                if let l = ed.logo {
                    Image(uiImage: l).resizable().scaledToFit().frame(width: 44, height: 44)
                        .background(Tema.cartao2, in: RoundedRectangle(cornerRadius: 10))
                }
                PhotosPicker(selection: $itemLogo, matching: .images) {
                    Label(ed.logo == nil ? "Escolher logo" : "Trocar logo", systemImage: "photo")
                }
                .buttonStyle(.bordered)
                if ed.logo != nil {
                    Toggle("Mostrar", isOn: ed.vinculo(\.logo.ligado, historico: true)).font(.system(size: 13))
                }
            }
            .onChange(of: itemLogo) { _, novo in
                guard let novo else { return }
                Task { @MainActor in
                    if let dados = try? await novo.loadTransferable(type: Data.self) { ed.definirLogo(dados) }
                    itemLogo = nil
                }
            }
            if ed.logo != nil && ed.projeto.logo.ligado {
                Deslizante(nome: "Tamanho", valor: ed.vinculo(\.logo.tamanho), faixa: 0.05...0.6, aoComecar: ed.pontoDeDesfazer)
                Deslizante(nome: "Transparência", valor: ed.vinculo(\.logo.opacidade), faixa: 0.2...1, aoComecar: ed.pontoDeDesfazer)
            }
        }
    }
}

// MARK: - Áudio

struct PainelAudio: View {
    @ObservedObject var ed: Editor
    @State private var escolherMusica = false

    var body: some View {
        Titulo(texto: "Som do vídeo")
        Deslizante(nome: "Volume da sua voz", valor: ed.vinculo(\.audio.volumeOriginal, .audio), faixa: 0...1, aoComecar: ed.pontoDeDesfazer)
        Divider().overlay(Color(hex: "#2A2240"))
        Titulo(texto: "Música de fundo")
        if let nome = ed.projeto.audio.nomeMusica {
            HStack {
                Image(systemName: "music.note").foregroundStyle(Tema.roxo)
                Text(nome).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                Spacer()
                Button(role: .destructive) { ed.removerMusica() } label: { Image(systemName: "trash") }
            }
            .padding(10)
            .background(Color(hex: "#1D1729"), in: RoundedRectangle(cornerRadius: 12))
            Deslizante(nome: "Volume da música", valor: ed.vinculo(\.audio.volumeMusica, .audio), faixa: 0...1, aoComecar: ed.pontoDeDesfazer)
        }
        Button { escolherMusica = true } label: {
            Label(ed.projeto.audio.musica == nil ? "Escolher música (app Arquivos)" : "Trocar música", systemImage: "folder")
        }
        .buttonStyle(BotaoPrincipal())
        Text("Dica: salve MP3 ou M4A no app Arquivos (No meu iPhone › CinePro) e escolha aqui. A música repete até o fim e diminui no final.")
            .font(.system(size: 12)).foregroundStyle(Tema.apagado)
            .fileImporter(isPresented: $escolherMusica, allowedContentTypes: [.audio, .mp3, .mpeg4Audio]) { r in
                if case .success(let url) = r { ed.importarMusica(url) }
            }
    }
}

// MARK: - Exportar

struct ExportarView: View {
    @ObservedObject var ed: Editor
    @Environment(\.dismiss) private var fechar

    var body: some View {
        NavigationStack {
            VStack(spacing: 18) {
                VisorPlayer(player: ed.player)
                    .aspectRatio(9.0 / 16.0, contentMode: .fit)
                    .frame(maxHeight: 380)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                if ed.exportando {
                    VStack(alignment: .leading, spacing: 8) {
                        ProgressView(value: ed.progressoExport).tint(Tema.roxo)
                        HStack {
                            Text("Montando vídeo 1080×1920…")
                            Spacer()
                            Text("\(Int(ed.progressoExport * 100))%")
                        }
                        .font(.system(size: 13)).foregroundStyle(Tema.apagado)
                        Text("Deixe o CinePro aberto até terminar.").font(.system(size: 12)).foregroundStyle(Tema.apagado)
                    }
                } else if let url = ed.arquivoExportado {
                    if ed.salvoNaGaleria {
                        Label("Pronto! Salvo na galeria de Fotos.", systemImage: "checkmark.circle.fill")
                            .foregroundStyle(Color(hex: "#8DFFBF"))
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(12)
                            .background(Color(hex: "#13261D"), in: RoundedRectangle(cornerRadius: 14))
                    }
                    ShareLink(item: url) {
                        Label("Compartilhar (Instagram, WhatsApp…)", systemImage: "square.and.arrow.up")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(BotaoPrincipal())
                } else {
                    Text("Não foi possível exportar. Feche e tente de novo.").foregroundStyle(Tema.apagado)
                }
                Spacer()
            }
            .padding(20)
            .background(Tema.fundo.ignoresSafeArea())
            .navigationTitle("Exportar")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                Button("Fechar") { fechar() }.disabled(ed.exportando)
            }
        }
    }
}

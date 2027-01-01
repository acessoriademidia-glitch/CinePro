// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import Foundation

public struct Palavra: Codable, Hashable, Identifiable {
    public var id: UUID
    public var texto: String
    public var inicio: Double
    public var fim: Double
    public var oculta: Bool

    public init(id: UUID = UUID(), texto: String, inicio: Double, fim: Double, oculta: Bool = false) {
        self.id = id
        self.texto = texto
        self.inicio = inicio
        self.fim = fim
        self.oculta = oculta
    }
}

public enum OrigemCorte: String, Codable, Hashable {
    case pausa, vicio, manual
}

public struct Corte: Codable, Hashable, Identifiable {
    public var id: UUID
    public var inicio: Double
    public var fim: Double
    public var ativo: Bool
    public var origem: OrigemCorte
    public var motivo: String

    public init(id: UUID = UUID(), inicio: Double, fim: Double, ativo: Bool = true, origem: OrigemCorte, motivo: String) {
        self.id = id
        self.inicio = inicio
        self.fim = fim
        self.ativo = ativo
        self.origem = origem
        self.motivo = motivo
    }

    public var duracao: Double { max(0, fim - inicio) }
}

public enum EstiloLegenda: String, Codable, CaseIterable, Identifiable {
    case destaque, caixa, marcador, neon, serifa, karaoke, minimal, palavra
    public var id: String { rawValue }
    public var nome: String {
        switch self {
        case .destaque: return "Destaque"
        case .caixa: return "Caixa"
        case .marcador: return "Marcador"
        case .neon: return "Neon"
        case .serifa: return "Serifa itálica"
        case .karaoke: return "Karaokê"
        case .minimal: return "Minimal"
        case .palavra: return "Palavra única"
        }
    }
}

public struct ConfigLegenda: Codable, Hashable {
    public var ligada: Bool = true
    public var estilo: EstiloLegenda = .destaque
    public var corTexto: String = "#FFFFFF"
    public var corDestaque: String = "#FFD21F"
    public var corCaixa: String = "#000000"
    public var tamanho: Double = 1.0
    public var posX: Double = 0.5
    public var posY: Double = 0.70
    public var maiusculas: Bool = true
    public var palavrasPorFrase: Int = 3
    public init() {}
}

public enum TipoCard: String, Codable, CaseIterable, Identifiable {
    case manchete, numero, texto, final
    public var id: String { rawValue }
    public var nome: String {
        switch self {
        case .manchete: return "Manchete"
        case .numero: return "Número"
        case .texto: return "Texto"
        case .final: return "Chamada final"
        }
    }
    public var icone: String {
        switch self {
        case .manchete: return "textformat.size"
        case .numero: return "1.circle"
        case .texto: return "text.bubble"
        case .final: return "hand.tap"
        }
    }
}

public struct Card: Codable, Hashable, Identifiable {
    public var id: UUID
    public var tipo: TipoCard
    public var titulo: String
    public var texto: String
    public var numero: Int
    public var inicio: Double
    public var duracao: Double
    public var posX: Double
    public var posY: Double
    public var escala: Double
    public var corAcento: String
    public var corCard: String

    public init(id: UUID = UUID(), tipo: TipoCard, titulo: String, texto: String = "", numero: Int = 1,
                inicio: Double, duracao: Double = 3, posX: Double = 0.5, posY: Double? = nil,
                escala: Double = 1, corAcento: String = "#FF8A2B", corCard: String = "#120E1C") {
        self.id = id
        self.tipo = tipo
        self.titulo = titulo
        self.texto = texto
        self.numero = numero
        self.inicio = inicio
        self.duracao = duracao
        self.posX = posX
        self.posY = posY ?? Card.alturaPadrao(tipo)
        self.escala = escala
        self.corAcento = corAcento
        self.corCard = corCard
    }

    public static func alturaPadrao(_ tipo: TipoCard) -> Double {
        switch tipo {
        case .manchete: return 0.16
        case .numero: return 0.22
        case .texto: return 0.22
        case .final: return 0.45
        }
    }

    public var fim: Double { inicio + duracao }
}

public enum FiltroCor: String, Codable, CaseIterable, Identifiable {
    case original, vivido, quente, frio, cinema, tealLaranja, vintage, pb
    public var id: String { rawValue }
    public var nome: String {
        switch self {
        case .original: return "Original"
        case .vivido: return "Vívido"
        case .quente: return "Quente"
        case .frio: return "Frio"
        case .cinema: return "Cinema"
        case .tealLaranja: return "Teal & Laranja"
        case .vintage: return "Vintage"
        case .pb: return "P&B"
        }
    }
}

public struct ConfigCor: Codable, Hashable {
    public var filtro: FiltroCor = .original
    public var intensidade: Double = 1
    public var brilho: Double = 0
    public var contraste: Double = 1
    public var saturacao: Double = 1
    public init() {}
}

public struct ConfigLogo: Codable, Hashable {
    public var ligado: Bool = false
    public var posX: Double = 0.86
    public var posY: Double = 0.07
    public var tamanho: Double = 0.16
    public var opacidade: Double = 1
    public init() {}
}

public struct ConfigAudio: Codable, Hashable {
    public var volumeOriginal: Double = 1
    public var musica: String? = nil
    public var nomeMusica: String? = nil
    public var volumeMusica: Double = 0.25
    public init() {}
}

public struct Projeto: Codable, Identifiable, Hashable {
    public var id: UUID
    public var nome: String
    public var criado: Date
    public var alterado: Date
    public var arquivoVideo: String
    public var duracao: Double
    public var transcrito: Bool
    public var palavras: [Palavra]
    public var cortes: [Corte]
    public var legenda: ConfigLegenda
    public var cards: [Card]
    public var cor: ConfigCor
    public var logo: ConfigLogo
    public var audio: ConfigAudio

    public init(id: UUID = UUID(), nome: String, arquivoVideo: String, duracao: Double) {
        self.id = id
        self.nome = nome
        self.criado = Date()
        self.alterado = Date()
        self.arquivoVideo = arquivoVideo
        self.duracao = duracao
        self.transcrito = false
        self.palavras = []
        self.cortes = []
        self.legenda = ConfigLegenda()
        self.cards = []
        self.cor = ConfigCor()
        self.logo = ConfigLogo()
        self.audio = ConfigAudio()
    }
}

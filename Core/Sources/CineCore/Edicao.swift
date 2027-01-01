// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import Foundation

/// Trecho do vídeo original que fica no vídeo final.
public struct Trecho: Hashable {
    public var inicio: Double
    public var fim: Double
    public init(inicio: Double, fim: Double) {
        self.inicio = inicio
        self.fim = fim
    }
    public var duracao: Double { fim - inicio }
}

public enum Edicao {
    /// Partes que sobram depois de tirar os cortes ativos.
    public static func trechos(duracao: Double, cortes: [Corte], minimo: Double = 0.08) -> [Trecho] {
        guard duracao > 0 else { return [] }
        let ativos = cortes
            .filter { $0.ativo && $0.fim > $0.inicio }
            .map { (max(0, $0.inicio), min(duracao, $0.fim)) }
            .sorted { $0.0 < $1.0 }
        var juntos: [(Double, Double)] = []
        for c in ativos {
            if let ultimo = juntos.last, c.0 <= ultimo.1 {
                juntos[juntos.count - 1].1 = max(ultimo.1, c.1)
            } else {
                juntos.append(c)
            }
        }
        var saida: [Trecho] = []
        var cursor = 0.0
        for c in juntos {
            if c.0 - cursor >= minimo { saida.append(Trecho(inicio: cursor, fim: c.0)) }
            cursor = max(cursor, c.1)
        }
        if duracao - cursor >= minimo { saida.append(Trecho(inicio: cursor, fim: duracao)) }
        if saida.isEmpty { saida = [Trecho(inicio: 0, fim: duracao)] }
        return saida
    }

    static let vicios: Set<String> = ["é", "éé", "ééé", "hã", "ham", "hum", "hmm", "ahn", "ah", "eh", "éh", "tipo", "né"]

    static func limpar(_ s: String) -> String {
        let fora = CharacterSet.punctuationCharacters.union(.whitespacesAndNewlines).union(.symbols)
        return s.lowercased().trimmingCharacters(in: fora)
    }

    /// Corta silêncios entre as palavras (e, se quiser, vícios como "é", "tipo", "né").
    public static func cortesAutomaticos(palavras: [Palavra], duracao: Double, pausaMinima: Double = 0.6,
                                         margem: Double = 0.12, removerVicios: Bool = false) -> [Corte] {
        let faladas = palavras.sorted { $0.inicio < $1.inicio }
        guard !faladas.isEmpty else { return [] }
        var cortes: [Corte] = []
        // silêncio no começo
        if let primeira = faladas.first, primeira.inicio - margem > 0.25 {
            cortes.append(Corte(inicio: 0, fim: primeira.inicio - margem, origem: .pausa, motivo: "silêncio no início"))
        }
        for i in faladas.indices.dropFirst() {
            let antes = faladas[i - 1]
            let depois = faladas[i]
            let vazio = depois.inicio - antes.fim
            if vazio >= pausaMinima {
                let ini = antes.fim + margem
                let fim = depois.inicio - margem
                if fim - ini > 0.15 {
                    cortes.append(Corte(inicio: ini, fim: fim, origem: .pausa, motivo: "pausa"))
                }
            }
        }
        if removerVicios {
            for p in faladas where vicios.contains(limpar(p.texto)) {
                cortes.append(Corte(inicio: max(0, p.inicio - 0.03), fim: min(duracao, p.fim + 0.03),
                                    origem: .vicio, motivo: "“\(p.texto)”"))
            }
        }
        // silêncio no fim
        if let ultima = faladas.last, duracao - (ultima.fim + margem) > 0.25 {
            cortes.append(Corte(inicio: ultima.fim + margem, fim: duracao, origem: .pausa, motivo: "silêncio no fim"))
        }
        return cortes.sorted { $0.inicio < $1.inicio }
    }
}

/// Converte tempo do vídeo original ↔ tempo do vídeo final (depois dos cortes).
public struct Mapa: Hashable {
    public let trechos: [Trecho]
    public let inicioSaida: [Double]
    public let duracaoSaida: Double

    public init(trechos: [Trecho]) {
        self.trechos = trechos
        var acc = 0.0
        var ini: [Double] = []
        for t in trechos {
            ini.append(acc)
            acc += t.duracao
        }
        self.inicioSaida = ini
        self.duracaoSaida = acc
    }

    public func fonte(deSaida t: Double) -> Double {
        guard !trechos.isEmpty else { return t }
        for (i, tr) in trechos.enumerated() {
            let fimSaida = inicioSaida[i] + tr.duracao
            if t < fimSaida || i == trechos.count - 1 {
                return min(tr.fim, tr.inicio + max(0, t - inicioSaida[i]))
            }
        }
        return trechos[trechos.count - 1].fim
    }

    /// Se o tempo cair dentro de um corte, vai para o começo do próximo trecho.
    public func saida(deFonte t: Double) -> Double {
        guard !trechos.isEmpty else { return t }
        for (i, tr) in trechos.enumerated() {
            if t < tr.inicio { return inicioSaida[i] }
            if t <= tr.fim { return inicioSaida[i] + (t - tr.inicio) }
        }
        return duracaoSaida
    }

    public func estaCortado(_ t: Double) -> Bool {
        !trechos.contains { t >= $0.inicio && t <= $0.fim }
    }
}

public struct Frase: Hashable, Identifiable {
    public var id: Int
    public var indices: [Int]
    public var inicio: Double
    public var fim: Double
}

public enum Legendas {
    /// Junta as palavras em frases curtas, quebrando em pausas e pontuação.
    public static func frases(_ palavras: [Palavra], maxPalavras: Int) -> [Frase] {
        let limite = max(1, maxPalavras)
        var saida: [Frase] = []
        var atual: [Int] = []
        func fechar() {
            guard let a = atual.first, let b = atual.last else { return }
            saida.append(Frase(id: saida.count, indices: atual, inicio: palavras[a].inicio, fim: palavras[b].fim))
            atual = []
        }
        for (i, p) in palavras.enumerated() {
            if p.oculta || p.texto.trimmingCharacters(in: .whitespaces).isEmpty { continue }
            if let ultimo = atual.last, p.inicio - palavras[ultimo].fim > 0.5 { fechar() }
            atual.append(i)
            let fimFrase = p.texto.last.map { ".!?…".contains($0) } ?? false
            if atual.count >= limite || fimFrase { fechar() }
        }
        fechar()
        return saida
    }

    /// Frase que aparece no tempo t (do vídeo original). A frase fica na tela até a próxima começar (no máx. 0.6 s depois).
    public static func ativa(_ frases: [Frase], em t: Double) -> Int? {
        var esq = 0
        var dir = frases.count - 1
        var achou: Int? = nil
        while esq <= dir {
            let meio = (esq + dir) / 2
            if frases[meio].inicio <= t { achou = meio; esq = meio + 1 } else { dir = meio - 1 }
        }
        guard let i = achou else { return nil }
        var limite = frases[i].fim + 0.6
        if i + 1 < frases.count { limite = min(limite, frases[i + 1].inicio) }
        return t <= limite ? i : nil
    }
}

public enum Sugestoes {
    static let ordinais: [(String, Int)] = [
        ("primeiro", 1), ("primeira", 1), ("segundo", 2), ("segunda", 2), ("terceiro", 3), ("terceira", 3),
        ("quarto", 4), ("quarta", 4), ("quinto", 5), ("quinta", 5),
    ]

    /// Cards automáticos: manchete no começo, números quando fala "primeiro, segundo…", chamada no fim.
    public static func cards(palavras: [Palavra], frases: [Frase], duracao: Double) -> [Card] {
        guard !frases.isEmpty else { return [] }
        func texto(_ f: Frase) -> String {
            f.indices.map { palavras[$0].texto }.joined(separator: " ")
        }
        var saida: [Card] = []
        let primeira = frases[0]
        var titulo = texto(primeira)
        if frases.count > 1, titulo.split(separator: " ").count < 5 { titulo += " " + texto(frases[1]) }
        saida.append(Card(tipo: .manchete, titulo: titulo, inicio: primeira.inicio, duracao: 2.6))

        var usados = Set<Int>()
        for (k, f) in frases.enumerated() {
            for i in f.indices {
                let w = Edicao.limpar(palavras[i].texto)
                if let n = ordinais.first(where: { $0.0 == w })?.1, !usados.contains(n) {
                    usados.insert(n)
                    var resto = frases.count > k + 1 ? texto(frases[k + 1]) : ""
                    if resto.isEmpty { resto = texto(f) }
                    saida.append(Card(tipo: .numero, titulo: resto, numero: n, inicio: f.inicio, duracao: 3))
                }
            }
        }
        if let ultima = frases.last, ultima.inicio > 4 {
            let ini = max(0, min(duracao - 2.5, ultima.fim - 2.5))
            saida.append(Card(tipo: .final, titulo: "Segue para mais", texto: "Salve e mande para alguém", inicio: ini, duracao: 2.5))
        }
        return saida
    }
}

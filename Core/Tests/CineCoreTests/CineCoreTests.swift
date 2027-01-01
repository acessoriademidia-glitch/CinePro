import XCTest
@testable import CineCore

final class CineCoreTests: XCTestCase {
    func palavras(_ itens: [(String, Double, Double)]) -> [Palavra] {
        itens.map { Palavra(texto: $0.0, inicio: $0.1, fim: $0.2) }
    }

    func testCortaPausasEBordas() {
        let p = palavras([("Olá", 1.0, 1.3), ("pessoal", 1.35, 1.8), ("hoje", 3.0, 3.3), ("vamos", 3.35, 3.7)])
        let c = Edicao.cortesAutomaticos(palavras: p, duracao: 6, pausaMinima: 0.6, margem: 0.1)
        XCTAssertEqual(c.count, 3)
        XCTAssertEqual(c[0].inicio, 0, accuracy: 0.001)
        XCTAssertEqual(c[0].fim, 0.9, accuracy: 0.001)
        XCTAssertEqual(c[1].inicio, 1.9, accuracy: 0.001)
        XCTAssertEqual(c[1].fim, 2.9, accuracy: 0.001)
        XCTAssertEqual(c[2].fim, 6, accuracy: 0.001)
    }

    func testTrechosEMapa() {
        let cortes = [Corte(inicio: 2, fim: 3, origem: .manual, motivo: ""),
                      Corte(inicio: 2.5, fim: 4, origem: .pausa, motivo: ""),
                      Corte(inicio: 6, fim: 7, ativo: false, origem: .pausa, motivo: "")]
        let t = Edicao.trechos(duracao: 10, cortes: cortes)
        XCTAssertEqual(t, [Trecho(inicio: 0, fim: 2), Trecho(inicio: 4, fim: 10)])
        let m = Mapa(trechos: t)
        XCTAssertEqual(m.duracaoSaida, 8, accuracy: 0.001)
        XCTAssertEqual(m.fonte(deSaida: 1), 1, accuracy: 0.001)
        XCTAssertEqual(m.fonte(deSaida: 3), 5, accuracy: 0.001)
        XCTAssertEqual(m.saida(deFonte: 5), 3, accuracy: 0.001)
        XCTAssertEqual(m.saida(deFonte: 3), 2, accuracy: 0.001)
        XCTAssertTrue(m.estaCortado(3))
        XCTAssertFalse(m.estaCortado(6.5))
    }

    func testFrasesEAtiva() {
        let p = palavras([("um", 0, 0.2), ("dois", 0.25, 0.4), ("três.", 0.45, 0.6), ("quatro", 2.0, 2.2)])
        let f = Legendas.frases(p, maxPalavras: 2)
        XCTAssertEqual(f.map { $0.indices }, [[0, 1], [2], [3]])
        XCTAssertEqual(Legendas.ativa(f, em: 0.1), 0)
        XCTAssertEqual(Legendas.ativa(f, em: 0.5), 1)
        XCTAssertNil(Legendas.ativa(f, em: 1.5))
        XCTAssertEqual(Legendas.ativa(f, em: 2.1), 2)
    }

    func testSugestoes() {
        let p = palavras([("Três", 0, 0.3), ("motivos", 0.35, 0.7), ("primeiro", 2, 2.4), ("economiza", 2.5, 3),
                          ("segundo", 5, 5.4), ("legenda", 5.5, 6), ("fim", 9, 9.3)])
        let f = Legendas.frases(p, maxPalavras: 2)
        let c = Sugestoes.cards(palavras: p, frases: f, duracao: 10)
        XCTAssertEqual(c.first?.tipo, .manchete)
        XCTAssertEqual(c.filter { $0.tipo == .numero }.map { $0.numero }, [1, 2])
        XCTAssertEqual(c.last?.tipo, .final)
    }

    func testProjetoCodable() throws {
        var pr = Projeto(nome: "Teste", arquivoVideo: "video.mov", duracao: 12)
        pr.cards = [Card(tipo: .numero, titulo: "Oi", inicio: 1)]
        let dados = try JSONEncoder().encode(pr)
        let volta = try JSONDecoder().decode(Projeto.self, from: dados)
        XCTAssertEqual(volta, pr)
    }
}

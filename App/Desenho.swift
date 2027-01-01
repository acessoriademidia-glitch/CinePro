// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import UIKit
import CoreImage
import CineCore

enum Alvo: Hashable {
    case legenda, logo, card(UUID)
}

/// Tudo o que o desenho precisa para um quadro do vídeo.
struct Quadro {
    var projeto: Projeto
    var frases: [Frase]
    var logo: UIImage?
    var versao: Int
}

/// Estado compartilhado entre a tela e o montador de vídeo (que roda em outra thread).
final class Cena: @unchecked Sendable {
    private let trava = NSLock()
    private var quadro: Quadro
    private var mapa: Mapa
    private var selecao: Alvo?
    private var cacheChave = ""
    private var cacheImagem: CIImage?
    private var cacheRetangulos: [Alvo: CGRect] = [:]
    private var ultimosRetangulos: [Alvo: CGRect] = [:]

    init(quadro: Quadro, mapa: Mapa) {
        self.quadro = quadro
        self.mapa = mapa
    }

    func atualizar(_ q: Quadro, mapa m: Mapa? = nil) {
        trava.lock()
        quadro = q
        if let m { mapa = m }
        trava.unlock()
    }

    func selecionar(_ a: Alvo?) {
        trava.lock()
        selecao = a
        trava.unlock()
    }

    func estado() -> (Quadro, Mapa, Alvo?) {
        trava.lock()
        defer { trava.unlock() }
        return (quadro, mapa, selecao)
    }

    /// Onde cada item foi desenhado (0…1, origem no canto de cima) — usado para arrastar com o dedo.
    func retangulos() -> [Alvo: CGRect] {
        trava.lock()
        defer { trava.unlock() }
        return ultimosRetangulos
    }

    func camada(tFonte: Double, tamanho: CGSize, previa: Bool) -> CIImage? {
        let (q, _, sel) = estado()
        let d = Desenho(q: q, t: tFonte, tamanho: tamanho, selecao: previa ? sel : nil)
        let chave = d.chave()
        trava.lock()
        if chave == cacheChave, let img = cacheImagem {
            if previa { ultimosRetangulos = cacheRetangulos }
            trava.unlock()
            return img
        }
        trava.unlock()

        let (imagem, rets) = d.desenhar()
        let ci = imagem.flatMap { $0.cgImage }.map { CIImage(cgImage: $0) }
        trava.lock()
        cacheChave = chave
        cacheImagem = ci
        cacheRetangulos = rets
        if previa { ultimosRetangulos = rets }
        trava.unlock()
        return ci
    }
}

private func limitar(_ x: Double) -> Double { min(1, max(0, x)) }
private func suave(_ x: Double) -> Double { let k = limitar(x); return 1 - pow(1 - k, 3) }

struct Desenho {
    let q: Quadro
    let t: Double
    let tamanho: CGSize
    let selecao: Alvo?

    var W: CGFloat { tamanho.width }
    var H: CGFloat { tamanho.height }
    var u: CGFloat { tamanho.width / 1080 }
    var p: Projeto { q.projeto }

    // MARK: o que está na tela agora

    var fraseAtiva: Int? {
        guard p.legenda.ligada else { return nil }
        return Legendas.ativa(q.frases, em: t)
    }

    func palavraAtiva(_ f: Frase) -> Int {
        var ativa = 0
        for (k, i) in f.indices.enumerated() where p.palavras[i].inicio <= t + 0.02 { ativa = k }
        return ativa
    }

    var cardsVisiveis: [Card] { p.cards.filter { t >= $0.inicio && t < $0.fim } }

    var mostraFantasmaLegenda: Bool { selecao == .legenda && fraseAtiva == nil && p.legenda.ligada }

    /// Chave de cache: se nada mudou, reaproveita a imagem do quadro anterior.
    func chave() -> String {
        var c = "\(q.versao)|\(Int(W))|\(selecaoTexto)"
        if let fi = fraseAtiva {
            let f = q.frases[fi]
            c += "|f\(fi).\(palavraAtiva(f))"
            let a = t - f.inicio
            if a < 0.2 { c += ".a\(Int(a * 30))" }
            if p.legenda.estilo == .palavra || p.legenda.estilo == .karaoke {
                let w = p.palavras[f.indices[palavraAtiva(f)]]
                let b = t - w.inicio
                if b < 0.15 { c += ".p\(Int(b * 30))" }
            }
        } else if mostraFantasmaLegenda {
            c += "|fantasma"
        }
        for card in cardsVisiveis {
            let e = (t - card.inicio) / 0.35
            let s = (card.fim - t) / 0.25
            c += "|c\(card.id.uuidString.prefix(6))"
            if e < 1 { c += "e\(Int(e * 30))" }
            if s < 1 { c += "s\(Int(s * 30))" }
        }
        if p.logo.ligado && q.logo != nil { c += "|L" }
        return c
    }

    var selecaoTexto: String {
        switch selecao {
        case .none: return "-"
        case .legenda: return "leg"
        case .logo: return "logo"
        case .card(let id): return id.uuidString
        }
    }

    // MARK: desenho

    func desenhar() -> (UIImage?, [Alvo: CGRect]) {
        var rets: [Alvo: CGRect] = [:]
        let temAlgo = fraseAtiva != nil || !cardsVisiveis.isEmpty || (p.logo.ligado && q.logo != nil) || mostraFantasmaLegenda
        guard temAlgo else { return (nil, rets) }
        let formato = UIGraphicsImageRendererFormat()
        formato.scale = 1
        formato.opaque = false
        let img = UIGraphicsImageRenderer(size: tamanho, format: formato).image { ctx in
            let g = ctx.cgContext
            for card in cardsVisiveis {
                if let r = desenharCard(card, g) { rets[.card(card.id)] = r }
            }
            if let fi = fraseAtiva {
                if let r = desenharLegenda(q.frases[fi], g, fantasma: false) { rets[.legenda] = r }
            } else if mostraFantasmaLegenda {
                if let r = desenharLegenda(nil, g, fantasma: true) { rets[.legenda] = r }
            }
            if p.logo.ligado, let logo = q.logo {
                let larg = CGFloat(p.logo.tamanho) * W
                let alt = larg * logo.size.height / max(1, logo.size.width)
                var r = CGRect(x: CGFloat(p.logo.posX) * W - larg / 2, y: CGFloat(p.logo.posY) * H - alt / 2, width: larg, height: alt)
                r = dentro(r)
                logo.draw(in: r, blendMode: .normal, alpha: CGFloat(p.logo.opacidade))
                rets[.logo] = r
            }
            if let sel = selecao, let r = rets[sel] {
                let caixa = r.insetBy(dx: -12 * u, dy: -12 * u)
                let cam = UIBezierPath(roundedRect: caixa, cornerRadius: 14 * u)
                cam.lineWidth = 4 * u
                cam.setLineDash([16 * u, 10 * u], count: 2, phase: 0)
                UIColor(hex: "#C04DFF").setStroke()
                cam.stroke()
            }
        }
        var norm: [Alvo: CGRect] = [:]
        for (k, r) in rets {
            norm[k] = CGRect(x: r.minX / W, y: r.minY / H, width: r.width / W, height: r.height / H)
        }
        return (img, norm)
    }

    /// Mantém o item dentro do quadro.
    func dentro(_ r: CGRect) -> CGRect {
        var x = r.minX, y = r.minY
        let m = 16 * u
        if r.width < W - 2 * m { x = min(max(x, m), W - m - r.width) }
        if r.height < H - 2 * m { y = min(max(y, m), H - m - r.height) }
        return CGRect(x: x, y: y, width: r.width, height: r.height)
    }

    // MARK: legenda

    struct Peca {
        var texto: String
        var fonte: UIFont
        var cor: UIColor
        var ativa: Bool
        var tamanho: CGSize = .zero
    }

    static func serifa(_ tam: CGFloat) -> UIFont {
        if let f = UIFont(name: "Georgia-BoldItalic", size: tam) { return f }
        let base = UIFont.systemFont(ofSize: tam, weight: .bold)
        if let d = base.fontDescriptor.withDesign(.serif)?.withSymbolicTraits([.traitItalic, .traitBold]) {
            return UIFont(descriptor: d, size: tam)
        }
        return UIFont.italicSystemFont(ofSize: tam)
    }

    func desenharLegenda(_ frase: Frase?, _ g: CGContext, fantasma: Bool) -> CGRect? {
        let cfg = p.legenda
        let estilo = cfg.estilo
        let base = 66 * u * CGFloat(cfg.tamanho)
        let corTexto = UIColor(hex: cfg.corTexto)
        let corDestaque = UIColor(hex: cfg.corDestaque)
        let corCaixa = UIColor(hex: cfg.corCaixa)

        var textos: [(String, Bool, Bool)] = [] // texto, ativa, já falada
        var entrada = 1.0
        var pop = 1.0
        if let frase {
            let ativa = palavraAtiva(frase)
            entrada = suave((t - frase.inicio) / 0.15)
            for (k, i) in frase.indices.enumerated() {
                let w = p.palavras[i]
                if estilo == .palavra && k != ativa { continue }
                textos.append((w.texto, k == ativa, w.inicio <= t + 0.02))
            }
            let w = p.palavras[frase.indices[ativa]]
            pop = suave((t - w.inicio) / 0.12)
        } else {
            textos = [("Sua", false, true), ("legenda", true, true), ("aqui", false, false)]
        }
        if textos.isEmpty { return nil }

        var pecas: [Peca] = []
        for (txt, ativa, falada) in textos {
            var s = txt
            if cfg.maiusculas && estilo != .minimal && estilo != .serifa { s = s.uppercased() }
            if estilo == .minimal { s = s.lowercased() }
            var fonte: UIFont
            var cor = corTexto
            switch estilo {
            case .destaque, .caixa, .marcador, .neon:
                fonte = UIFont.systemFont(ofSize: base, weight: .black)
                if ativa { cor = estilo == .marcador ? corCaixa : corDestaque }
                if estilo == .neon { cor = ativa ? UIColor.white : corDestaque }
            case .karaoke:
                fonte = UIFont.systemFont(ofSize: base, weight: .black)
                cor = falada ? corDestaque : corTexto
            case .serifa:
                if ativa {
                    fonte = Desenho.serifa(base * 1.12)
                    cor = corDestaque
                } else {
                    fonte = UIFont.systemFont(ofSize: base * 0.92, weight: .bold)
                }
            case .minimal:
                fonte = UIFont.systemFont(ofSize: base * 0.78, weight: .semibold)
                cor = ativa ? corTexto : corTexto.withAlphaComponent(0.7)
            case .palavra:
                fonte = UIFont.systemFont(ofSize: base * 1.55, weight: .black)
                cor = corDestaque
            }
            var pc = Peca(texto: s, fonte: fonte, cor: cor, ativa: ativa)
            pc.tamanho = (s as NSString).size(withAttributes: [.font: fonte])
            pecas.append(pc)
        }

        // quebra em linhas
        let maxLarg = W * 0.84
        let espaco = base * 0.26
        var linhas: [[Peca]] = [[]]
        var largLinha: CGFloat = 0
        for pc in pecas {
            let extra = linhas[linhas.count - 1].isEmpty ? 0 : espaco
            if largLinha + extra + pc.tamanho.width > maxLarg && !linhas[linhas.count - 1].isEmpty {
                linhas.append([pc])
                largLinha = pc.tamanho.width
            } else {
                linhas[linhas.count - 1].append(pc)
                largLinha += extra + pc.tamanho.width
            }
        }
        let alturaLinha = base * 1.12
        let alturas = linhas.map { l in max(alturaLinha, l.map { $0.tamanho.height }.max() ?? alturaLinha) }
        let larguras = linhas.map { l in l.reduce(0) { $0 + $1.tamanho.width } + espaco * CGFloat(max(0, l.count - 1)) }
        let blocoL = larguras.max() ?? 0
        let blocoA = alturas.reduce(0, +)
        var bloco = CGRect(x: CGFloat(cfg.posX) * W - blocoL / 2, y: CGFloat(cfg.posY) * H - blocoA / 2, width: blocoL, height: blocoA)
        bloco = dentro(bloco)

        g.saveGState()
        let escala = CGFloat(0.82 + 0.18 * entrada)
        g.setAlpha(CGFloat(fantasma ? 0.55 : entrada))
        g.translateBy(x: bloco.midX, y: bloco.midY)
        g.scaleBy(x: escala, y: escala)
        g.translateBy(x: -bloco.midX, y: -bloco.midY)

        if estilo == .caixa {
            let caixa = bloco.insetBy(dx: -26 * u, dy: -14 * u)
            corCaixa.withAlphaComponent(0.82).setFill()
            UIBezierPath(roundedRect: caixa, cornerRadius: 22 * u).fill()
        }

        var y = bloco.minY
        for (n, linha) in linhas.enumerated() {
            var x = bloco.midX - larguras[n] / 2
            let a = alturas[n]
            for pc in linha {
                let yb = y + (a - pc.tamanho.height) / 2
                let r = CGRect(x: x, y: yb, width: pc.tamanho.width, height: pc.tamanho.height)
                desenharPeca(pc, em: r, estilo: estilo, destaque: corDestaque, pop: pop, g: g)
                x += pc.tamanho.width + espaco
            }
            y += a
        }
        g.restoreGState()
        return bloco
    }

    func desenharPeca(_ pc: Peca, em r: CGRect, estilo: EstiloLegenda, destaque: UIColor, pop: Double, g: CGContext) {
        g.saveGState()
        if pc.ativa && (estilo == .palavra || estilo == .marcador || estilo == .destaque) {
            let s = CGFloat(0.9 + 0.1 * pop) * (estilo == .destaque ? 1.04 : 1)
            g.translateBy(x: r.midX, y: r.midY)
            g.scaleBy(x: s, y: s)
            g.translateBy(x: -r.midX, y: -r.midY)
        }
        if estilo == .marcador && pc.ativa {
            destaque.setFill()
            UIBezierPath(roundedRect: r.insetBy(dx: -12 * u, dy: -2 * u), cornerRadius: 12 * u).fill()
        }
        let ns = pc.texto as NSString
        let temContorno = estilo == .destaque || estilo == .karaoke || estilo == .palavra || (estilo == .marcador && !pc.ativa)
        if temContorno {
            ns.draw(at: r.origin, withAttributes: [
                .font: pc.fonte, .foregroundColor: UIColor.black,
                .strokeColor: UIColor.black, .strokeWidth: 22,
            ])
        }
        var atrib: [NSAttributedString.Key: Any] = [.font: pc.fonte, .foregroundColor: pc.cor]
        let sombra = NSShadow()
        switch estilo {
        case .neon:
            sombra.shadowColor = destaque
            sombra.shadowBlurRadius = 22 * u
            sombra.shadowOffset = .zero
        case .caixa, .marcador:
            sombra.shadowColor = nil
        default:
            sombra.shadowColor = UIColor.black.withAlphaComponent(0.55)
            sombra.shadowBlurRadius = 10 * u
            sombra.shadowOffset = CGSize(width: 0, height: 4 * u)
        }
        if sombra.shadowColor != nil { atrib[.shadow] = sombra }
        ns.draw(at: r.origin, withAttributes: atrib)
        if estilo == .neon {
            ns.draw(at: r.origin, withAttributes: atrib) // brilho mais forte
        }
        g.restoreGState()
    }

    // MARK: cards

    func paragrafo(_ alinhamento: NSTextAlignment) -> NSParagraphStyle {
        let ps = NSMutableParagraphStyle()
        ps.alignment = alinhamento
        ps.lineBreakMode = .byWordWrapping
        ps.lineSpacing = 2 * u
        return ps
    }

    func medir(_ s: NSAttributedString, largura: CGFloat) -> CGSize {
        let r = s.boundingRect(with: CGSize(width: largura, height: .greatestFiniteMagnitude),
                               options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
        return CGSize(width: ceil(r.width), height: ceil(r.height))
    }

    func desenharCard(_ c: Card, _ g: CGContext) -> CGRect? {
        let e = suave((t - c.inicio) / 0.35)
        let s = limitar((c.fim - t) / 0.25)
        let alfa = CGFloat(min(e, s))
        if alfa <= 0.01 { return nil }
        let esc = CGFloat(c.escala)
        let acento = UIColor(hex: c.corAcento)
        let fundo = UIColor(hex: c.corCard)
        let largCard = W * 0.82 * esc
        let pad = 30 * u * esc

        var conteudo: [(NSAttributedString, CGRect)] = []
        var altura: CGFloat = 0
        var extraEsq: CGFloat = 0
        var numero: NSAttributedString? = nil

        switch c.tipo {
        case .manchete:
            let t1 = NSAttributedString(string: c.titulo, attributes: [
                .font: UIFont.systemFont(ofSize: 62 * u * esc, weight: .heavy),
                .foregroundColor: UIColor.white, .paragraphStyle: paragrafo(.center)])
            let m = medir(t1, largura: largCard - 2 * pad)
            conteudo.append((t1, CGRect(x: pad, y: pad + 18 * u * esc, width: largCard - 2 * pad, height: m.height)))
            altura = pad * 2 + 18 * u * esc + m.height
        case .numero, .texto:
            if c.tipo == .numero {
                numero = NSAttributedString(string: "\(c.numero)", attributes: [
                    .font: Desenho.serifa(118 * u * esc), .foregroundColor: acento])
                extraEsq = (numero!.size().width) + 22 * u * esc
            } else {
                numero = NSAttributedString(string: "“", attributes: [
                    .font: Desenho.serifa(110 * u * esc), .foregroundColor: acento])
                extraEsq = (numero!.size().width) + 14 * u * esc
            }
            let largTexto = largCard - 2 * pad - extraEsq
            let t1 = NSAttributedString(string: c.titulo, attributes: [
                .font: UIFont.systemFont(ofSize: 44 * u * esc, weight: .bold),
                .foregroundColor: UIColor.white, .paragraphStyle: paragrafo(.left)])
            let m1 = medir(t1, largura: largTexto)
            var y = pad
            conteudo.append((t1, CGRect(x: pad + extraEsq, y: y, width: largTexto, height: m1.height)))
            y += m1.height
            if !c.texto.isEmpty {
                let t2 = NSAttributedString(string: c.texto, attributes: [
                    .font: UIFont.systemFont(ofSize: 34 * u * esc, weight: .medium),
                    .foregroundColor: UIColor.white.withAlphaComponent(0.75), .paragraphStyle: paragrafo(.left)])
                let m2 = medir(t2, largura: largTexto)
                y += 8 * u * esc
                conteudo.append((t2, CGRect(x: pad + extraEsq, y: y, width: largTexto, height: m2.height)))
                y += m2.height
            }
            altura = max(y + pad, (numero?.size().height ?? 0) * 0.9 + pad)
        case .final:
            let t1 = NSAttributedString(string: c.titulo, attributes: [
                .font: UIFont.systemFont(ofSize: 58 * u * esc, weight: .heavy),
                .foregroundColor: UIColor.white, .paragraphStyle: paragrafo(.center)])
            let m1 = medir(t1, largura: largCard - 2 * pad)
            var y = pad
            conteudo.append((t1, CGRect(x: pad, y: y, width: largCard - 2 * pad, height: m1.height)))
            y += m1.height
            if !c.texto.isEmpty {
                let t2 = NSAttributedString(string: c.texto, attributes: [
                    .font: UIFont.systemFont(ofSize: 36 * u * esc, weight: .semibold),
                    .foregroundColor: UIColor.white.withAlphaComponent(0.9), .paragraphStyle: paragrafo(.center)])
                let m2 = medir(t2, largura: largCard - 2 * pad)
                y += 10 * u * esc
                conteudo.append((t2, CGRect(x: pad, y: y, width: largCard - 2 * pad, height: m2.height)))
                y += m2.height
            }
            altura = y + pad
        }

        let deslocY = CGFloat(1 - e) * 46 * u
        var caixa = CGRect(x: CGFloat(c.posX) * W - largCard / 2, y: CGFloat(c.posY) * H - altura / 2, width: largCard, height: altura)
        caixa = dentro(caixa)
        g.saveGState()
        g.setAlpha(alfa)
        g.translateBy(x: caixa.minX, y: caixa.minY + deslocY)
        let forma = UIBezierPath(roundedRect: CGRect(x: 0, y: 0, width: largCard, height: altura), cornerRadius: 30 * u * esc)
        if c.tipo == .final {
            let cores = [acento.cgColor, UIColor(hex: "#6A2BFF").cgColor] as CFArray
            if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: cores, locations: [0, 1]) {
                g.saveGState()
                forma.addClip()
                g.drawLinearGradient(grad, start: .zero, end: CGPoint(x: largCard, y: altura), options: [])
                g.restoreGState()
            }
        } else {
            g.saveGState()
            g.setShadow(offset: CGSize(width: 0, height: 10 * u), blur: 30 * u, color: UIColor.black.withAlphaComponent(0.35).cgColor)
            fundo.withAlphaComponent(0.84).setFill()
            forma.fill()
            g.restoreGState()
            UIColor.white.withAlphaComponent(0.14).setStroke()
            forma.lineWidth = 2 * u
            forma.stroke()
        }
        if c.tipo == .manchete {
            acento.setFill()
            UIBezierPath(roundedRect: CGRect(x: largCard / 2 - 40 * u * esc, y: pad, width: 80 * u * esc, height: 8 * u * esc),
                         cornerRadius: 4 * u * esc).fill()
        }
        if let numero {
            numero.draw(at: CGPoint(x: pad, y: pad - 22 * u * esc))
        }
        for (txt, r) in conteudo {
            txt.draw(with: r, options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
        }
        g.restoreGState()
        return caixa
    }
}

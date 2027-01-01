// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
// Monta o MP4 no iPhone (no PC isso era feito pelo FFmpeg): cortes, zoom, tela dividida, transições,
// cor (LUT), nitidez, granulado, vídeos por cima, camadas de legenda/cards, voz, música com ducking e efeitos sonoros.
import Foundation
import AVFoundation
import CoreImage
import ImageIO
import UIKit

// MARK: - leitura do pedido da tela

private func num(_ v: Any?, _ padrao: Double = 0) -> Double {
    if let n = v as? NSNumber { return n.doubleValue }
    if let s = v as? String, let d = Double(s) { return d }
    return padrao
}

private func sim(_ v: Any?) -> Bool {
    if let n = v as? NSNumber { return n.boolValue }
    if let s = v as? String { return !s.isEmpty && s != "false" && s != "0" }
    return false
}

private func limitar(_ v: Double, _ a: Double = 0, _ b: Double = 1) -> Double { max(a, min(b, v)) }
private func par(_ n: Double) -> CGFloat { let i = Int(n.rounded()); return CGFloat(i - i % 2) }
private func tempo(_ s: Double) -> CMTime { CMTime(seconds: max(0, s), preferredTimescale: 60000) }

// MARK: - plano de cada quadro

struct Pedaco {
    var trilha: CMPersistentTrackID
    var outIni: Double
    var outFim: Double
    var zoom: Double
    var fx: Double
    var fy: Double
    var div: Double
    var fyDiv: Double
    var flash: Bool
}

struct Passagem {
    var ini: Double
    var fim: Double
    var de: CMPersistentTrackID
    var para: CMPersistentTrackID
    var tipo: String
}

struct Sobreposto {
    var trilha: CMPersistentTrackID
    var t0: Double
    var d: Double
    var x: CGFloat
    var y: CGFloat
    var w: CGFloat
    var h: CGFloat
    var forma: String
    var anim: String
    var transformacao: CGAffineTransform
}

func orientacao(_ t: CGAffineTransform) -> CGImagePropertyOrientation {
    if t.b > 0.5 && t.c < -0.5 { return .right }
    if t.b < -0.5 && t.c > 0.5 { return .left }
    if t.a < -0.5 && t.d < -0.5 { return .down }
    return .up
}

final class Plano: @unchecked Sendable {
    let W: CGFloat
    let H: CGFloat
    let transformacao: CGAffineTransform
    var pedacos: [Pedaco] = []
    var passagens: [Passagem] = []
    var sobrepostos: [Sobreposto] = []
    var inicioCamadas: [Double] = []
    var pastaCamadas: URL?
    var lut: Data?
    var tamanhoLut = 33
    var nitidez = 0
    var granulado = 0

    private let trava = NSLock()
    private var camadaAtual = -1
    private var imagemCamada: CIImage?
    private let espaco = CGColorSpace(name: CGColorSpace.sRGB)!

    init(W: CGFloat, H: CGFloat, transformacao: CGAffineTransform) {
        self.W = W
        self.H = H
        self.transformacao = transformacao
    }

    var area: CGRect { CGRect(x: 0, y: 0, width: W, height: H) }
    var preto: CIImage { CIImage(color: .black).cropped(to: area) }
    var branco: CIImage { CIImage(color: .white).cropped(to: area) }

    /// Quadro de vídeo já girado e do tamanho pedido (esticado se "exato", senão preenchendo e cortando no centro).
    func ajustar(_ pb: CVPixelBuffer, _ tr: CGAffineTransform, largura w: CGFloat, altura h: CGFloat, exato: Bool) -> CIImage {
        var img = CIImage(cvPixelBuffer: pb).oriented(orientacao(tr))
        img = img.transformed(by: CGAffineTransform(translationX: -img.extent.minX, y: -img.extent.minY))
        let iw = max(1, img.extent.width), ih = max(1, img.extent.height)
        if exato {
            img = img.transformed(by: CGAffineTransform(scaleX: w / iw, y: h / ih))
        } else {
            let s = max(w / iw, h / ih)
            img = img.transformed(by: CGAffineTransform(scaleX: s, y: s))
            img = img.transformed(by: CGAffineTransform(translationX: (w - iw * s) / 2, y: (h - ih * s) / 2))
        }
        return img.cropped(to: CGRect(x: 0, y: 0, width: w, height: h))
    }

    func principal(_ pb: CVPixelBuffer, _ p: Pedaco, _ t: Double) -> CIImage {
        var img = ajustar(pb, transformacao, largura: W, altura: H, exato: true)
        if p.zoom > 1.001 {
            let cw = par(Double(W) / p.zoom), ch = par(Double(H) / p.zoom)
            let x = (W - cw) * CGFloat(limitar(p.fx))
            let y = (H - ch) * CGFloat(limitar(p.fy))
            let r = CGRect(x: x, y: H - y - ch, width: cw, height: ch)
            img = img.cropped(to: r)
                .transformed(by: CGAffineTransform(translationX: -r.minX, y: -r.minY))
                .transformed(by: CGAffineTransform(scaleX: W / cw, y: H / ch))
        }
        if p.div > 0 {
            let topo = limitar(p.div, 0.1, 0.9)
            let ch = par(Double(H) * (1 - topo))
            let y = (H - ch) * CGFloat(limitar(p.fyDiv))
            let r = CGRect(x: 0, y: H - y - ch, width: W, height: ch)
            img = img.cropped(to: r).transformed(by: CGAffineTransform(translationX: 0, y: -r.minY)).composited(over: preto)
        }
        if p.flash {
            let k = (t - p.outIni) / 0.18
            if k < 1 { img = dissolver(branco, img, max(0, k)) }
        }
        return img.cropped(to: area)
    }

    func dissolver(_ a: CIImage, _ b: CIImage, _ p: Double) -> CIImage {
        guard let f = CIFilter(name: "CIDissolveTransition") else { return p < 0.5 ? a : b }
        f.setValue(a, forKey: kCIInputImageKey)
        f.setValue(b, forKey: kCIInputTargetImageKey)
        f.setValue(limitar(p), forKey: kCIInputTimeKey)
        return f.outputImage ?? b
    }

    func filtro(_ nome: String, _ img: CIImage, _ p: [String: Any]) -> CIImage {
        guard let f = CIFilter(name: nome) else { return img }
        f.setValue(img, forKey: kCIInputImageKey)
        for (k, v) in p { f.setValue(v, forKey: k) }
        return f.outputImage ?? img
    }

    func mascaraCirculo(_ p: Double) -> CIImage {
        let r = CGFloat(p) * hypot(W, H) / 2
        let g = CIFilter(name: "CIRadialGradient", parameters: [
            "inputCenter": CIVector(x: W / 2, y: H / 2), "inputRadius0": max(0, r - 1), "inputRadius1": r + 1,
            "inputColor0": CIColor.white, "inputColor1": CIColor.black,
        ])?.outputImage ?? branco
        return g.cropped(to: area)
    }

    func mascaraRadial(_ p: Double) -> CIImage {
        let w = 180, h = 320
        guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                                  space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return branco }
        ctx.setFillColor(gray: 0, alpha: 1)
        ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
        ctx.setFillColor(gray: 1, alpha: 1)
        let c = CGPoint(x: CGFloat(w) / 2, y: CGFloat(h) / 2)
        ctx.move(to: c)
        ctx.addArc(center: c, radius: CGFloat(w + h), startAngle: .pi / 2, endAngle: .pi / 2 - CGFloat(p) * 2 * .pi, clockwise: true)
        ctx.closePath()
        ctx.fillPath()
        guard let cg = ctx.makeImage() else { return branco }
        return CIImage(cgImage: cg).transformed(by: CGAffineTransform(scaleX: W / CGFloat(w), y: H / CGFloat(h)))
    }

    func misturar(_ a: CIImage, _ b: CIImage, _ p: Double, _ tipo: String) -> CIImage {
        let p = limitar(p)
        switch tipo {
        case "slideleft":
            let sa = a.transformed(by: CGAffineTransform(translationX: -CGFloat(p) * W, y: 0))
            let sb = b.transformed(by: CGAffineTransform(translationX: CGFloat(1 - p) * W, y: 0))
            return sb.composited(over: sa.composited(over: preto)).cropped(to: area)
        case "slideup":
            let sa = a.transformed(by: CGAffineTransform(translationX: 0, y: CGFloat(p) * H))
            let sb = b.transformed(by: CGAffineTransform(translationX: 0, y: -CGFloat(1 - p) * H))
            return sb.composited(over: sa.composited(over: preto)).cropped(to: area)
        case "zoomin":
            let s = CGFloat(1 + p)
            let za = a.transformed(by: CGAffineTransform(translationX: -W / 2, y: -H / 2))
                .transformed(by: CGAffineTransform(scaleX: s, y: s))
                .transformed(by: CGAffineTransform(translationX: W / 2, y: H / 2)).cropped(to: area)
            return dissolver(za, b, p)
        case "circleopen":
            return filtro("CIBlendWithMask", b, [kCIInputBackgroundImageKey: a, kCIInputMaskImageKey: mascaraCirculo(p)]).cropped(to: area)
        case "radial":
            return filtro("CIBlendWithMask", b, [kCIInputBackgroundImageKey: a, kCIInputMaskImageKey: mascaraRadial(p)]).cropped(to: area)
        case "pixelize":
            let m = dissolver(a, b, p)
            let escala = max(1, sin(p * .pi) * 70)
            return filtro("CIPixellate", m.clampedToExtent(), [kCIInputScaleKey: escala, kCIInputCenterKey: CIVector(x: W / 2, y: H / 2)]).cropped(to: area)
        case "hblur":
            let m = dissolver(a, b, p)
            let raio = sin(p * .pi) * 60
            if raio < 0.5 { return m }
            return filtro("CIMotionBlur", m.clampedToExtent(), [kCIInputRadiusKey: raio, kCIInputAngleKey: 0]).cropped(to: area)
        default:
            return dissolver(a, b, p)
        }
    }

    func cor(_ entrada: CIImage, _ t: Double) -> CIImage {
        var img = entrada
        if let lut, let f = CIFilter(name: "CIColorCubeWithColorSpace") {
            f.setValue(img, forKey: kCIInputImageKey)
            f.setValue(tamanhoLut, forKey: "inputCubeDimension")
            f.setValue(lut, forKey: "inputCubeData")
            f.setValue(espaco, forKey: "inputColorSpace")
            img = f.outputImage ?? img
        }
        if nitidez > 0 {
            let a = CGFloat(nitidez)
            let pesos: [CGFloat] = [0, -a, 0, -a, 10 + 4 * a, -a, 0, -a, 0].map { $0 * 0.1 }
            img = filtro("CIConvolution3X3", img.clampedToExtent(), [
                "inputWeights": CIVector(values: pesos, count: 9), "inputBias": 0,
            ]).cropped(to: area)
        }
        if granulado > 0, let ruido = CIFilter(name: "CIRandomGenerator")?.outputImage {
            let amp = CGFloat(granulado) / 255
            let desloc = CGFloat((t * 1000).truncatingRemainder(dividingBy: 997))
            let cinza = filtro("CIColorMatrix", ruido.transformed(by: CGAffineTransform(translationX: desloc * 7, y: desloc * 3)), [
                "inputRVector": CIVector(x: 2 * amp, y: 0, z: 0, w: 0),
                "inputGVector": CIVector(x: 2 * amp, y: 0, z: 0, w: 0),
                "inputBVector": CIVector(x: 2 * amp, y: 0, z: 0, w: 0),
                "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 0),
                "inputBiasVector": CIVector(x: -amp, y: -amp, z: -amp, w: 0),
            ]).cropped(to: area)
            img = filtro("CIAdditionCompositing", cinza, [kCIInputBackgroundImageKey: img]).cropped(to: area)
        }
        return img
    }

    func sobreposto(_ s: Sobreposto, _ pb: CVPixelBuffer, _ t: Double) -> CIImage {
        var img = ajustar(pb, s.transformacao, largura: s.w, altura: s.h, exato: false)
        let caixa = CGRect(x: 0, y: 0, width: s.w, height: s.h)
        var mascara: CIImage? = nil
        if s.forma == "circulo" {
            let r = min(s.w, s.h) / 2
            mascara = CIFilter(name: "CIRadialGradient", parameters: [
                "inputCenter": CIVector(x: s.w / 2, y: s.h / 2), "inputRadius0": max(0, r - 1), "inputRadius1": r,
                "inputColor0": CIColor.white, "inputColor1": CIColor.black,
            ])?.outputImage?.cropped(to: caixa)
        } else if s.forma == "arredondado" {
            let fundo = CIImage(color: .black).cropped(to: caixa)
            mascara = CIFilter(name: "CIRoundedRectangleGenerator", parameters: [
                "inputExtent": CIVector(cgRect: caixa), "inputRadius": max(2, min(s.w, s.h) * 0.08), "inputColor": CIColor.white,
            ])?.outputImage?.composited(over: fundo).cropped(to: caixa)
        }
        if let mascara {
            img = filtro("CIBlendWithMask", img, [kCIInputBackgroundImageKey: CIImage.empty(), kCIInputMaskImageKey: mascara]).cropped(to: caixa)
        }
        let alfa = limitar(min((t - s.t0) / 0.2, (s.t0 + s.d - t) / 0.2))
        if alfa < 0.999 {
            img = filtro("CIColorMatrix", img, [
                "inputRVector": CIVector(x: CGFloat(alfa), y: 0, z: 0, w: 0),
                "inputGVector": CIVector(x: 0, y: CGFloat(alfa), z: 0, w: 0),
                "inputBVector": CIVector(x: 0, y: 0, z: CGFloat(alfa), w: 0),
                "inputAVector": CIVector(x: 0, y: 0, z: 0, w: CGFloat(alfa)),
            ])
        }
        let e = pow(1 - limitar((t - s.t0) / 0.35), 2)
        let x = s.anim == "lado" ? s.x - (W + s.w) * CGFloat(e) : s.x
        let y = s.anim == "subir" ? s.y + H * 0.25 * CGFloat(e) : s.y
        return img.transformed(by: CGAffineTransform(translationX: x, y: H - y - s.h))
    }

    func camada(_ t: Double) -> CIImage? {
        guard let pasta = pastaCamadas, !inicioCamadas.isEmpty else { return nil }
        var esq = 0, dir = inicioCamadas.count - 1, achou = 0
        while esq <= dir {
            let m = (esq + dir) / 2
            if inicioCamadas[m] <= t + 0.0005 { achou = m; esq = m + 1 } else { dir = m - 1 }
        }
        trava.lock()
        defer { trava.unlock() }
        if achou == camadaAtual { return imagemCamada }
        camadaAtual = achou
        let url = pasta.appendingPathComponent(String(format: "%05d.png", achou))
        guard var img = CIImage(contentsOf: url) else { imagemCamada = nil; return nil }
        img = img.transformed(by: CGAffineTransform(translationX: -img.extent.minX, y: -img.extent.minY))
        if abs(img.extent.width - W) > 0.5 || abs(img.extent.height - H) > 0.5 {
            img = img.transformed(by: CGAffineTransform(scaleX: W / max(1, img.extent.width), y: H / max(1, img.extent.height)))
        }
        imagemCamada = img
        return img
    }

    func quadroDaTrilha(_ id: CMPersistentTrackID, _ t: Double, _ fonte: (CMPersistentTrackID) -> CVPixelBuffer?) -> CIImage? {
        guard let p = pedacos.last(where: { $0.trilha == id && t >= $0.outIni - 0.002 && t <= $0.outFim + 0.002 }),
              let pb = fonte(id) else { return nil }
        return principal(pb, p, t)
    }

    func quadro(_ t: Double, _ fonte: (CMPersistentTrackID) -> CVPixelBuffer?) -> CIImage {
        var base = preto
        if let ps = passagens.first(where: { t >= $0.ini && t < $0.fim }) {
            let a = quadroDaTrilha(ps.de, t, fonte)
            let b = quadroDaTrilha(ps.para, t, fonte)
            if let a, let b {
                base = misturar(a, b, (t - ps.ini) / max(0.001, ps.fim - ps.ini), ps.tipo)
            } else if let x = b ?? a {
                base = x
            }
        } else if let p = pedacos.last(where: { t >= $0.outIni - 0.002 && t <= $0.outFim + 0.002 }),
                  let img = quadroDaTrilha(p.trilha, t, fonte) {
            base = img
        } else if let p = pedacos.last(where: { t >= $0.outIni }), let img = quadroDaTrilha(p.trilha, p.outFim, fonte) {
            base = img
        }
        base = cor(base, t).cropped(to: area)
        for s in sobrepostos where t >= s.t0 && t <= s.t0 + s.d {
            if let pb = fonte(s.trilha) { base = sobreposto(s, pb, t).composited(over: base) }
        }
        if let c = camada(t) { base = c.composited(over: base) }
        return base.cropped(to: area)
    }
}

// MARK: - compositor de vídeo (AVFoundation chama para cada quadro)

final class Instrucao: NSObject, AVVideoCompositionInstructionProtocol, @unchecked Sendable {
    let timeRange: CMTimeRange
    let enablePostProcessing = false
    let containsTweening = true
    let requiredSourceTrackIDs: [NSValue]?
    let passthroughTrackID: CMPersistentTrackID = kCMPersistentTrackID_Invalid
    let plano: Plano

    init(timeRange: CMTimeRange, trilhas: [CMPersistentTrackID], plano: Plano) {
        self.timeRange = timeRange
        self.requiredSourceTrackIDs = trilhas.map { NSNumber(value: $0) }
        self.plano = plano
    }
}

final class Compositor: NSObject, AVVideoCompositing, @unchecked Sendable {
    #if compiler(>=6.0)
    let sourcePixelBufferAttributes: [String: any Sendable]? = [kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA)]
    let requiredPixelBufferAttributesForRenderContext: [String: any Sendable] = [kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA)]
    #else
    let sourcePixelBufferAttributes: [String: Any]? = [kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA)]
    let requiredPixelBufferAttributesForRenderContext: [String: Any] = [kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA)]
    #endif

    private let fila = DispatchQueue(label: "cinepro.compositor", qos: .userInitiated)
    private let contexto = CIContext(options: [.cacheIntermediates: false])
    private let espaco = CGColorSpace(name: CGColorSpace.sRGB)!

    func renderContextChanged(_ newRenderContext: AVVideoCompositionRenderContext) {}

    func startRequest(_ pedido: AVAsynchronousVideoCompositionRequest) {
        let ctx = contexto
        let cs = espaco
        fila.async {
            autoreleasepool {
                guard let inst = pedido.videoCompositionInstruction as? Instrucao,
                      let saida = pedido.renderContext.newPixelBuffer() else {
                    pedido.finish(with: NSError(domain: "CinePro", code: 2, userInfo: [NSLocalizedDescriptionKey: "sem quadro"]))
                    return
                }
                let plano = inst.plano
                let t = pedido.compositionTime.seconds
                let img = plano.quadro(t) { id in pedido.sourceFrame(byTrackID: id) }
                ctx.render(img, to: saida, bounds: plano.area, colorSpace: cs)
                pedido.finish(withComposedVideoFrame: saida)
            }
        }
    }

    func cancelAllPendingVideoCompositionRequests() {}
}

// MARK: - exportação

enum Exportador {
    struct Falha: LocalizedError { let errorDescription: String? }

    static func exportar(pid: String, cfg: [String: Any], nucleo n: Nucleo) async {
        await MainActor.run { UIApplication.shared.isIdleTimerDisabled = true }
        do {
            try await montar(pid: pid, cfg: cfg, nucleo: n)
            n.mudar(pid, "export", ["estado": "pronto", "progresso": 100])
        } catch {
            n.mudar(pid, "export", ["estado": "erro", "erro": error.localizedDescription])
        }
        await MainActor.run { UIApplication.shared.isIdleTimerDisabled = false }
    }

    static func lerCube(_ url: URL) -> (Data, Int)? {
        guard let texto = try? String(contentsOf: url, encoding: .utf8) else { return nil }
        var n = 0
        var valores: [Float] = []
        for linha in texto.split(whereSeparator: \.isNewline) {
            let l = linha.trimmingCharacters(in: .whitespaces)
            if l.hasPrefix("LUT_3D_SIZE") { n = Int(l.split(separator: " ").last ?? "") ?? 0; continue }
            let partes = l.split(separator: " ").compactMap { Float($0) }
            if partes.count == 3 { valores.append(contentsOf: [partes[0], partes[1], partes[2], 1]) }
        }
        guard n > 1, valores.count == n * n * n * 4 else { return nil }
        let d = valores.withUnsafeBufferPointer { Data(buffer: $0) }
        return (d, n)
    }

    /// Volume da voz em janelas de 50 ms (tempo do vídeo original), para a música abaixar quando você fala.
    static func envelopeVoz(_ asset: AVAsset, _ trilha: AVAssetTrack) -> [Float] {
        guard let leitor = try? AVAssetReader(asset: asset) else { return [] }
        let config: [String: Any] = [
            AVFormatIDKey: kAudioFormatLinearPCM, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false,
            AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false, AVNumberOfChannelsKey: 1, AVSampleRateKey: 8000,
        ]
        let saida = AVAssetReaderTrackOutput(track: trilha, outputSettings: config)
        guard leitor.canAdd(saida) else { return [] }
        leitor.add(saida)
        guard leitor.startReading() else { return [] }
        var env: [Float] = []
        var soma: Double = 0
        var conta = 0
        while let sb = saida.copyNextSampleBuffer() {
            guard let bloco = CMSampleBufferGetDataBuffer(sb) else { continue }
            let tam = CMBlockBufferGetDataLength(bloco)
            let qtd = tam / 2
            if qtd == 0 { continue }
            var amostras = [Int16](repeating: 0, count: qtd)
            _ = amostras.withUnsafeMutableBytes { CMBlockBufferCopyDataBytes(bloco, atOffset: 0, dataLength: qtd * 2, destination: $0.baseAddress!) }
            for a in amostras {
                let v = Double(a) / 32768
                soma += v * v
                conta += 1
                if conta == 400 {
                    env.append(Float(sqrt(soma / 400)))
                    soma = 0
                    conta = 0
                }
            }
        }
        return env
    }

    static func montar(pid: String, cfg: [String: Any], nucleo n: Nucleo) async throws {
        let pasta = try n.pasta(pid)
        guard let urlVideo = n.video(pid) else { throw Falha(errorDescription: "Vídeo do projeto não encontrado.") }
        let asset = AVURLAsset(url: urlVideo)
        guard let fonteV = try await asset.loadTracks(withMediaType: .video).first else { throw Falha(errorDescription: "Esse vídeo não tem imagem.") }
        let (natural, transf, fpsNat) = try await fonteV.load(.naturalSize, .preferredTransform, .nominalFrameRate)
        let fonteA = try await asset.loadTracks(withMediaType: .audio).first
        let D = try await asset.load(.duration).seconds
        let girado = CGRect(origin: .zero, size: natural).applying(transf)
        let W = max(2, par(Double(abs(girado.width)))), H = max(2, par(Double(abs(girado.height))))
        let fps = Int(max(24, min(60, (fpsNat > 1 ? Double(fpsNat) : 30).rounded())))

        // segmentos e grupos (um grupo = trecho entre duas transições)
        let segs = ((cfg["segmentos"] as? [[String: Any]]) ?? []).filter { num($0["b"]) - num($0["a"]) > 0.04 }
        guard !segs.isEmpty else { throw Falha(errorDescription: "O vídeo ficou vazio depois dos cortes.") }
        var grupos: [[[String: Any]]] = []
        var gAtual: Int? = nil
        for s in segs {
            let g = Int(num(s["g"]))
            if gAtual != g { grupos.append([]); gAtual = g }
            grupos[grupos.count - 1].append(s)
        }
        let NG = grupos.count
        var jun: [(tipo: String, d: Double)] = ((cfg["juncoes"] as? [[String: Any]]) ?? []).prefix(max(0, NG - 1)).map {
            (($0["tipo"] as? String) ?? "", num($0["d"]))
        }
        while jun.count < NG - 1 { jun.append(("", 0)) }
        let xf = jun.contains { !$0.tipo.isEmpty }
        if xf {
            for i in jun.indices {
                if jun[i].tipo.isEmpty { jun[i].tipo = "fade" }
                jun[i].d = max(0.04, jun[i].d)
            }
        }
        let total = segs.reduce(0) { $0 + num($1["b"]) - num($1["a"]) }

        let comp = AVMutableComposition()
        guard let vA = comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else {
            throw Falha(errorDescription: "Não consegui preparar o vídeo.")
        }
        let vB = xf ? comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) : nil
        vA.preferredTransform = transf
        vB?.preferredTransform = transf
        let trilhas = [vA, vB ?? vA]
        var fins = [CMTime.zero, CMTime.zero]

        let plano = Plano(W: W, H: H, transformacao: transf)
        var acumulado = 0.0
        for (gi, subs) in grupos.enumerated() {
            let pre = (xf && gi > 0) ? jun[gi - 1].d / 2 : 0
            let pos = (xf && gi < NG - 1) ? jun[gi].d / 2 : 0
            let k = xf ? gi % 2 : 0
            let trilha = trilhas[k]
            let a0 = num(subs[0]["a"])
            let preReal = a0 - max(0, a0 - pre)
            var cursorSaida = tempo(acumulado - preReal)
            for (j, s) in subs.enumerated() {
                var a = num(s["a"]) - (j == 0 ? pre : 0)
                var b = num(s["b"]) + (j == subs.count - 1 ? pos : 0)
                a = max(0, a)
                b = min(D, b)
                if b - a < 0.01 { continue }
                if CMTimeCompare(cursorSaida, fins[k]) > 0 {
                    trilha.insertEmptyTimeRange(CMTimeRange(start: fins[k], end: cursorSaida))
                    fins[k] = cursorSaida
                }
                let inicio = CMTimeMaximum(cursorSaida, fins[k])
                let faixa = CMTimeRange(start: tempo(a), end: tempo(b))
                try trilha.insertTimeRange(faixa, of: fonteV, at: inicio)
                let fim = CMTimeAdd(inicio, faixa.duration)
                let div = (s["div"] as? NSNumber)?.doubleValue ?? 0
                plano.pedacos.append(Pedaco(trilha: trilha.trackID, outIni: inicio.seconds, outFim: fim.seconds,
                                            zoom: num(s["zoom"], 1), fx: num(s["fx"], 0.5), fy: num(s["fy"], 0.4),
                                            div: div, fyDiv: num(s["fyDiv"], 0.35), flash: sim(s["flash"])))
                fins[k] = fim
                cursorSaida = fim
            }
            if gi > 0 && xf {
                let d = jun[gi - 1].d
                plano.passagens.append(Passagem(ini: acumulado - d / 2, fim: acumulado + d / 2,
                                                de: trilhas[(gi - 1) % 2].trackID, para: trilha.trackID, tipo: jun[gi - 1].tipo))
            }
            acumulado += subs.reduce(0) { $0 + num($1["b"]) - num($1["a"]) }
        }

        // camadas (legenda, cards, logo) desenhadas pela tela
        let duracoes = ((cfg["duracoes"] as? [Any]) ?? []).map { num($0) }
        var ini = 0.0
        for d in duracoes {
            plano.inicioCamadas.append(ini)
            ini += max(0.001, d)
        }
        plano.pastaCamadas = pasta.appendingPathComponent("camadas")

        // cor
        let corCfg = cfg["cor"] as? [String: Any] ?? [:]
        if sim(corCfg["lut"]), let cubo = lerCube(pasta.appendingPathComponent("cor_final.cube")) {
            plano.lut = cubo.0
            plano.tamanhoLut = cubo.1
        }
        plano.nitidez = Int(num(corCfg["nitidez"]))
        plano.granulado = Int(num(corCfg["granulado"]))

        // vídeos por cima
        var idsVideo: [CMPersistentTrackID] = [vA.trackID] + (vB.map { [$0.trackID] } ?? [])
        var audiosPip: [(AVMutableCompositionTrack, Double, Double, Float)] = []
        for c in (cfg["camadasVideo"] as? [[String: Any]]) ?? [] {
            let nome = ((c["arquivo"] as? String) ?? "") as NSString
            let url = pasta.appendingPathComponent("midia").appendingPathComponent(nome.lastPathComponent)
            guard FileManager.default.fileExists(atPath: url.path) else { continue }
            let a2 = AVURLAsset(url: url)
            guard let tv = try? await a2.loadTracks(withMediaType: .video).first,
                  let props = try? await tv.load(.preferredTransform, .timeRange),
                  let nova = comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else { continue }
            let (tr2, faixaFonte) = props
            let S = max(0, num(c["S"])), T0 = num(c["T0"]), Dp = num(c["D"])
            let fimFonte = min(faixaFonte.end.seconds, S + Dp + 0.2)
            guard fimFonte - S > 0.05 else { continue }
            if T0 > 0.001 { nova.insertEmptyTimeRange(CMTimeRange(start: .zero, end: tempo(T0))) }
            try? nova.insertTimeRange(CMTimeRange(start: tempo(S), end: tempo(fimFonte)), of: tv, at: tempo(T0))
            idsVideo.append(nova.trackID)
            plano.sobrepostos.append(Sobreposto(trilha: nova.trackID, t0: T0, d: Dp,
                                                x: CGFloat(num(c["x"])), y: CGFloat(num(c["y"])),
                                                w: max(2, par(num(c["w"]))), h: max(2, par(num(c["h"]))),
                                                forma: c["forma"] as? String ?? "retangulo", anim: c["anim"] as? String ?? "",
                                                transformacao: tr2))
            let vol = num(c["volume"])
            if vol > 0.001, let ta = try? await a2.loadTracks(withMediaType: .audio).first,
               let na = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) {
                if T0 > 0.001 { na.insertEmptyTimeRange(CMTimeRange(start: .zero, end: tempo(T0))) }
                try? na.insertTimeRange(CMTimeRange(start: tempo(S), end: tempo(min(fimFonte, S + Dp))), of: ta, at: tempo(T0))
                audiosPip.append((na, T0, Dp, Float(min(1, vol))))
            }
        }

        // voz: cortes secos com micro-fade (mesmo tempo do vídeo)
        var params: [AVMutableAudioMixInputParameters] = []
        let audioCfg = cfg["audio"] as? [String: Any] ?? [:]
        var mapaVoz: [(saida: Double, fonte: Double, dur: Double)] = []
        if let fonteA, let voz = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) {
            let par = AVMutableAudioMixInputParameters(track: voz)
            let vol = Float(limitar(num(audioCfg["volumeOriginal"], 100) / 100))
            var cursor = CMTime.zero
            for s in segs {
                let a = num(s["a"]), b = min(D, num(s["b"]))
                guard b - a > 0.01 else { continue }
                let faixa = CMTimeRange(start: tempo(a), end: tempo(b))
                try? voz.insertTimeRange(faixa, of: fonteA, at: cursor)
                let iniS = cursor.seconds
                let dur = faixa.duration.seconds
                let fd = min(0.015, dur / 4)
                par.setVolumeRamp(fromStartVolume: 0, toEndVolume: vol, timeRange: CMTimeRange(start: tempo(iniS), end: tempo(iniS + fd)))
                par.setVolumeRamp(fromStartVolume: vol, toEndVolume: 0, timeRange: CMTimeRange(start: tempo(iniS + dur - fd), end: tempo(iniS + dur)))
                mapaVoz.append((iniS, a, dur))
                cursor = CMTimeAdd(cursor, faixa.duration)
            }
            params.append(par)
        }

        // música de fundo (repete até o fim, abaixa quando você fala)
        let musCfg = cfg["musica"] as? [String: Any] ?? [:]
        if sim(musCfg["ativa"]), let urlM = n.arquivoComPrefixo(pid, "musica") {
            let am = AVURLAsset(url: urlM)
            if let tm = try? await am.loadTracks(withMediaType: .audio).first,
               let durM = try? await am.load(.duration), durM.seconds > 0.3,
               let faixaM = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) {
                var em = 0.0
                while em < total - 0.01 {
                    let len = min(durM.seconds, total - em)
                    try? faixaM.insertTimeRange(CMTimeRange(start: .zero, end: tempo(len)), of: tm, at: tempo(em))
                    em += len
                }
                let vol = limitar(num(musCfg["volume"], 0.15))
                let fade = musCfg["fade"] == nil || sim(musCfg["fade"])
                let duck = (musCfg["ducking"] == nil || sim(musCfg["ducking"])) && fonteA != nil
                let env = duck && fonteA != nil ? envelopeVoz(asset, fonteA!) : []
                func falando(_ tau: Double) -> Bool {
                    guard !env.isEmpty else { return false }
                    for m in mapaVoz where tau >= m.saida && tau < m.saida + m.dur {
                        let src = m.fonte + (tau - m.saida)
                        // olha uma janela de 0,35 s para trás (o "soltar" do compressor)
                        var k = src - 0.35
                        while k <= src {
                            let i = Int(k / 0.05)
                            if i >= 0 && i < env.count && env[i] > 0.02 { return true }
                            k += 0.05
                        }
                        return false
                    }
                    return false
                }
                func ganho(_ tau: Double) -> Float {
                    var g = vol
                    if fade { g *= limitar(tau / 1) * limitar((total - tau) / 2) }
                    if falando(tau) { g *= 0.3 }
                    return Float(g)
                }
                let par = AVMutableAudioMixInputParameters(track: faixaM)
                var tau = 0.0
                let passo = 0.1
                var anterior = ganho(0)
                while tau < total {
                    let prox = min(total, tau + passo)
                    let g = ganho(prox)
                    par.setVolumeRamp(fromStartVolume: anterior, toEndVolume: g, timeRange: CMTimeRange(start: tempo(tau), end: tempo(prox)))
                    anterior = g
                    tau = prox
                }
                params.append(par)
            }
        }

        // efeitos sonoros
        var fimTrilhasSom: [(AVMutableCompositionTrack, AVMutableAudioMixInputParameters, Double)] = []
        var cacheSom: [String: (AVAssetTrack, Double)] = [:]
        for e in ((cfg["sfx"] as? [[String: Any]]) ?? []).sorted(by: { num($0["t"]) < num($1["t"]) }) {
            let t = num(e["t"])
            guard t < total - 0.05, let nome = e["som"] as? String else { continue }
            if cacheSom[nome] == nil {
                let u = n.sons.appendingPathComponent(nome + ".wav")
                let a3 = AVURLAsset(url: u)
                if let tr3 = try? await a3.loadTracks(withMediaType: .audio).first, let d3 = try? await a3.load(.duration) {
                    cacheSom[nome] = (tr3, d3.seconds)
                }
            }
            guard let som = cacheSom[nome] else { continue }
            let (trSom, durSom) = som
            let len = min(durSom, total - t)
            guard len > 0.01 else { continue }
            var idx = fimTrilhasSom.firstIndex { $0.2 <= t + 0.0001 }
            if idx == nil, let nova = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) {
                fimTrilhasSom.append((nova, AVMutableAudioMixInputParameters(track: nova), 0))
                idx = fimTrilhasSom.count - 1
            }
            guard let i = idx else { continue }
            let (faixa, par, fim) = fimTrilhasSom[i]
            if t > fim + 0.0005 { faixa.insertEmptyTimeRange(CMTimeRange(start: tempo(fim), end: tempo(t))) }
            try? faixa.insertTimeRange(CMTimeRange(start: .zero, end: tempo(len)), of: trSom, at: tempo(max(t, fim)))
            par.setVolume(Float(limitar(num(e["vol"], 0.5))), at: tempo(max(t, fim)))
            fimTrilhasSom[i].2 = max(t, fim) + len
        }
        params += fimTrilhasSom.map { $0.1 }
        for (na, T0, Dp, vol) in audiosPip {
            let par = AVMutableAudioMixInputParameters(track: na)
            par.setVolumeRamp(fromStartVolume: 0, toEndVolume: vol, timeRange: CMTimeRange(start: tempo(T0), end: tempo(T0 + 0.2)))
            par.setVolumeRamp(fromStartVolume: vol, toEndVolume: 0, timeRange: CMTimeRange(start: tempo(max(T0 + 0.2, T0 + Dp - 0.2)), end: tempo(T0 + Dp)))
            params.append(par)
        }

        // vídeo final
        let faixaTotal = CMTimeRange(start: .zero, duration: tempo(total))
        let vc = AVMutableVideoComposition()
        vc.customVideoCompositorClass = Compositor.self
        vc.renderSize = CGSize(width: W, height: H)
        vc.frameDuration = CMTime(value: 1, timescale: CMTimeScale(fps))
        vc.instructions = [Instrucao(timeRange: faixaTotal, trilhas: idsVideo, plano: plano)]
        let mix = AVMutableAudioMix()
        mix.inputParameters = params

        guard let sessao = AVAssetExportSession(asset: comp, presetName: AVAssetExportPresetHighestQuality) else {
            throw Falha(errorDescription: "O iPhone não conseguiu preparar a exportação.")
        }
        let saida = pasta.appendingPathComponent("video_editado.mp4")
        let temp = pasta.appendingPathComponent("exportando.mp4")
        try? FileManager.default.removeItem(at: temp)
        sessao.outputURL = temp
        sessao.outputFileType = .mp4
        sessao.videoComposition = vc
        sessao.audioMix = mix
        sessao.timeRange = faixaTotal
        sessao.shouldOptimizeForNetworkUse = true
        let vigia = Task.detached {
            while !Task.isCancelled {
                n.mudar(pid, "export", ["progresso": min(99, Int(sessao.progress * 100))])
                try? await Task.sleep(nanoseconds: 400_000_000)
            }
        }
        await sessao.export()
        vigia.cancel()
        guard sessao.status == .completed else {
            throw Falha(errorDescription: "O iPhone não conseguiu montar o vídeo: " + (sessao.error?.localizedDescription ?? "erro desconhecido"))
        }
        try? FileManager.default.removeItem(at: saida)
        try FileManager.default.moveItem(at: temp, to: saida)
    }
}

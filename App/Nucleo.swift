// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import Foundation
import AVFoundation
import UIKit
import CineCore

struct InfoMidia {
    var duracao: Double = 0
    var largura: Int = 0
    var altura: Int = 0
    var audio = false
    var fps: Double = 30
}

/// Faz no iPhone o que o servidor.py fazia no PC: guarda projetos, transcreve, gera miniaturas e exporta.
final class Nucleo: @unchecked Sendable {
    static let shared = Nucleo()

    let fm = FileManager.default
    let base: URL
    let projetos: URL
    let marca: URL
    let configURL: URL
    let web: URL
    let sons: URL
    private let trava = NSLock()
    private var estados: [String: [String: [String: Any]]] = [:]

    init() {
        base = fm.urls(for: .documentDirectory, in: .userDomainMask)[0]
        projetos = base.appendingPathComponent("projetos", isDirectory: true)
        marca = base.appendingPathComponent("marca", isDirectory: true)
        configURL = base.appendingPathComponent("config.json")
        web = Bundle.main.url(forResource: "web", withExtension: nil) ?? Bundle.main.bundleURL.appendingPathComponent("web")
        sons = Bundle.main.url(forResource: "sons", withExtension: nil) ?? Bundle.main.bundleURL.appendingPathComponent("sons")
        try? fm.createDirectory(at: projetos, withIntermediateDirectories: true)
        try? fm.createDirectory(at: marca, withIntermediateDirectories: true)
    }

    // MARK: estado de cada projeto (transcrição, exportação, miniaturas)

    func estado(_ pid: String) -> [String: [String: Any]] {
        trava.lock()
        defer { trava.unlock() }
        return estados[pid] ?? Nucleo.estadoInicial
    }

    static let estadoInicial: [String: [String: Any]] = [
        "transcricao": ["estado": "parado", "progresso": 0],
        "export": ["estado": "parado", "progresso": 0],
        "miniaturas": ["estado": "parado", "total": 0, "passo": 1],
    ]

    func mudar(_ pid: String, _ parte: String, _ valores: [String: Any]) {
        trava.lock()
        var e = estados[pid] ?? Nucleo.estadoInicial
        var p = e[parte] ?? [:]
        for (k, v) in valores { p[k] = v }
        e[parte] = p
        estados[pid] = e
        trava.unlock()
    }

    // MARK: pastas e arquivos

    func pasta(_ pid: String) throws -> URL {
        guard pid.count == 12, pid.allSatisfy({ "0123456789abcdef".contains($0) }) else {
            throw NSError(domain: "CinePro", code: 400, userInfo: [NSLocalizedDescriptionKey: "id inválido"])
        }
        return projetos.appendingPathComponent(pid, isDirectory: true)
    }

    func arquivoComPrefixo(_ pid: String, _ prefixo: String) -> URL? {
        guard let p = try? pasta(pid), let itens = try? fm.contentsOfDirectory(atPath: p.path) else { return nil }
        for n in itens.sorted() where n.hasPrefix(prefixo + ".") { return p.appendingPathComponent(n) }
        return nil
    }

    func video(_ pid: String) -> URL? { arquivoComPrefixo(pid, "video") }

    func logo() -> URL? {
        guard let itens = try? fm.contentsOfDirectory(atPath: marca.path) else { return nil }
        for n in itens.sorted() where n.hasPrefix("logo.") { return marca.appendingPathComponent(n) }
        return nil
    }

    func lerConfig() -> [String: Any] {
        guard let d = try? Data(contentsOf: configURL), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else {
            return ["provedor": "regras", "chave": "", "modelo": ""]
        }
        return o
    }

    func salvarConfig(_ c: [String: Any]) {
        if let d = try? JSONSerialization.data(withJSONObject: c) { try? d.write(to: configURL, options: .atomic) }
    }

    static func extensao(_ nome: String, padrao: String, aceitas: Set<String>) -> String {
        let e = (nome as NSString).pathExtension.lowercased()
        return aceitas.contains(e) ? e : padrao
    }

    static func novoId() -> String {
        String(UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased().prefix(12))
    }

    // MARK: sondar

    func sondar(_ url: URL?) async -> InfoMidia {
        var info = InfoMidia()
        guard let url else { return info }
        let asset = AVURLAsset(url: url)
        if let d = try? await asset.load(.duration) { info.duracao = d.seconds.isFinite ? d.seconds : 0 }
        if let v = try? await asset.loadTracks(withMediaType: .video).first,
           let props = try? await v.load(.naturalSize, .preferredTransform, .nominalFrameRate) {
            let (tam, tr, fps) = props
            let r = CGRect(origin: .zero, size: tam).applying(tr)
            info.largura = Int(abs(r.width).rounded())
            info.altura = Int(abs(r.height).rounded())
            if fps > 1 { info.fps = Double(min(60, max(24, fps.rounded()))) }
        }
        if let a = try? await asset.loadTracks(withMediaType: .audio), !a.isEmpty { info.audio = true }
        return info
    }

    // MARK: miniaturas da linha do tempo

    func passoMiniaturas(_ d: Double) -> Double { d <= 60 ? 0.5 : d <= 300 ? 1 : 2 }

    func gerarMiniaturas(_ pid: String) async {
        guard let p = try? pasta(pid), let v = video(pid) else { return }
        let d = max(1, await sondar(v).duracao)
        let passo = passoMiniaturas(d)
        let pm = p.appendingPathComponent("miniaturas", isDirectory: true)
        try? fm.removeItem(at: pm)
        try? fm.createDirectory(at: pm, withIntermediateDirectories: true)
        mudar(pid, "miniaturas", ["estado": "gerando", "passo": passo])
        let g = AVAssetImageGenerator(asset: AVURLAsset(url: v))
        g.appliesPreferredTrackTransform = true
        g.maximumSize = CGSize(width: 400, height: 96)
        let tol = CMTime(seconds: passo / 2, preferredTimescale: 600)
        g.requestedTimeToleranceBefore = tol
        g.requestedTimeToleranceAfter = tol
        let n = max(1, Int((d / passo).rounded(.up)))
        var feitas = 0
        for i in 0..<n {
            let t = min(d - 0.05, Double(i) * passo)
            if let r = try? await g.image(at: CMTime(seconds: max(0, t), preferredTimescale: 600)),
               let jpg = UIImage(cgImage: r.image).jpegData(compressionQuality: 0.6) {
                try? jpg.write(to: pm.appendingPathComponent(String(format: "%05d.jpg", i + 1)))
                feitas = i + 1
            }
        }
        mudar(pid, "miniaturas", ["estado": "pronto", "total": feitas, "passo": passo])
    }

    // MARK: transcrição (reconhecimento de fala da Apple, no iPhone)

    func transcrever(_ pid: String) async {
        mudar(pid, "transcricao", ["estado": "transcrevendo", "progresso": 0, "erro": NSNull()])
        await MainActor.run { UIApplication.shared.isIdleTimerDisabled = true }
        defer { Task { @MainActor in UIApplication.shared.isIdleTimerDisabled = false } }
        do {
            guard let v = video(pid), let p = try? pasta(pid) else { throw NSError(domain: "CinePro", code: 1, userInfo: [NSLocalizedDescriptionKey: "vídeo não encontrado"]) }
            let d = await sondar(v).duracao
            let pals = try await Transcricao.transcrever(video: v, duracao: d) { [weak self] f in
                self?.mudar(pid, "transcricao", ["progresso": min(99, Int(f * 100))])
            }
            let lista: [[String: Any]] = pals.compactMap { w in
                let t = w.texto.trimmingCharacters(in: .whitespacesAndNewlines)
                if t.isEmpty { return nil }
                return ["w": t, "s": (w.inicio * 100).rounded() / 100, "e": (w.fim * 100).rounded() / 100]
            }
            if let dados = try? JSONSerialization.data(withJSONObject: lista) {
                try? dados.write(to: p.appendingPathComponent("transcricao.json"))
            }
            mudar(pid, "transcricao", ["estado": "pronto", "progresso": 100, "palavras": lista])
        } catch {
            mudar(pid, "transcricao", ["estado": "erro", "erro": error.localizedDescription])
        }
    }

    // MARK: imagens

    /// HEIC e outras fotos viram JPG (o desenho da prévia e da exportação usa JPG/PNG).
    func converterImagem(_ url: URL, destino: URL) -> Bool {
        guard let img = UIImage(contentsOfFile: url.path) else { return false }
        let maior = max(img.size.width, img.size.height)
        let escala = min(1, 2400 / max(1, maior))
        let tam = CGSize(width: (img.size.width * escala).rounded(), height: (img.size.height * escala).rounded())
        let f = UIGraphicsImageRendererFormat()
        f.scale = 1
        let r = UIGraphicsImageRenderer(size: tam, format: f).image { _ in img.draw(in: CGRect(origin: .zero, size: tam)) }
        guard let jpg = r.jpegData(compressionQuality: 0.9) else { return false }
        return (try? jpg.write(to: destino)) != nil
    }
}

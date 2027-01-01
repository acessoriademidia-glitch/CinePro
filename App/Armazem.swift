// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import Foundation
import SwiftUI
import UIKit
import CoreTransferable
import UniformTypeIdentifiers
import AVFoundation
import CineCore

/// Guarda os projetos em Documentos/Projetos/<id>/ (aparece no app Arquivos).
enum Armazem {
    static var documentos: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    }
    static var pastaProjetos: URL {
        let u = documentos.appendingPathComponent("Projetos", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }
    static var pastaMarca: URL {
        let u = documentos.appendingPathComponent("Marca", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }
    static var arquivoLogo: URL { pastaMarca.appendingPathComponent("logo.png") }

    static func pasta(_ id: UUID) -> URL {
        let u = pastaProjetos.appendingPathComponent(id.uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }
    static func video(_ p: Projeto) -> URL { pasta(p.id).appendingPathComponent(p.arquivoVideo) }
    static func musica(_ p: Projeto) -> URL? {
        guard let m = p.audio.musica else { return nil }
        return pasta(p.id).appendingPathComponent(m)
    }

    static func listar() -> [Projeto] {
        let itens = (try? FileManager.default.contentsOfDirectory(at: pastaProjetos, includingPropertiesForKeys: nil)) ?? []
        var saida: [Projeto] = []
        let dec = JSONDecoder()
        for pasta in itens {
            let arq = pasta.appendingPathComponent("projeto.json")
            if let d = try? Data(contentsOf: arq), let p = try? dec.decode(Projeto.self, from: d) {
                saida.append(p)
            }
        }
        return saida.sorted { $0.alterado > $1.alterado }
    }

    static func salvar(_ p: Projeto) {
        var copia = p
        copia.alterado = Date()
        let enc = JSONEncoder()
        if let d = try? enc.encode(copia) {
            try? d.write(to: pasta(p.id).appendingPathComponent("projeto.json"), options: .atomic)
        }
    }

    static func apagar(_ p: Projeto) {
        try? FileManager.default.removeItem(at: pastaProjetos.appendingPathComponent(p.id.uuidString))
    }

    /// Cria um projeto novo copiando o vídeo escolhido.
    static func criar(de origem: URL) async throws -> Projeto {
        let id = UUID()
        let ext = origem.pathExtension.isEmpty ? "mov" : origem.pathExtension.lowercased()
        let nomeArq = "video." + ext
        let destino = pasta(id).appendingPathComponent(nomeArq)
        try? FileManager.default.removeItem(at: destino)
        try FileManager.default.copyItem(at: origem, to: destino)
        let asset = AVURLAsset(url: destino)
        let dur = try await asset.load(.duration).seconds
        let f = DateFormatter()
        f.locale = Locale(identifier: "pt_BR")
        f.dateFormat = "d 'de' MMM, HH:mm"
        let p = Projeto(id: id, nome: "Vídeo " + f.string(from: Date()), arquivoVideo: nomeArq, duracao: dur.isFinite ? dur : 0)
        salvar(p)
        return p
    }

    static func logo() -> UIImage? {
        guard let d = try? Data(contentsOf: arquivoLogo) else { return nil }
        return UIImage(data: d)
    }

    static func salvarLogo(_ dados: Data) {
        guard let img = UIImage(data: dados) else { return }
        // reduz para no máx. 800 px e guarda em PNG (mantém transparência)
        let maior = max(img.size.width, img.size.height)
        let escala = min(1, 800 / max(1, maior))
        let tam = CGSize(width: img.size.width * escala, height: img.size.height * escala)
        let formato = UIGraphicsImageRendererFormat()
        formato.scale = 1
        formato.opaque = false
        let r = UIGraphicsImageRenderer(size: tam, format: formato).image { _ in
            img.draw(in: CGRect(origin: .zero, size: tam))
        }
        if let png = r.pngData() { try? png.write(to: arquivoLogo, options: .atomic) }
    }
}

/// Vídeo vindo da galeria (PhotosPicker).
struct FilmeArquivo: Transferable {
    let url: URL
    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(contentType: .movie) { filme in
            SentTransferredFile(filme.url)
        } importing: { recebido in
            let ext = recebido.file.pathExtension.isEmpty ? "mov" : recebido.file.pathExtension
            let destino = FileManager.default.temporaryDirectory
                .appendingPathComponent("entrada-\(UUID().uuidString).\(ext)")
            try FileManager.default.copyItem(at: recebido.file, to: destino)
            return FilmeArquivo(url: destino)
        }
    }
}

extension Color {
    init(hex: String) {
        self.init(uiColor: UIColor(hex: hex))
    }
    var hex: String { UIColor(self).hex }
}

extension UIColor {
    convenience init(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        if s.hasPrefix("#") { s.removeFirst() }
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        if s.count == 8 {
            self.init(red: CGFloat((v >> 24) & 0xFF) / 255, green: CGFloat((v >> 16) & 0xFF) / 255,
                      blue: CGFloat((v >> 8) & 0xFF) / 255, alpha: CGFloat(v & 0xFF) / 255)
        } else {
            self.init(red: CGFloat((v >> 16) & 0xFF) / 255, green: CGFloat((v >> 8) & 0xFF) / 255,
                      blue: CGFloat(v & 0xFF) / 255, alpha: 1)
        }
    }
    var hex: String {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        getRed(&r, green: &g, blue: &b, alpha: &a)
        func c(_ x: CGFloat) -> Int { Int((min(1, max(0, x)) * 255).rounded()) }
        return String(format: "#%02X%02X%02X", c(r), c(g), c(b))
    }
}

func formatarTempo(_ t: Double) -> String {
    guard t.isFinite, t >= 0 else { return "0:00" }
    let s = Int(t.rounded(.down))
    return String(format: "%d:%02d", s / 60, s % 60)
}

func formatarTempoFino(_ t: Double) -> String {
    guard t.isFinite, t >= 0 else { return "0:00.0" }
    let s = Int(t.rounded(.down))
    let d = Int((t - Double(s)) * 10)
    return String(format: "%d:%02d.%d", s / 60, s % 60, d)
}

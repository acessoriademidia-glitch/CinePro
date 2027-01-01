// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import Foundation
import AVFoundation
import Speech
import CineCore

enum ErroTranscricao: LocalizedError {
    case semPermissao, semReconhecedor, semAudio, falhaAudio(String)
    var errorDescription: String? {
        switch self {
        case .semPermissao:
            return "O CinePro precisa da permissão de Reconhecimento de Fala. Abra Ajustes › CinePro e ative."
        case .semReconhecedor:
            return "O reconhecimento de fala em português não está disponível agora. Ligue a internet ou baixe o português em Ajustes › Geral › Teclado › Ditado."
        case .semAudio:
            return "Esse vídeo não tem som para transcrever."
        case .falhaAudio(let m):
            return "Não consegui separar o áudio do vídeo: \(m)"
        }
    }
}

/// Transcrição no próprio iPhone (reconhecimento de fala da Apple), palavra por palavra.
enum Transcricao {
    static func pedirPermissao() async -> Bool {
        await withCheckedContinuation { cont in
            SFSpeechRecognizer.requestAuthorization { estado in
                cont.resume(returning: estado == .authorized)
            }
        }
    }

    /// Transcreve em pedaços de ~50 s (limite do reconhecedor) e junta as palavras.
    static func transcrever(video: URL, duracao: Double, progresso: @escaping @MainActor (Double) -> Void) async throws -> [Palavra] {
        guard await pedirPermissao() else { throw ErroTranscricao.semPermissao }
        guard let rec = SFSpeechRecognizer(locale: Locale(identifier: "pt-BR")), rec.isAvailable else {
            throw ErroTranscricao.semReconhecedor
        }
        let asset = AVURLAsset(url: video)
        let audios = try await asset.loadTracks(withMediaType: .audio)
        guard !audios.isEmpty else { throw ErroTranscricao.semAudio }

        let pedaco = 50.0
        var inicio = 0.0
        var todas: [Palavra] = []
        let total = max(duracao, 0.1)
        while inicio < duracao - 0.05 {
            let fim = min(duracao, inicio + pedaco)
            let arquivo = try await extrairAudio(asset: asset, de: inicio, ate: fim)
            defer { try? FileManager.default.removeItem(at: arquivo) }
            let palavras = try await reconhecer(arquivo: arquivo, rec: rec)
            for p in palavras {
                todas.append(Palavra(texto: p.texto, inicio: p.inicio + inicio, fim: p.fim + inicio))
            }
            inicio = fim
            let feito = min(1, inicio / total)
            await progresso(feito)
        }
        return todas.sorted { $0.inicio < $1.inicio }
    }

    static func extrairAudio(asset: AVAsset, de ini: Double, ate fim: Double) async throws -> URL {
        let saida = FileManager.default.temporaryDirectory.appendingPathComponent("trecho-\(UUID().uuidString).m4a")
        guard let sessao = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetAppleM4A) else {
            throw ErroTranscricao.falhaAudio("sem exportador")
        }
        sessao.outputURL = saida
        sessao.outputFileType = .m4a
        sessao.timeRange = CMTimeRange(start: CMTime(seconds: ini, preferredTimescale: 600),
                                       end: CMTime(seconds: fim, preferredTimescale: 600))
        await sessao.export()
        if sessao.status != .completed {
            throw ErroTranscricao.falhaAudio(sessao.error?.localizedDescription ?? "erro desconhecido")
        }
        return saida
    }

    static func reconhecer(arquivo: URL, rec: SFSpeechRecognizer) async throws -> [Palavra] {
        let pedido = SFSpeechURLRecognitionRequest(url: arquivo)
        pedido.shouldReportPartialResults = false
        pedido.taskHint = .dictation
        pedido.addsPunctuation = true
        if rec.supportsOnDeviceRecognition { pedido.requiresOnDeviceRecognition = true }

        return try await withCheckedThrowingContinuation { cont in
            let entrega = Finalizador(cont)
            _ = rec.recognitionTask(with: pedido) { resultado, erro in
                if let resultado, resultado.isFinal {
                    let pals = resultado.bestTranscription.segments.map { s in
                        Palavra(texto: s.substring, inicio: s.timestamp, fim: s.timestamp + max(0.05, s.duration))
                    }
                    entrega.acabar(.success(pals))
                } else if let erro {
                    // "Sem fala detectada" não é erro para nós: trecho em silêncio.
                    let ns = erro as NSError
                    if ns.code == 1110 || ns.code == 203 || ns.code == 1101 {
                        entrega.acabar(.success([]))
                    } else {
                        entrega.acabar(.failure(erro))
                    }
                }
            }
        }
    }
}

/// Garante que a resposta do reconhecedor só seja entregue uma vez.
final class Finalizador: @unchecked Sendable {
    private var cont: CheckedContinuation<[Palavra], Error>?
    private let trava = NSLock()
    init(_ c: CheckedContinuation<[Palavra], Error>) { cont = c }
    func acabar(_ r: Result<[Palavra], Error>) {
        trava.lock()
        let c = cont
        cont = nil
        trava.unlock()
        c?.resume(with: r)
    }
}

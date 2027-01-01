// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import Foundation
import AVFoundation
import CoreImage
import ImageIO
import Photos
import UIKit
import CineCore

enum ErroMontagem: LocalizedError {
    case semVideo, semExportador, falhou(String), semPermissaoFotos
    var errorDescription: String? {
        switch self {
        case .semVideo: return "Não encontrei imagem nesse vídeo."
        case .semExportador: return "O iPhone não conseguiu preparar a exportação."
        case .falhou(let m): return "A exportação falhou: \(m)"
        case .semPermissaoFotos: return "Permita que o CinePro adicione vídeos em Ajustes › CinePro › Fotos."
        }
    }
}

struct InfoVideo {
    let tamanhoNatural: CGSize
    let transformacao: CGAffineTransform
}

/// Vídeo montado com os cortes aplicados.
struct Montado {
    let composicao: AVMutableComposition
    let mapa: Mapa
    let info: InfoVideo
    let faixaAudio: AVMutableCompositionTrack?
    let faixaMusica: AVMutableCompositionTrack?
}

enum Montagem {
    static let tamanhoFinal = CGSize(width: 1080, height: 1920)
    static let tamanhoPrevia = CGSize(width: 720, height: 1280)

    static func tempo(_ s: Double) -> CMTime { CMTime(seconds: s, preferredTimescale: 600) }

    static func montar(_ p: Projeto) async throws -> Montado {
        let asset = AVURLAsset(url: Armazem.video(p))
        let videos = try await asset.loadTracks(withMediaType: .video)
        guard let v = videos.first else { throw ErroMontagem.semVideo }
        let (natural, transf) = try await v.load(.naturalSize, .preferredTransform)
        let audios = try await asset.loadTracks(withMediaType: .audio)
        let duracaoAsset = try await asset.load(.duration).seconds
        let duracao = p.duracao > 0 ? min(p.duracao, duracaoAsset) : duracaoAsset

        let comp = AVMutableComposition()
        guard let cv = comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else {
            throw ErroMontagem.semVideo
        }
        let ca = audios.isEmpty ? nil : comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
        let trechos = Edicao.trechos(duracao: duracao, cortes: p.cortes)
        var cursor = CMTime.zero
        for t in trechos {
            let faixa = CMTimeRange(start: tempo(t.inicio), end: tempo(t.fim))
            try cv.insertTimeRange(faixa, of: v, at: cursor)
            if let ca, let a = audios.first {
                try? ca.insertTimeRange(faixa, of: a, at: cursor)
            }
            cursor = CMTimeAdd(cursor, faixa.duration)
        }
        cv.preferredTransform = transf

        var cm: AVMutableCompositionTrack? = nil
        if let urlMusica = Armazem.musica(p), FileManager.default.fileExists(atPath: urlMusica.path) {
            let m = AVURLAsset(url: urlMusica)
            if let faixaM = try? await m.loadTracks(withMediaType: .audio).first,
               let durM = try? await m.load(.duration), durM.seconds > 0.5,
               let nova = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) {
                var em = CMTime.zero
                while CMTimeCompare(em, cursor) < 0 {
                    let resta = CMTimeSubtract(cursor, em)
                    let len = CMTimeMinimum(resta, durM)
                    try? nova.insertTimeRange(CMTimeRange(start: .zero, duration: len), of: faixaM, at: em)
                    em = CMTimeAdd(em, len)
                }
                cm = nova
            }
        }
        return Montado(composicao: comp, mapa: Mapa(trechos: trechos),
                       info: InfoVideo(tamanhoNatural: natural, transformacao: transf),
                       faixaAudio: ca, faixaMusica: cm)
    }

    /// Volume do som original (com micro-fades nos cortes para não estalar) e da música.
    static func mixagem(_ m: Montado, _ p: Projeto) -> AVMutableAudioMix {
        var params: [AVMutableAudioMixInputParameters] = []
        if let ca = m.faixaAudio {
            let par = AVMutableAudioMixInputParameters(track: ca)
            let vol = Float(max(0, min(1, p.audio.volumeOriginal)))
            let rampa = 0.015
            for (i, t) in m.mapa.trechos.enumerated() {
                let ini = m.mapa.inicioSaida[i]
                let fim = ini + t.duracao
                if t.duracao > rampa * 3 {
                    par.setVolumeRamp(fromStartVolume: 0, toEndVolume: vol, timeRange: CMTimeRange(start: tempo(ini), end: tempo(ini + rampa)))
                    par.setVolumeRamp(fromStartVolume: vol, toEndVolume: 0, timeRange: CMTimeRange(start: tempo(fim - rampa), end: tempo(fim)))
                } else {
                    par.setVolume(vol, at: tempo(ini))
                }
            }
            params.append(par)
        }
        if let cm = m.faixaMusica {
            let par = AVMutableAudioMixInputParameters(track: cm)
            let vol = Float(max(0, min(1, p.audio.volumeMusica)))
            let total = m.mapa.duracaoSaida
            par.setVolume(vol, at: .zero)
            if total > 2.5 {
                par.setVolumeRamp(fromStartVolume: vol, toEndVolume: 0, timeRange: CMTimeRange(start: tempo(total - 1.5), end: tempo(total)))
            }
            params.append(par)
        }
        let mix = AVMutableAudioMix()
        mix.inputParameters = params
        return mix
    }

    /// Cada quadro passa por aqui: enquadra em 9:16, aplica a cor e desenha legenda, cards e logo.
    static func composicaoVideo(_ m: Montado, cena: Cena, tamanho: CGSize, previa: Bool) -> AVMutableVideoComposition {
        let info = m.info
        let vc = AVMutableVideoComposition(asset: m.composicao, applyingCIFiltersWithHandler: { pedido in
            let img = quadroFinal(pedido.sourceImage, tSaida: pedido.compositionTime.seconds, info: info,
                                  cena: cena, tamanho: tamanho, previa: previa)
            pedido.finish(with: img, context: nil)
        })
        vc.renderSize = tamanho
        vc.frameDuration = CMTime(value: 1, timescale: 30)
        return vc
    }

    static func orientar(_ img: CIImage, _ info: InfoVideo) -> CIImage {
        let t = info.transformacao
        let girado = info.tamanhoNatural.applying(t)
        let ow = abs(girado.width), oh = abs(girado.height)
        let e = img.extent
        if abs(e.width - ow) < 2 && abs(e.height - oh) < 2 { return img }
        let o: CGImagePropertyOrientation
        if t.b > 0.5 && t.c < -0.5 {
            o = .right
        } else if t.b < -0.5 && t.c > 0.5 {
            o = .left
        } else if t.a < -0.5 && t.d < -0.5 {
            o = .down
        } else {
            o = .up
        }
        return img.oriented(o)
    }

    static func quadroFinal(_ fonte: CIImage, tSaida: Double, info: InfoVideo, cena: Cena, tamanho: CGSize, previa: Bool) -> CIImage {
        var img = orientar(fonte, info)
        img = img.transformed(by: CGAffineTransform(translationX: -img.extent.minX, y: -img.extent.minY))
        let w = max(1, img.extent.width), h = max(1, img.extent.height)
        let s = max(tamanho.width / w, tamanho.height / h)
        img = img.transformed(by: CGAffineTransform(scaleX: s, y: s))
        img = img.transformed(by: CGAffineTransform(translationX: (tamanho.width - w * s) / 2, y: (tamanho.height - h * s) / 2))
        let area = CGRect(origin: .zero, size: tamanho)
        let (q, mapa, _) = cena.estado()
        img = Filtros.aplicar(q.projeto.cor, img.clampedToExtent().cropped(to: area.insetBy(dx: -40, dy: -40))).cropped(to: area)
        let tFonte = mapa.fonte(deSaida: tSaida)
        if let camada = cena.camada(tFonte: tFonte, tamanho: tamanho, previa: previa) {
            img = camada.composited(over: img)
        }
        return img.composited(over: CIImage(color: CIColor.black).cropped(to: area)).cropped(to: area)
    }

    // MARK: exportar

    static func exportar(_ p: Projeto, frases: [Frase], logo: UIImage?, progresso: @escaping @MainActor (Double) -> Void) async throws -> URL {
        let m = try await montar(p)
        let cena = Cena(quadro: Quadro(projeto: p, frases: frases, logo: logo, versao: 0), mapa: m.mapa)
        let vc = composicaoVideo(m, cena: cena, tamanho: tamanhoFinal, previa: false)
        guard let sessao = AVAssetExportSession(asset: m.composicao, presetName: AVAssetExportPresetHighestQuality) else {
            throw ErroMontagem.semExportador
        }
        let nomeLimpo = p.nome.components(separatedBy: CharacterSet.alphanumerics.inverted).filter { !$0.isEmpty }.joined(separator: "-")
        let saida = FileManager.default.temporaryDirectory.appendingPathComponent("CinePro-\(nomeLimpo.isEmpty ? "video" : nomeLimpo).mp4")
        try? FileManager.default.removeItem(at: saida)
        sessao.outputURL = saida
        sessao.outputFileType = .mp4
        sessao.videoComposition = vc
        sessao.audioMix = mixagem(m, p)
        sessao.shouldOptimizeForNetworkUse = true

        let vigia = Task {
            while !Task.isCancelled {
                await progresso(Double(sessao.progress))
                try? await Task.sleep(nanoseconds: 250_000_000)
            }
        }
        await sessao.export()
        vigia.cancel()
        if sessao.status != .completed {
            throw ErroMontagem.falhou(sessao.error?.localizedDescription ?? "status \(sessao.status.rawValue)")
        }
        await progresso(1)
        return saida
    }

    static func salvarNaGaleria(_ url: URL) async throws {
        let estado = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard estado == .authorized || estado == .limited else { throw ErroMontagem.semPermissaoFotos }
        try await PHPhotoLibrary.shared().performChanges {
            _ = PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: url)
        }
    }
}

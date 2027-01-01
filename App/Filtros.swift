// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import CoreImage
import CineCore

/// Filtros de cor (mesmo resultado na prévia e no vídeo exportado).
enum Filtros {
    static func f(_ nome: String, _ img: CIImage, _ p: [String: Any] = [:]) -> CIImage {
        guard let filtro = CIFilter(name: nome) else { return img }
        filtro.setValue(img, forKey: kCIInputImageKey)
        for (k, v) in p { filtro.setValue(v, forKey: k) }
        return filtro.outputImage ?? img
    }

    static func matriz(_ img: CIImage, r: [CGFloat], g: [CGFloat], b: [CGFloat], soma: [CGFloat] = [0, 0, 0]) -> CIImage {
        f("CIColorMatrix", img, [
            "inputRVector": CIVector(x: r[0], y: r[1], z: r[2], w: 0),
            "inputGVector": CIVector(x: g[0], y: g[1], z: g[2], w: 0),
            "inputBVector": CIVector(x: b[0], y: b[1], z: b[2], w: 0),
            "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 1),
            "inputBiasVector": CIVector(x: soma[0], y: soma[1], z: soma[2], w: 0),
        ])
    }

    static func controles(_ img: CIImage, brilho: Double = 0, contraste: Double = 1, saturacao: Double = 1) -> CIImage {
        f("CIColorControls", img, [
            kCIInputBrightnessKey: brilho,
            kCIInputContrastKey: contraste,
            kCIInputSaturationKey: saturacao,
        ])
    }

    static func vinheta(_ img: CIImage, _ forca: Double) -> CIImage {
        f("CIVignette", img, [kCIInputIntensityKey: forca, kCIInputRadiusKey: 1.6])
    }

    static func aplicar(_ c: ConfigCor, _ entrada: CIImage) -> CIImage {
        let area = entrada.extent
        var img = entrada
        switch c.filtro {
        case .original:
            break
        case .vivido:
            img = f("CIVibrance", img, ["inputAmount": 0.6])
            img = controles(img, contraste: 1.06, saturacao: 1.18)
        case .quente:
            img = matriz(img, r: [1.08, 0, 0], g: [0, 1.02, 0], b: [0, 0, 0.86], soma: [0.02, 0.01, 0])
        case .frio:
            img = matriz(img, r: [0.9, 0, 0], g: [0, 1.0, 0], b: [0, 0, 1.1], soma: [0, 0.005, 0.025])
        case .cinema:
            img = controles(img, brilho: -0.02, contraste: 1.14, saturacao: 0.82)
            img = matriz(img, r: [1.02, 0, 0], g: [0, 1.0, 0], b: [0, 0, 1.0], soma: [-0.01, 0.008, 0.025])
            img = vinheta(img, 0.9)
        case .tealLaranja:
            img = matriz(img, r: [1.12, 0.02, -0.08], g: [-0.02, 1.0, 0.04], b: [-0.1, 0.1, 1.02], soma: [0, 0, 0.02])
            img = controles(img, contraste: 1.08, saturacao: 1.1)
        case .vintage:
            img = f("CISepiaTone", img, [kCIInputIntensityKey: 0.32])
            img = controles(img, brilho: 0.02, contraste: 0.92, saturacao: 0.9)
            img = vinheta(img, 0.7)
        case .pb:
            img = controles(img, contraste: 1.15, saturacao: 0)
        }
        if c.filtro != .original && c.intensidade < 0.999 {
            img = f("CIDissolveTransition", entrada, [kCIInputTargetImageKey: img, kCIInputTimeKey: max(0, c.intensidade)])
        }
        if abs(c.brilho) > 0.001 || abs(c.contraste - 1) > 0.001 || abs(c.saturacao - 1) > 0.001 {
            img = controles(img, brilho: c.brilho, contraste: c.contraste, saturacao: c.saturacao)
        }
        return img.cropped(to: area)
    }
}

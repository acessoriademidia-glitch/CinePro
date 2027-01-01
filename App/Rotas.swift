// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import Foundation
import UIKit

/// As mesmas rotas do servidor do PC, para a tela do CinePro funcionar igual no iPhone.
extension Nucleo {
    func tratar(_ p: Pedido) async -> Resposta {
        do {
            if p.metodo == "POST" { return try await post(p) }
            return try await get(p)
        } catch {
            return .erro("Erro no CinePro: \(error.localizedDescription)", status: 500)
        }
    }

    private func get(_ p: Pedido) async throws -> Resposta {
        let x = p.partes
        if x.isEmpty || x == ["index.html"] || x == ["entrar"] {
            return .arquivo(web.appendingPathComponent("index.html"), pedido: p)
        }
        switch x[0] {
        case "favicon.ico":
            return .arquivo(web.appendingPathComponent("img/favicon.png"), pedido: p, cache: true)
        case "web":
            let alvo = x.dropFirst().reduce(web) { $0.appendingPathComponent($1) }.standardizedFileURL
            guard alvo.path.hasPrefix(web.standardizedFileURL.path), !x.contains("..") else { return .erro("proibido", status: 403) }
            return .arquivo(alvo, pedido: p, cache: false)
        case "media" where x.count > 1:
            return .arquivo(video(x[1]), pedido: p)
        case "musica" where x.count > 1:
            return .arquivo(arquivoComPrefixo(x[1], "musica"), pedido: p)
        case "sons" where x.count > 1:
            let nome = (x[1] as NSString).deletingPathExtension
            return .arquivo(sons.appendingPathComponent(nome + ".wav"), pedido: p)
        case "logo":
            return .arquivo(logo(), pedido: p)
        case "midia" where x.count > 2:
            return .arquivo(try pasta(x[1]).appendingPathComponent("midia").appendingPathComponent((x[2] as NSString).lastPathComponent), pedido: p, cache: true)
        case "lut" where x.count > 1:
            return .arquivo(try pasta(x[1]).appendingPathComponent("lut_usuario.cube"), pedido: p)
        case "miniatura" where x.count > 2:
            let n = Int(x[2]) ?? 1
            return .arquivo(try pasta(x[1]).appendingPathComponent("miniaturas").appendingPathComponent(String(format: "%05d.jpg", n)), pedido: p, cache: true)
        case "api":
            break
        default:
            return .erro("rota desconhecida", status: 404)
        }
        guard x.count >= 2 else { return .erro("rota desconhecida", status: 404) }
        switch x[1] {
        case "status" where x.count > 2:
            _ = try pasta(x[2])
            return .json(estado(x[2]))
        case "projeto" where x.count > 2:
            let arq = try pasta(x[2]).appendingPathComponent("projeto.json")
            guard let d = try? Data(contentsOf: arq), var o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return .json([String: Any]()) }
            o["_temMusica"] = arquivoComPrefixo(x[2], "musica") != nil
            return .json(o)
        case "miniaturas" where x.count > 2:
            let pid = x[2]
            let pm = try pasta(pid).appendingPathComponent("miniaturas")
            let st = estado(pid)["miniaturas"] ?? [:]
            if (st["estado"] as? String) == "parado" {
                if let itens = try? fm.contentsOfDirectory(atPath: pm.path), !itens.isEmpty {
                    let d = await sondar(video(pid)).duracao
                    mudar(pid, "miniaturas", ["estado": "pronto", "total": itens.count, "passo": passoMiniaturas(d)])
                } else if video(pid) != nil {
                    mudar(pid, "miniaturas", ["estado": "gerando"])
                    Task.detached { await self.gerarMiniaturas(pid) }
                }
            }
            return .json(estado(pid)["miniaturas"] ?? [:])
        case "projetos":
            var lista: [[String: Any]] = []
            for pid in (try? fm.contentsOfDirectory(atPath: projetos.path)) ?? [] {
                let pj = projetos.appendingPathComponent(pid).appendingPathComponent("projeto.json")
                guard let d = try? Data(contentsOf: pj), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { continue }
                let salvo = ((try? fm.attributesOfItem(atPath: pj.path))?[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0
                lista.append(["id": pid, "nome": o["nome"] as? String ?? pid, "salvo": salvo])
            }
            lista.sort { ($0["salvo"] as? Double ?? 0) > ($1["salvo"] as? Double ?? 0) }
            return .json(Array(lista.prefix(30)))
        case "baixar" where x.count > 2:
            return .arquivo(try pasta(x[2]).appendingPathComponent("video_editado.mp4"), pedido: p, baixarComo: "video_editado.mp4")
        case "celular":
            return .json(["local": false])
        case "logo-info":
            return .json(["existe": logo() != nil])
        case "config":
            let c = lerConfig()
            return .json(["provedor": c["provedor"] as? String ?? "regras", "modelo": c["modelo"] as? String ?? "",
                          "temChave": !((c["chave"] as? String) ?? "").isEmpty])
        case "saude":
            return .json(["ffmpeg": true, "whisper": true])
        default:
            return .erro("rota desconhecida", status: 404)
        }
    }

    private func post(_ p: Pedido) async throws -> Resposta {
        let x = p.partes
        guard x.count >= 2, x[0] == "api" else { return .erro("rota desconhecida", status: 404) }
        let nomeEnviado = (p.cabecalho("x-nome") ?? "").removingPercentEncoding ?? ""
        switch x[1] {
        case "celular":
            return .json(["local": false, "ativo": false])
        case "upload":
            let ext = Nucleo.extensao(nomeEnviado, padrao: "mp4", aceitas: ["mp4", "mov", "m4v", "webm"])
            let pid = Nucleo.novoId()
            let dir = try pasta(pid)
            try fm.createDirectory(at: dir, withIntermediateDirectories: true)
            let destino = dir.appendingPathComponent("video." + ext)
            try p.salvarCorpo(em: destino)
            let info = await sondar(destino)
            if info.duracao <= 0 {
                try? fm.removeItem(at: dir)
                return .erro("Não consegui abrir esse vídeo no iPhone.")
            }
            mudar(pid, "miniaturas", ["estado": "gerando"])
            Task.detached { await self.gerarMiniaturas(pid) }
            return .json(["id": pid, "duracao": info.duracao])
        case "musica" where x.count > 2:
            let pid = x[2]
            let ext = Nucleo.extensao(nomeEnviado, padrao: "mp3", aceitas: ["mp3", "m4a", "aac", "wav", "mp4", "caf", "aif", "aiff"])
            if let antiga = arquivoComPrefixo(pid, "musica") { try? fm.removeItem(at: antiga) }
            let destino = try pasta(pid).appendingPathComponent("musica." + ext)
            try p.salvarCorpo(em: destino)
            let dur = await sondar(destino).duracao
            return .json(["ok": true, "duracao": dur])
        case "logo":
            let ext = Nucleo.extensao(nomeEnviado, padrao: "png", aceitas: ["png", "jpg", "jpeg", "webp", "svg", "heic", "heif"])
            for n in (try? fm.contentsOfDirectory(atPath: marca.path)) ?? [] where n.hasPrefix("logo.") {
                try? fm.removeItem(at: marca.appendingPathComponent(n))
            }
            if ext == "heic" || ext == "heif" {
                let tmp = marca.appendingPathComponent("tmp." + ext)
                try p.salvarCorpo(em: tmp)
                _ = converterImagem(tmp, destino: marca.appendingPathComponent("logo.jpg"))
                try? fm.removeItem(at: tmp)
            } else {
                try p.salvarCorpo(em: marca.appendingPathComponent("logo." + ext))
            }
            return .json(["ok": true])
        case "midia" where x.count > 2:
            let pid = x[2]
            let videos: Set<String> = ["mp4", "mov", "webm", "m4v"]
            var ext = (nomeEnviado as NSString).pathExtension.lowercased()
            if !(["png", "jpg", "jpeg", "webp", "gif", "heic", "heif"] as Set).contains(ext) && !videos.contains(ext) {
                ext = (p.cabecalho("content-type") ?? "").hasPrefix("video") ? "mp4" : "jpg"
            }
            let d = try pasta(pid).appendingPathComponent("midia", isDirectory: true)
            try fm.createDirectory(at: d, withIntermediateDirectories: true)
            let baseNome = String(Nucleo.novoId().prefix(10))
            var nome = baseNome + "." + ext
            try p.salvarCorpo(em: d.appendingPathComponent(nome))
            if ext == "heic" || ext == "heif" {
                let novo = baseNome + ".jpg"
                guard converterImagem(d.appendingPathComponent(nome), destino: d.appendingPathComponent(novo)) else {
                    return .erro("Não consegui abrir essa imagem. Tente outra.")
                }
                try? fm.removeItem(at: d.appendingPathComponent(nome))
                nome = novo
                return .json(["ok": true, "nome": nome, "tipo": "imagem"])
            }
            if videos.contains(ext) {
                let info = await sondar(d.appendingPathComponent(nome))
                if info.duracao <= 0 { return .erro("Não consegui abrir esse vídeo no iPhone.") }
                return .json(["ok": true, "nome": nome, "tipo": "video", "duracao": info.duracao,
                              "largura": info.largura, "altura": info.altura, "audio": info.audio])
            }
            return .json(["ok": true, "nome": nome, "tipo": "imagem"])
        case "lut" where x.count > 2:
            try p.salvarCorpo(em: try pasta(x[2]).appendingPathComponent("lut_usuario.cube"))
            return .json(["ok": true])
        case "cor-final" where x.count > 2:
            try p.salvarCorpo(em: try pasta(x[2]).appendingPathComponent("cor_final.cube"))
            return .json(["ok": true])
        case "transcrever" where x.count > 2:
            let pid = x[2]
            _ = try pasta(pid)
            Task.detached { await self.transcrever(pid) }
            return .json(["ok": true])
        case "projeto" where x.count > 2:
            let pid = x[2]
            let dir = try pasta(pid)
            try fm.createDirectory(at: dir, withIntermediateDirectories: true)
            try p.salvarCorpo(em: dir.appendingPathComponent("projeto.json"))
            return .json(["ok": true])
        case "camadas-limpar" where x.count > 2:
            let d = try pasta(x[2]).appendingPathComponent("camadas", isDirectory: true)
            try? fm.removeItem(at: d)
            try fm.createDirectory(at: d, withIntermediateDirectories: true)
            return .json(["ok": true])
        case "camada" where x.count > 3:
            let n = Int(x[3]) ?? 0
            try p.salvarCorpo(em: try pasta(x[2]).appendingPathComponent("camadas").appendingPathComponent(String(format: "%05d.png", n)))
            return .json(["ok": true])
        case "exportar" where x.count > 2:
            let pid = x[2]
            _ = try pasta(pid)
            let cfg = p.json()
            mudar(pid, "export", ["estado": "exportando", "progresso": 0, "erro": NSNull()])
            Task.detached { await Exportador.exportar(pid: pid, cfg: cfg, nucleo: self) }
            return .json(["ok": true])
        case "config":
            let novo = p.json()
            var c = lerConfig()
            c["provedor"] = novo["provedor"] as? String ?? c["provedor"] as? String ?? "regras"
            c["modelo"] = novo["modelo"] as? String ?? c["modelo"] as? String ?? ""
            if let k = novo["chave"] as? String, !k.trimmingCharacters(in: .whitespaces).isEmpty {
                c["chave"] = k.trimmingCharacters(in: .whitespaces)
            }
            salvarConfig(c)
            return .json(["ok": true])
        case "chat":
            let d = p.json()
            do {
                guard let r = try await IA.chamar(mensagem: d["mensagem"] as? String ?? "", contexto: d["contexto"] ?? [:],
                                                  historico: d["historico"] as? [[String: Any]] ?? [], config: lerConfig()) else {
                    return .json(["semIA": true])
                }
                return .json(r)
            } catch {
                return .json(["erro": error.localizedDescription])
            }
        default:
            return .erro("rota desconhecida", status: 404)
        }
    }
}

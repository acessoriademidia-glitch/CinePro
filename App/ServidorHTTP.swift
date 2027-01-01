// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import Foundation
import Network

/// Pedido HTTP já lido.
struct Pedido {
    var metodo: String
    var caminho: String
    var consulta: [String: String]
    var cabecalhos: [String: String] // nomes em minúsculas
    var corpo: Data?
    var arquivoCorpo: URL?

    var partes: [String] {
        caminho.split(separator: "/").map { String($0).removingPercentEncoding ?? String($0) }
    }

    func cabecalho(_ nome: String) -> String? { cabecalhos[nome.lowercased()] }

    func json() -> [String: Any] {
        var dados = corpo
        if dados == nil, let a = arquivoCorpo { dados = try? Data(contentsOf: a) }
        guard let d = dados, !d.isEmpty, let obj = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return [:] }
        return obj
    }

    /// Grava o corpo do pedido num arquivo (move o temporário quando dá).
    func salvarCorpo(em destino: URL) throws {
        let fm = FileManager.default
        try? fm.removeItem(at: destino)
        try fm.createDirectory(at: destino.deletingLastPathComponent(), withIntermediateDirectories: true)
        if let a = arquivoCorpo {
            try fm.moveItem(at: a, to: destino)
        } else {
            try (corpo ?? Data()).write(to: destino)
        }
    }
}

enum CorpoResposta {
    case dados(Data)
    case arquivo(URL, inicio: UInt64, tamanho: UInt64)
}

struct Resposta {
    var status: Int
    var cabecalhos: [(String, String)]
    var corpo: CorpoResposta

    static func json(_ obj: Any, status: Int = 200) -> Resposta {
        let d = (try? JSONSerialization.data(withJSONObject: obj, options: [])) ?? Data("{}".utf8)
        return Resposta(status: status, cabecalhos: [("Content-Type", "application/json; charset=utf-8"), ("Cache-Control", "no-store")], corpo: .dados(d))
    }

    static func erro(_ msg: String, status: Int = 400) -> Resposta { json(["erro": msg], status: status) }

    static func html(_ s: String, status: Int = 200) -> Resposta {
        Resposta(status: status, cabecalhos: [("Content-Type", "text/html; charset=utf-8")], corpo: .dados(Data(s.utf8)))
    }

    static let tipos: [String: String] = [
        "html": "text/html; charset=utf-8", "js": "application/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
        "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp", "gif": "image/gif", "svg": "image/svg+xml",
        "mp4": "video/mp4", "mov": "video/quicktime", "m4v": "video/mp4", "webm": "video/webm", "json": "application/json",
        "cube": "text/plain; charset=utf-8", "mp3": "audio/mpeg", "m4a": "audio/mp4", "wav": "audio/wav", "aac": "audio/aac",
        "ttf": "font/ttf", "otf": "font/otf", "woff2": "font/woff2", "woff": "font/woff", "txt": "text/plain; charset=utf-8",
    ]

    /// Arquivo com suporte a "Range" (o <video> do WebKit precisa disso).
    static func arquivo(_ url: URL?, pedido: Pedido, baixarComo: String? = nil, cache: Bool = false) -> Resposta {
        guard let url, let atrib = try? FileManager.default.attributesOfItem(atPath: url.path),
              let tam = (atrib[.size] as? NSNumber)?.uint64Value, (atrib[.type] as? FileAttributeType) != .typeDirectory else {
            return erro("não encontrado", status: 404)
        }
        var ini: UInt64 = 0
        var fim: UInt64 = tam > 0 ? tam - 1 : 0
        var parcial = false
        if let r = pedido.cabecalho("range"), r.hasPrefix("bytes="), tam > 0 {
            let faixa = r.dropFirst(6).split(separator: ",").first.map(String.init) ?? ""
            let lados = faixa.split(separator: "-", omittingEmptySubsequences: false).map { String($0).trimmingCharacters(in: .whitespaces) }
            if lados.count == 2 {
                if let a = UInt64(lados[0]) {
                    ini = min(a, tam - 1)
                    if let b = UInt64(lados[1]) { fim = min(b, tam - 1) }
                } else if let b = UInt64(lados[1]) {
                    ini = tam > b ? tam - b : 0
                }
                parcial = true
            }
        }
        if fim < ini { fim = ini }
        let tamanho = tam == 0 ? 0 : fim - ini + 1
        var cab: [(String, String)] = [
            ("Content-Type", tipos[url.pathExtension.lowercased()] ?? "application/octet-stream"),
            ("Accept-Ranges", "bytes"),
            ("Cache-Control", cache ? "max-age=3600" : "no-store"),
        ]
        if parcial { cab.append(("Content-Range", "bytes \(ini)-\(fim)/\(tam)")) }
        if let b = baixarComo { cab.append(("Content-Disposition", "attachment; filename=\"\(b)\"")) }
        return Resposta(status: parcial ? 206 : 200, cabecalhos: cab, corpo: .arquivo(url, inicio: ini, tamanho: tamanho))
    }
}

/// Servidor HTTP mínimo, só no próprio iPhone (127.0.0.1). A tela do CinePro conversa com ele igual conversava com o PC.
final class ServidorHTTP: @unchecked Sendable {
    let porta: UInt16
    private var ouvinte: NWListener?
    private let fila = DispatchQueue(label: "cinepro.servidor", qos: .userInitiated, attributes: .concurrent)
    private let tratar: @Sendable (Pedido) async -> Resposta

    init(porta: UInt16, tratar: @escaping @Sendable (Pedido) async -> Resposta) {
        self.porta = porta
        self.tratar = tratar
    }

    func iniciar(pronto: @escaping @Sendable (Bool) -> Void) {
        do {
            let params = NWParameters.tcp
            params.allowLocalEndpointReuse = true
            params.requiredLocalEndpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: NWEndpoint.Port(rawValue: porta)!)
            let l = try NWListener(using: params)
            l.newConnectionHandler = { [weak self] c in self?.atender(c) }
            let avisou = Bandeira()
            l.stateUpdateHandler = { estado in
                switch estado {
                case .ready:
                    if avisou.trocar() { pronto(true) }
                case .failed:
                    if avisou.trocar() { pronto(false) }
                default:
                    break
                }
            }
            ouvinte = l
            l.start(queue: fila)
        } catch {
            pronto(false)
        }
    }

    func parar() {
        ouvinte?.cancel()
        ouvinte = nil
    }

    private func atender(_ c: NWConnection) {
        let conexao = Conexao(c, fila: fila, tratar: tratar)
        conexao.comecar()
    }
}

/// Liga uma vez só (seguro entre threads).
final class Bandeira: @unchecked Sendable {
    private var ligada = false
    private let trava = NSLock()
    /// Devolve true só na primeira vez.
    func trocar() -> Bool {
        trava.lock()
        defer { trava.unlock() }
        if ligada { return false }
        ligada = true
        return true
    }
}

private final class Conexao: @unchecked Sendable {
    let c: NWConnection
    let fila: DispatchQueue
    let tratar: @Sendable (Pedido) async -> Resposta
    var buffer = Data()
    var pedido: Pedido?
    var falta = 0
    var arquivo: FileHandle?
    var urlArquivo: URL?
    var vivo: Conexao?

    init(_ c: NWConnection, fila: DispatchQueue, tratar: @escaping @Sendable (Pedido) async -> Resposta) {
        self.c = c
        self.fila = fila
        self.tratar = tratar
    }

    func comecar() {
        vivo = self
        c.stateUpdateHandler = { [weak self] e in
            switch e {
            case .failed, .cancelled: self?.encerrar()
            default: break
            }
        }
        c.start(queue: fila)
        receber()
    }

    func encerrar() {
        try? arquivo?.close()
        arquivo = nil
        if let u = urlArquivo, pedido == nil { try? FileManager.default.removeItem(at: u) }
        vivo = nil
    }

    func receber() {
        c.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { [weak self] dados, _, terminou, erro in
            guard let self else { return }
            if let dados, !dados.isEmpty { self.chegou(dados) }
            if erro != nil || (terminou && self.pedido == nil) {
                self.c.cancel()
                return
            }
        }
    }

    func chegou(_ d: Data) {
        if pedido == nil {
            buffer.append(d)
            guard let r = buffer.range(of: Data("\r\n\r\n".utf8)) else {
                if buffer.count > 64 * 1024 { responder(.erro("cabeçalho grande demais", status: 431)) } else { receber() }
                return
            }
            let cab = String(decoding: buffer[buffer.startIndex..<r.lowerBound], as: UTF8.self)
            let resto = buffer[r.upperBound...]
            var linhas = cab.components(separatedBy: "\r\n")
            let primeira = linhas.removeFirst().split(separator: " ")
            guard primeira.count >= 2 else { responder(.erro("pedido inválido")); return }
            var cabecalhos: [String: String] = [:]
            for l in linhas {
                if let i = l.firstIndex(of: ":") {
                    cabecalhos[l[..<i].lowercased()] = l[l.index(after: i)...].trimmingCharacters(in: .whitespaces)
                }
            }
            let alvo = String(primeira[1])
            var caminho = alvo
            var consulta: [String: String] = [:]
            if let q = alvo.firstIndex(of: "?") {
                caminho = String(alvo[..<q])
                for par in alvo[alvo.index(after: q)...].split(separator: "&") {
                    let kv = par.split(separator: "=", maxSplits: 1).map(String.init)
                    let k = kv[0].removingPercentEncoding ?? kv[0]
                    let v = kv.count > 1 ? (kv[1].replacingOccurrences(of: "+", with: " ").removingPercentEncoding ?? kv[1]) : ""
                    consulta[k] = v
                }
            }
            pedido = Pedido(metodo: String(primeira[0]).uppercased(), caminho: caminho, consulta: consulta,
                            cabecalhos: cabecalhos, corpo: nil, arquivoCorpo: nil)
            falta = Int(cabecalhos["content-length"] ?? "0") ?? 0
            if falta > 4 * 1024 * 1024 {
                let u = FileManager.default.temporaryDirectory.appendingPathComponent("corpo-\(UUID().uuidString)")
                FileManager.default.createFile(atPath: u.path, contents: nil)
                urlArquivo = u
                arquivo = try? FileHandle(forWritingTo: u)
            } else {
                pedido?.corpo = Data()
            }
            buffer = Data()
            if !resto.isEmpty { guardarCorpo(Data(resto)) }
        } else {
            guardarCorpo(d)
        }
        if falta <= 0 {
            finalizarCorpo()
        } else {
            receber()
        }
    }

    func guardarCorpo(_ d: Data) {
        let parte = d.count > falta ? d.prefix(falta) : d
        if let arquivo {
            arquivo.write(Data(parte))
        } else {
            pedido?.corpo?.append(parte)
        }
        falta -= parte.count
    }

    func finalizarCorpo() {
        try? arquivo?.close()
        arquivo = nil
        guard var p = pedido else { return }
        if let u = urlArquivo { p.arquivoCorpo = u }
        let tratar = self.tratar
        Task.detached(priority: .userInitiated) { [self] in
            let r = await tratar(p)
            if let u = p.arquivoCorpo { try? FileManager.default.removeItem(at: u) }
            self.responder(r)
        }
    }

    func responder(_ r: Resposta) {
        var cab = "HTTP/1.1 \(r.status) \(Conexao.frase(r.status))\r\n"
        var tamanho: UInt64 = 0
        switch r.corpo {
        case .dados(let d): tamanho = UInt64(d.count)
        case .arquivo(_, _, let t): tamanho = t
        }
        for (k, v) in r.cabecalhos { cab += "\(k): \(v)\r\n" }
        cab += "Content-Length: \(tamanho)\r\nConnection: close\r\nAccess-Control-Allow-Origin: *\r\n\r\n"
        let cabeca = Data(cab.utf8)
        switch r.corpo {
        case .dados(let d):
            var tudo = cabeca
            if pedido?.metodo != "HEAD" { tudo.append(d) }
            c.send(content: tudo, isComplete: true, completion: .contentProcessed { [weak self] _ in self?.fechar() })
        case .arquivo(let url, let ini, let t):
            c.send(content: cabeca, completion: .contentProcessed { [weak self] erro in
                guard let self else { return }
                if erro != nil || self.pedido?.metodo == "HEAD" || t == 0 { self.fechar(); return }
                guard let h = try? FileHandle(forReadingFrom: url) else { self.fechar(); return }
                try? h.seek(toOffset: ini)
                self.enviarPedaco(h, falta: t)
            })
        }
    }

    func enviarPedaco(_ h: FileHandle, falta: UInt64) {
        if falta == 0 {
            try? h.close()
            fechar()
            return
        }
        let n = Int(min(falta, 1 << 20))
        let d = h.readData(ofLength: n)
        if d.isEmpty {
            try? h.close()
            fechar()
            return
        }
        c.send(content: d, completion: .contentProcessed { [weak self] erro in
            guard let self else { try? h.close(); return }
            if erro != nil {
                try? h.close()
                self.fechar()
                return
            }
            self.enviarPedaco(h, falta: falta - UInt64(d.count))
        })
    }

    func fechar() {
        c.send(content: nil, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { [weak self] _ in
            self?.c.cancel()
        })
    }

    static func frase(_ s: Int) -> String {
        switch s {
        case 200: return "OK"
        case 206: return "Partial Content"
        case 400: return "Bad Request"
        case 401: return "Unauthorized"
        case 403: return "Forbidden"
        case 404: return "Not Found"
        case 431: return "Request Header Fields Too Large"
        default: return s >= 500 ? "Internal Server Error" : "OK"
        }
    }
}

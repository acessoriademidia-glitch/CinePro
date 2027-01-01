// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
import Foundation

/// Chat com IA: "comandos básicos" rodam na própria tela; o Claude usa a chave de API do usuário (precisa de internet).
enum IA {
    static let prompt = #"""
Voce e o assistente de um editor de video vertical (Reels/TikTok) em portugues do Brasil.
O usuario pede mudancas e voce responde SOMENTE com um JSON valido, sem texto fora dele, no formato:
{"resposta": "frase curta em portugues dizendo o que fez", "acoes": [ ... ]}

Acoes possiveis (use os tempos em segundos do video ORIGINAL):
- {"tipo":"adicionar","elemento":{"tipo":T,"ini":s,"fim":s, ...campos}}
  T e campos: "lista"{numero,titulo,destaque,icone} | "texto"{texto} | "gancho"{texto} | "numero"{numero,rotulo}
  | "progresso"{texto} | "icone"{icone,titulo,texto} | "onda"{texto} | "comparacao"{esquerda,direita} | "final"{titulo,palavra,subtitulo}
  | "titulo"{linha1,linha2} | "selo"{acima,texto} | "checklist"{titulo,itens (um por linha, separados por \n),icone:"x"|"check",url}
  | "passos"{itens} | "cronometro"{texto,subtexto} | "grafico"{texto,valores:"30,45,60"} | "navegador"{url,titulo,botao} | "equacao"{linha1,linha2,simbolo}
  Campos opcionais de todos: "posY":0-1, "fundo":""|"escurecer"|"tela", "tema":""|"claro"|"vidro"|"marca", "escala":0.4-2.5, "dx","dy" (deslocamento em pixels de 1080)
  Em textos, *palavra* entre asteriscos fica destacada. Campo opcional "anim": "subir"|"pop"|"lado"|"zoom".
  Icones: mic, onda, check, x, alerta, coracao, raio, relogio, dinheiro, estrela, grafico, camera, play, chat, foguete, lampada, alvo, usuario.
- {"tipo":"editar","id":ID,"props":{...}}      - {"tipo":"remover","id":ID}     - {"tipo":"remover_todos"}
- {"tipo":"legenda","props":{"ativa":bool,"estilo":"cor|caixa|karaoke|minimal|neon","fonte":"Montserrat|Poppins|Anton|Bebas Neue","palavras":1-6,"tamanho":40-110,"posY":0.15-0.92,"maiusculas":bool,"cor":"#hex"}}
- {"tipo":"cor_marca","cor":"#hex"}
- {"tipo":"tema","tema":"claro|vidro|marca"}   - {"tipo":"logo","props":{"ativo":bool,"x":0-1,"y":0-1,"tamanho":0.05-0.6,"opacidade":0-1}}
- legenda tambem aceita "animacao":"nenhuma|pop|palavra|digitar|subir|blur|zoom|elastico|impacto", "posX":0-1, "enfase":bool e estilos "editorial|marcatexto|sublinhado|gradiente|contorno|sombra3d|vidro"
- {"tipo":"cortar","ini":s,"fim":s}     - {"tipo":"cortar_silencios","limite":0.4}     - {"tipo":"cortar_repeticoes"}
- {"tipo":"restaurar_cortes"}
- {"tipo":"zoom","ini":s,"fim":s,"nivel":1.1-1.6,"fx":0-1,"fy":0-1}
- {"tipo":"transicao","efeito":"nenhuma|dissolver|deslizar|subir|chicote|zoom|circulo|pixelizar|radial|flash|variar","duracao":0.15-0.6,"zoomAlt":bool,"nivel":1.05-1.35}
- {"tipo":"cor","props":{"filtro":"nenhum|cinema|quente|frio|vivido|pele|clean|noturno|vintage|pb","intensidade":0-100,"brilho":-100..100,"contraste":-100..100,"saturacao":-100..100,"temperatura":-100..100,"tom":-100..100,"realces":-100..100,"sombras":-100..100,"desbotado":0-100,"nitidez":0-100,"vinheta":0-100,"granulado":0-100}}
- {"tipo":"sfx","props":{"ativo":bool,"volume":0-100,"transicoes":bool,"cards":bool,"digitacao":bool}}
- {"tipo":"audio","props":{"limpar":bool,"forca":"leve|media|forte","normalizar":bool}}
- {"tipo":"musica","props":{"ativa":bool,"volume":0-1,"ducking":bool}}
- {"tipo":"sugerir"}   (cria manchete, cards e tela final automaticamente)
Se nao precisar mudar nada, devolva "acoes": [] e responda a pergunta.
"""#

    struct Falha: LocalizedError {
        let errorDescription: String?
    }

    static func chamar(mensagem: String, contexto: Any, historico: [[String: Any]], config: [String: Any]) async throws -> [String: Any]? {
        let prov = config["provedor"] as? String ?? "regras"
        guard prov == "claude" else { return nil }
        let chave = (config["chave"] as? String ?? "").trimmingCharacters(in: .whitespaces)
        guard !chave.isEmpty else { throw Falha(errorDescription: "Coloque sua chave da API do Claude nas configurações do chat.") }
        var msgs: [[String: Any]] = historico.suffix(6).compactMap { m in
            guard let papel = m["papel"] as? String, papel == "user" || papel == "assistant" else { return nil }
            return ["role": papel, "content": m["texto"] as? String ?? ""]
        }
        let ctx = (try? JSONSerialization.data(withJSONObject: contexto)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        msgs.append(["role": "user", "content": "ESTADO DO PROJETO:\n" + ctx + "\n\nPEDIDO: " + mensagem])
        let modelo = (config["modelo"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "claude-haiku-5-5"
        let corpo: [String: Any] = ["model": modelo, "max_tokens": 2000, "system": prompt, "messages": msgs]
        var req = URLRequest(url: URL(string: "https://api.anthropic.com/v1/messages")!)
        req.httpMethod = "POST"
        req.timeoutInterval = 120
        req.setValue(chave, forHTTPHeaderField: "x-api-key")
        req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        req.httpBody = try JSONSerialization.data(withJSONObject: corpo)
        let (dados, resp) = try await URLSession.shared.data(for: req)
        let obj = (try? JSONSerialization.jsonObject(with: dados)) as? [String: Any] ?? [:]
        if let h = resp as? HTTPURLResponse, h.statusCode >= 400 {
            let msg = ((obj["error"] as? [String: Any])?["message"] as? String) ?? "erro \(h.statusCode)"
            throw Falha(errorDescription: "O Claude recusou: \(msg)")
        }
        let texto = ((obj["content"] as? [[String: Any]]) ?? []).compactMap { $0["text"] as? String }.joined()
        guard let a = texto.firstIndex(of: "{"), let b = texto.lastIndex(of: "}"), a < b else {
            let t = texto.trimmingCharacters(in: .whitespacesAndNewlines)
            return ["resposta": t.isEmpty ? "Não entendi." : t, "acoes": [Any]()]
        }
        let json = String(texto[a...b])
        if let d = json.data(using: .utf8), let r = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
            return r
        }
        return ["resposta": "A IA respondeu num formato que não entendi. Tente de novo.", "acoes": [Any]()]
    }
}

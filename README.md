# CinePro para iPhone

Editor de vídeo falado no próprio iPhone. Ele transcreve a fala, corta as pausas, põe legenda palavra por palavra, sugere cards, aplica cor, logo e música, e salva o vídeo 1080×1920 direto no app Fotos. Tudo roda no aparelho, sem chave de API.

Copyright © 2026 Antonio Gomes de Souza. Todos os direitos reservados.

## Como instalar (igual ao Disparo Corrida)

1. Em **Releases** (à direita nesta página), baixe o **CinePro.ipa** mais novo.
2. No PC, abra o **Sideloadly** e ligue o iPhone no cabo.
3. Arraste o `CinePro.ipa` para o Sideloadly, coloque o seu Apple ID e clique em **Start**.
4. No iPhone: **Ajustes › Geral › VPN e Gerenciamento de Dispositivo** → toque no seu Apple ID → **Confiar**.
5. Se o iPhone pedir, ligue o **Modo de Desenvolvedor** (Ajustes › Privacidade e Segurança) e reinicie.

Com Apple ID gratuito o app para de abrir depois de 7 dias: é só repetir o passo 3 (os projetos continuam no iPhone).

## O que tem na v0.2

A mesma tela do **modo celular** do CinePro do PC, mas rodando inteira no iPhone — sem senha e sem precisar do computador:

- Fase 1 Corte, Fase 2 Visual (todos os cards, motion design, tela dividida, vídeo/imagem por cima), Fase 3 Cor, Fase 4 Áudio e Chat IA
- Transcrição no iPhone (reconhecimento de fala da Apple)
- Exportação no iPhone (no PC era o FFmpeg): cortes, zoom, transições, cor/LUT, nitidez, granulado, camadas, música com ducking e efeitos sonoros
- "Salvar no iPhone" guarda no app Fotos e abre o compartilhar

Ainda não tem no iPhone: "Limpar ruído" e "Normalizar volume" do áudio.

## Para quem mexe no código

- `Core/` — lógica (cortes, tempo, frases, sugestões), testada no Linux com `swift test --package-path Core`
- `Recursos/web` — a mesma tela do CinePro do PC (HTML/JS)
- `App/ServidorHTTP.swift` + `App/Rotas.swift` — servidor interno em 127.0.0.1 com as mesmas rotas do `servidor.py`
- `App/Exportador.swift` — exportação com AVFoundation + Core Image (faz o papel do FFmpeg)
- O GitHub Actions gera o projeto com XcodeGen, compila sem assinatura e publica o `.ipa` em Releases a cada envio para `main`.

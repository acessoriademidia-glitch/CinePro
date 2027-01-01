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

## O que tem na v0.1

- Vídeo da galeria → transcrição em português no iPhone
- Corte automático de pausas (e de vícios, se quiser), corte manual e desfazer
- 8 modelos de legenda, cores, tamanho, arrastar para qualquer lugar, editar ou apagar frases
- Cards: manchete, número, texto e chamada final (e sugestão automática)
- 8 filtros de cor + brilho, contraste e saturação
- Logomarca arrastável
- Volume da voz e música de fundo (do app Arquivos)
- Exporta MP4 1080×1920 para o Fotos e compartilha

## Para quem mexe no código

- `Core/` — lógica (cortes, tempo, frases, sugestões), testada no Linux com `swift test --package-path Core`
- `App/` — SwiftUI + AVFoundation. O mesmo desenho (`Desenho.swift`) é usado na prévia e na exportação.
- O GitHub Actions gera o projeto com XcodeGen, compila sem assinatura e publica o `.ipa` em Releases a cada envio para `main`.

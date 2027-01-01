// CinePro — Copyright (c) 2026 Antonio Gomes de Souza. Todos os direitos reservados.
// No iPhone o CinePro abre a mesma tela do "modo celular" do PC, mas tudo roda no próprio aparelho:
// um servidor interno (127.0.0.1) faz o papel do servidor.py, sem senha e sem precisar do computador.
import SwiftUI
import UIKit
import WebKit
import AVFoundation
import Photos

@main
struct CineProApp: App {
    init() {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
        try? AVAudioSession.sharedInstance().setActive(true)
    }
    var body: some Scene {
        WindowGroup {
            Tela()
                .ignoresSafeArea()
                .preferredColorScheme(.dark)
        }
    }
}

struct Tela: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> Controle { Controle() }
    func updateUIViewController(_ c: Controle, context: Context) {}
}

let corFundo = UIColor(red: 13 / 255, green: 15 / 255, blue: 20 / 255, alpha: 1)

final class Controle: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var web: WKWebView!
    private var servidor: ServidorHTTP?
    private var porta: UInt16 = 4200
    private var carregou = false
    private let aviso = UILabel()

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = corFundo

        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.websiteDataStore = .default()
        web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = corFundo
        web.scrollView.backgroundColor = corFundo
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = false
        if #available(iOS 16.4, *) { web.isInspectable = true }
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)

        // A página fica entre a barra de cima (relógio, Wi‑Fi, bateria) e a barrinha de início.
        let guia = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: guia.topAnchor),
            web.bottomAnchor.constraint(equalTo: guia.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: guia.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: guia.trailingAnchor),
        ])

        aviso.text = "Abrindo o CinePro…"
        aviso.textColor = UIColor(white: 0.6, alpha: 1)
        aviso.font = .systemFont(ofSize: 15, weight: .medium)
        aviso.numberOfLines = 0
        aviso.textAlignment = .center
        aviso.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(aviso)
        NSLayoutConstraint.activate([
            aviso.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            aviso.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            aviso.widthAnchor.constraint(lessThanOrEqualTo: view.widthAnchor, constant: -48),
        ])

        ligarServidor(tentativa: 0)
        NotificationCenter.default.addObserver(self, selector: #selector(voltouParaFrente),
                                               name: UIApplication.willEnterForegroundNotification, object: nil)
    }

    // MARK: servidor interno

    private func ligarServidor(tentativa: Int) {
        servidor?.parar()
        let p = porta
        let s = ServidorHTTP(porta: p) { pedido in await Nucleo.shared.tratar(pedido) }
        servidor = s
        s.iniciar { [weak self] ok in
            DispatchQueue.main.async {
                guard let self else { return }
                if ok {
                    if !self.carregou { self.abrirPagina() }
                } else if tentativa < 6 {
                    self.porta = 4200 + UInt16(tentativa + 1) * 7
                    self.ligarServidor(tentativa: tentativa + 1)
                } else {
                    self.aviso.text = "Não consegui iniciar o CinePro. Feche o app e abra de novo."
                }
            }
        }
    }

    private func abrirPagina() {
        carregou = true
        web.load(URLRequest(url: URL(string: "http://127.0.0.1:\(porta)/")!))
    }

    /// O iPhone pode desligar o servidor quando o app fica em segundo plano; ao voltar, religa se precisar.
    @objc private func voltouParaFrente() {
        let url = URL(string: "http://127.0.0.1:\(porta)/api/saude")!
        var req = URLRequest(url: url)
        req.timeoutInterval = 1.5
        URLSession.shared.dataTask(with: req) { [weak self] _, resp, _ in
            let vivo = (resp as? HTTPURLResponse)?.statusCode == 200
            if !vivo {
                DispatchQueue.main.async { self?.ligarServidor(tentativa: 0) }
            }
        }.resume()
    }

    // MARK: navegação

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        aviso.isHidden = true
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = navigationAction.request.url else { return .allow }
        if url.host == "127.0.0.1" {
            if url.path.hasPrefix("/api/baixar/") {
                let pid = url.lastPathComponent
                salvarVideo(pid)
                return .cancel
            }
            return .allow
        }
        if url.scheme == "http" || url.scheme == "https" {
            _ = await UIApplication.shared.open(url)
            return .cancel
        }
        return .allow
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    // MARK: salvar o vídeo pronto

    private func salvarVideo(_ pid: String) {
        guard let pasta = try? Nucleo.shared.pasta(pid) else { return }
        let arquivo = pasta.appendingPathComponent("video_editado.mp4")
        guard FileManager.default.fileExists(atPath: arquivo.path) else {
            mostrar("O vídeo ainda não está pronto.")
            return
        }
        // cópia com nome amigável para compartilhar
        let nome = "CinePro-\(Int(Date().timeIntervalSince1970)).mp4"
        let copia = FileManager.default.temporaryDirectory.appendingPathComponent(nome)
        try? FileManager.default.removeItem(at: copia)
        try? FileManager.default.copyItem(at: arquivo, to: copia)
        Task { @MainActor in
            let estado = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
            var salvo = false
            if estado == .authorized || estado == .limited {
                do {
                    try await PHPhotoLibrary.shared().performChanges {
                        _ = PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: arquivo)
                    }
                    salvo = true
                } catch {
                    salvo = false
                }
            }
            let a = UIAlertController(title: salvo ? "Vídeo salvo no app Fotos ✓" : "Salvar o vídeo",
                                      message: salvo ? "Quer mandar agora para o Instagram, WhatsApp…?" :
                                        "Não tive permissão para o app Fotos. Você pode salvar ou mandar por aqui.",
                                      preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "Compartilhar", style: .default) { [weak self] _ in self?.compartilhar(copia) })
            a.addAction(UIAlertAction(title: "OK", style: .cancel))
            self.present(a, animated: true)
        }
    }

    private func compartilhar(_ url: URL) {
        let vc = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        vc.popoverPresentationController?.sourceView = view
        vc.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        present(vc, animated: true)
    }

    private func mostrar(_ msg: String) {
        let a = UIAlertController(title: nil, message: msg, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .cancel))
        present(a, animated: true)
    }

    // MARK: alert(), confirm() e prompt() da página

    private var topo: UIViewController {
        var v: UIViewController = self
        while let p = v.presentedViewController { v = p }
        return v
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
        await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in c.resume() })
            topo.present(a, animated: true)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await withCheckedContinuation { (c: CheckedContinuation<Bool, Never>) in
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in c.resume(returning: false) })
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in c.resume(returning: true) })
            topo.present(a, animated: true)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo) async -> String? {
        await withCheckedContinuation { (c: CheckedContinuation<String?, Never>) in
            let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
            a.addTextField { $0.text = defaultText }
            a.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in c.resume(returning: nil) })
            a.addAction(UIAlertAction(title: "OK", style: .default) { [weak a] _ in c.resume(returning: a?.textFields?.first?.text ?? "") })
            topo.present(a, animated: true)
        }
    }
}

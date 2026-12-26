import Foundation

/// Persistência offline dos dados do app.
///
/// Os dados (JSON gerado pelo núcleo web compartilhado) ficam em
/// `Application Support/dados.json`, com `dados.json.bak` guardando a versão
/// anterior válida para recuperação. Nada é excluído do backup do aparelho:
/// é dado do usuário e pode ir junto no backup do iCloud/iTunes.
final class DataStore {
    private let queue = DispatchQueue(label: "click.oliveira.anotacoesponto.datastore")
    private let directory: URL
    private let dataURL: URL
    private let backupURL: URL
    private let preImportURL: URL

    init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory,
                                            in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        directory = base
        dataURL = base.appendingPathComponent("dados.json")
        backupURL = base.appendingPathComponent("dados.json.bak")
        preImportURL = base.appendingPathComponent("dados.pre-import.json")
        try? FileManager.default.createDirectory(at: directory,
                                                 withIntermediateDirectories: true)
    }

    /// Conteúdo atual de dados.json, ou "" se ainda não existe.
    func loadData() -> String {
        readString(at: dataURL)
    }

    /// Conteúdo de dados.json.bak (versão anterior válida), ou "" se não existe.
    func loadBackupData() -> String {
        readString(at: backupURL)
    }

    /// Grava o JSON de forma atômica: escreve num temporário no mesmo
    /// diretório e substitui dados.json via replace. Antes de substituir,
    /// se o dados.json atual for JSON válido, ele vira o novo .bak.
    /// JSON inválido recebido da ponte é ignorado (não sobrescreve nada).
    func saveData(_ json: String) {
        queue.async { [self] in
            guard let newData = json.data(using: .utf8),
                  isValidJSON(newData) else { return }
            let fm = FileManager.default
            try? fm.createDirectory(at: directory, withIntermediateDirectories: true)

            // Preserva a versão anterior válida como .bak.
            if let current = try? Data(contentsOf: dataURL), isValidJSON(current) {
                try? current.write(to: backupURL, options: .atomic)
            }

            let tmpURL = directory.appendingPathComponent(
                "dados.json.tmp-\(UUID().uuidString)")
            do {
                try newData.write(to: tmpURL)
                if fm.fileExists(atPath: dataURL.path) {
                    _ = try fm.replaceItemAt(dataURL, withItemAt: tmpURL)
                } else {
                    try fm.moveItem(at: tmpURL, to: dataURL)
                }
            } catch {
                try? fm.removeItem(at: tmpURL)
            }
        }
    }

    /// Cópia dedicada de antes da importação: arquivo próprio que os
    /// salvamentos comuns nunca sobrescrevem. Síncrona e com retorno:
    /// se falhar, quem chama não importa nada.
    func savePreImportSnapshot(_ json: String) -> Bool {
        queue.sync {
            guard let data = json.data(using: .utf8), isValidJSON(data) else {
                return false
            }
            let fm = FileManager.default
            try? fm.createDirectory(at: directory, withIntermediateDirectories: true)
            let tmpURL = directory.appendingPathComponent(
                "dados.pre-import.json.tmp-\(UUID().uuidString)")
            do {
                try data.write(to: tmpURL)
                if fm.fileExists(atPath: preImportURL.path) {
                    _ = try fm.replaceItemAt(preImportURL, withItemAt: tmpURL)
                } else {
                    try fm.moveItem(at: tmpURL, to: preImportURL)
                }
                return true
            } catch {
                try? fm.removeItem(at: tmpURL)
                return false
            }
        }
    }

    /// Conteúdo da cópia dedicada pré-importação, ou "" se não existe.
    func loadPreImportSnapshot() -> String {
        readString(at: preImportURL)
    }

    private func readString(at url: URL) -> String {
        guard let data = try? Data(contentsOf: url),
              let text = String(data: data, encoding: .utf8) else { return "" }
        return text
    }

    private func isValidJSON(_ data: Data) -> Bool {
        (try? JSONSerialization.jsonObject(with: data)) != nil
    }
}

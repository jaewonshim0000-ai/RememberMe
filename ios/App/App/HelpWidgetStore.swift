import Foundation

/// The only two things the Home Screen button may know. The app writes them, the
/// widget reads them, in a folder just those two share. Both targets build this file.
enum HelpWidgetStore {
    private static var folder: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.familiarplace.app")
    }

    /// Blank when a helper keeps it private.
    static var name: String {
        folder.flatMap { try? String(contentsOf: $0.appendingPathComponent("name.txt"), encoding: .utf8) } ?? ""
    }

    static var photo: Data? {
        folder.flatMap { try? Data(contentsOf: $0.appendingPathComponent("photo.jpg")) }
    }

    static func save(name: String, photo: Data?) throws {
        guard let folder else { throw CocoaError(.fileNoSuchFile) }
        try Data(name.utf8).write(to: folder.appendingPathComponent("name.txt"), options: .atomic)
        let file = folder.appendingPathComponent("photo.jpg")
        if let photo {
            try photo.write(to: file, options: .atomic)
        } else if FileManager.default.fileExists(atPath: file.path) {
            try FileManager.default.removeItem(at: file)
        }
    }
}

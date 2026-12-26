import SwiftUI
import WidgetKit

/// "You're Peggy. Tap for help", for the Home Screen and the lock screen. It
/// shows only what a helper allowed (HelpWidgetStore), and asks "Who am I?" otherwise.
struct Who: TimelineEntry {
    let date = Date()
    var name = ""
    var photo: UIImage?

    static var saved: Who { Who(name: HelpWidgetStore.name, photo: HelpWidgetStore.photo.flatMap(UIImage.init(data:))) }
    var words: String { name.isEmpty ? "Who am I?" : "You’re \(name)" }
}

struct WhoProvider: TimelineProvider {
    func placeholder(in context: Context) -> Who { Who() }
    func getSnapshot(in context: Context, completion: @escaping (Who) -> Void) { completion(.saved) }
    /// The app asks for a new one whenever something changes.
    func getTimeline(in context: Context, completion: @escaping (Timeline<Who>) -> Void) {
        completion(Timeline(entries: [.saved], policy: .never))
    }
}

struct HelpWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let who: Who

    var body: some View {
        content
            .widgetURL(URL(string: "com.familiarplace.app://help"))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(who.words). Tap for help.")
    }

    @ViewBuilder private var content: some View {
        switch family {
        case .accessoryCircular:
            VStack(spacing: 0) {
                Image(systemName: "house.fill").font(.title3)
                Text("Help").font(.caption.bold())
            }
            .behind(AccessoryWidgetBackground())
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 0) {
                Text(who.words).font(.headline).minimumScaleFactor(0.7).lineLimit(2)
                Label("Tap for help", systemImage: "house.fill").font(.subheadline).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .behind(Color.clear)
        case .systemSmall:
            VStack(alignment: .leading, spacing: 6) {
                face.frame(width: 60, height: 60)
                Spacer(minLength: 0)
                words(.title3)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .behind(Color.house)
        default:
            HStack(spacing: 16) {
                face.frame(width: 96, height: 96)
                words(.title)
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .behind(Color.house)
        }
    }

    @ViewBuilder private var face: some View {
        if let photo = who.photo {
            Image(uiImage: photo).resizable().scaledToFill().clipShape(Circle()).overlay(Circle().stroke(.white, lineWidth: 3))
        } else {
            Image(systemName: "house.fill").resizable().scaledToFit().padding(8).foregroundColor(.white)
        }
    }

    private func words(_ size: Font) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(who.words).font(size.bold()).minimumScaleFactor(0.6).lineLimit(2)
            Text("Tap for help").font(.headline.weight(.regular)).minimumScaleFactor(0.8).lineLimit(1)
        }
        .foregroundColor(.white)
    }
}

private extension Color {
    static let house = Color(red: 31 / 255, green: 84 / 255, blue: 143 / 255)
}

private extension View {
    /// iOS 17 wants to know which part is the background. Before that, it's just drawn behind.
    @ViewBuilder func behind(_ background: some View) -> some View {
        if #available(iOS 17, *) {
            containerBackground(for: .widget) { background }
        } else {
            padding().frame(maxWidth: .infinity, maxHeight: .infinity).background(background)
        }
    }
}

@main
struct HelpWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "HelpWidget", provider: WhoProvider()) { HelpWidgetView(who: $0) }
            .configurationDisplayName("Who am I?")
            .description("Says who you are, and opens help with one tap.")
            .supportedFamilies([.systemMedium, .systemSmall, .accessoryRectangular, .accessoryCircular])
    }
}

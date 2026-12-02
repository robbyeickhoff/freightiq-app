import ActivityKit
import SwiftUI
import WidgetKit

@main
struct NavigationActivityWidget: Widget {
  private let amber = Color(red: 1, green: 0.82, blue: 0.49)

  var body: some WidgetConfiguration {
    ActivityConfiguration(for: NavigationActivityAttributes.self) { context in
      lockScreenGuidance(context)
        .padding(14)
        .widgetURL(context.attributes.returnURL)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.bottom) { guidance(context) }
      } compactLeading: {
        maneuverIcon(context)
      } compactTrailing: {
        Text(context.isStale ? "—" : context.state.distance)
          .font(.system(size: 15, weight: .bold, design: .rounded))
          .monospacedDigit()
          .lineLimit(1)
          .minimumScaleFactor(0.8)
      } minimal: {
        maneuverIcon(context)
      }
      .widgetURL(context.attributes.returnURL)
    }
  }

  private func lockScreenGuidance(_ context: ActivityViewContext<NavigationActivityAttributes>) -> some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .center, spacing: 14) {
        maneuverIcon(context)
          .font(.system(size: 38, weight: .semibold))
          .frame(width: 48)
          .accessibilityLabel(context.isStale ? "Guidance unavailable" : maneuverDescription(context.state.arrow))
        VStack(alignment: .leading, spacing: 3) {
          if !context.isStale && !context.state.distance.isEmpty {
            Text(context.state.distance)
              .font(.system(size: 27, weight: .bold, design: .rounded))
              .monospacedDigit()
              .lineLimit(1)
              .minimumScaleFactor(0.8)
          }
          Text(context.isStale ? "Guidance unavailable" : context.state.instruction)
            .font(.system(size: 19, weight: .semibold))
            .lineLimit(2)
            .fixedSize(horizontal: false, vertical: true)
        }
        Spacer(minLength: 0)
      }
      if !context.isStale, let eta = context.state.eta {
        HStack(spacing: 6) {
          Text("ETA")
          Text(eta, style: .time).monospacedDigit()
          if let time = context.state.remainingTime {
            Text("·").accessibilityHidden(true)
            Text(time)
          }
          if let distance = context.state.remainingDistance {
            Text("·").accessibilityHidden(true)
            Text(distance)
          }
        }
        .font(.system(size: 14, weight: .medium))
        .lineLimit(1)
        .minimumScaleFactor(0.8)
      }
    }
    .foregroundStyle(.white)
    .accessibilityElement(children: .combine)
  }

  private func maneuverDescription(_ arrow: String) -> String {
    switch arrow {
    case "arrow.turn.up.left": return "Turn left"
    case "arrow.turn.up.right": return "Turn right"
    case "arrow.up.left": return "Bear left"
    case "arrow.up.right": return "Bear right"
    case "arrow.uturn.left": return "Make a U-turn"
    case "arrow.up": return "Continue ahead"
    default: return "Navigation status"
    }
  }

  private func maneuverIcon(_ context: ActivityViewContext<NavigationActivityAttributes>) -> some View {
    Image(systemName: context.isStale ? "location.slash" : context.state.arrow)
      .foregroundStyle(amber)
  }

  private func guidance(
    _ context: ActivityViewContext<NavigationActivityAttributes>,
    prioritizeDistance: Bool = false
  ) -> some View {
    HStack(spacing: 12) {
      maneuverIcon(context)
        .font(.title)
      VStack(alignment: .leading) {
        HStack(alignment: .firstTextBaseline) {
          Text(context.isStale ? "Guidance unavailable" : context.state.instruction)
            .font(.headline)
            .lineLimit(2)
          if prioritizeDistance && !context.isStale && !context.state.distance.isEmpty {
            Text(context.state.distance)
              .font(.title3.bold())
              .fixedSize()
          }
        }
        if !context.isStale {
          HStack {
            if !prioritizeDistance && !context.state.distance.isEmpty {
              Text(context.state.distance)
            }
            if let eta = context.state.eta {
              Text("ETA")
              Text(eta, style: .time)
            }
          }
          .font(prioritizeDistance ? .footnote : .subheadline)
        }
      }
      Spacer(minLength: 0)
    }
  }
}

import ActivityKit
import Foundation

struct NavigationActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var instruction: String
    var arrow: String
    var distance: String
    var eta: Date?
    var remainingTime: String? = nil
    var remainingDistance: String? = nil
  }

  let returnURL: URL
}

internal import ExpoModulesCore
import class Combine.AnyCancellable
import class Combine.PassthroughSubject
import CoreLocation
import MapboxCommon
@_spi(ExperimentalMapboxAPI) import MapboxDirections
import MapboxMaps
import Turf
import MapboxNavigationCore
import MapboxNavigationUIKit
import UserNotifications

// Screen text only: preserve provider road identity, routing and voice instructions.
private let displayedRoadTypes: [String: String] = [
  "avenue": "Ave",
  "boulevard": "Blvd",
  "circle": "Cir",
  "court": "Ct",
  "crescent": "Cres",
  "drive": "Dr",
  "expressway": "Expy",
  "freeway": "Fwy",
  "highway": "Hwy",
  "lane": "Ln",
  "parkway": "Pkwy",
  "place": "Pl",
  "road": "Rd",
  "square": "Sq",
  "street": "St",
  "terrace": "Ter",
  "trail": "Trl",
  "turnpike": "Tpke",
  "alley": "Aly"
]
private let displayedRoadPattern = try! NSRegularExpression(pattern: #"\b(avenue|boulevard|circle|court|crescent|drive|expressway|freeway|highway|lane|parkway|place|road|square|street|terrace|trail|turnpike|alley)\b(?=(?:\s+\d+[\w/.-]*)?(?:\s+(?:North|South|East|West|Northeast|Northwest|Southeast|Southwest|NE|NW|SE|SW|N|S|E|W))?(?:\s+(?:Apt\.?|Apartment|Unit|Suite|Ste\.?|#)\s*[^,;\n]+)?\s*(?:$|[,;\n.]|\s/\s))"#, options: [.caseInsensitive])
// After suffix formatting, keep the street name in North Ave but shorten North Main Ave.
private let displayedDirectionPattern = try! NSRegularExpression(pattern: #"(^\s*(?:\d+[a-z]?(?:-\d+)?\s+)?|\bonto\s+|\bon\s+|\s/\s|\b(?:Ave|Blvd|Cir|Ct|Cres|Dr|Expy|Fwy|Hwy|Ln|Pkwy|Pl|Rd|Sq|St|Ter|Trl|Tpke|Aly|\d+)\s+)(North|South|East|West)\b(?!\s+(?:Ave|Blvd|Cir|Ct|Cres|Dr|Expy|Fwy|Hwy|Ln|Pkwy|Pl|Rd|Sq|St|Ter|Trl|Tpke|Aly)\b\s*(?:$|[,;.]|/|(?:Apt|Apartment|Unit|Suite|Ste)\b|#))(?=\s+\S|\s*(?:$|[,;.]))"#, options: [.caseInsensitive])
func abbreviatedRoadText(_ value: String) -> String {
  var result = value
  for match in displayedRoadPattern.matches(in: value, range: NSRange(value.startIndex..., in: value)).reversed() {
    let hasPrefix = !(value as NSString).substring(to: match.range.location).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    let numbered = (value as NSString).substring(from: NSMaxRange(match.range)).range(of: #"^\s+\d"#, options: .regularExpression) != nil
    guard hasPrefix || numbered,
          let range = Range(match.range, in: result),
          let replacement = displayedRoadTypes[String(result[range]).lowercased()] else { continue }
    result.replaceSubrange(range, with: replacement)
  }
  if result.range(of: #"^(North|South|East|West)$"#, options: [.regularExpression, .caseInsensitive]) != nil { return result }
  let directions = result
  for match in displayedDirectionPattern.matches(in: directions, range: NSRange(directions.startIndex..., in: directions)).reversed() {
    guard let range = Range(match.range(at: 2), in: result) else { continue }
    result.replaceSubrange(range, with: String(result[range].prefix(1)).uppercased())
  }
  return result
}

func navigationRoadKey(_ value: String) -> String {
  value.lowercased().replacingOccurrences(of: "¾", with: "3/4")
    .replacingOccurrences(of: "½", with: "1/2").replacingOccurrences(of: "¼", with: "1/4")
    .replacingOccurrences(of: #"\b(road|rd|highway|hwy)\b"#, with: "", options: .regularExpression)
    .filter { $0.isLetter || $0.isNumber }
}

// Road identity outranks a signposted city. Ramp destination refs are a fallback,
// never a reason to substitute the current road or an unrelated later step.
func navigationRoadTitle(names: [String]?, codes: [String]?, destinationCodes: [String]?) -> String? {
  for values in [names, codes, destinationCodes] {
    let text = (values ?? []).map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
      .filter { !$0.isEmpty }.joined(separator: " / ")
    if !text.isEmpty { return text }
  }
  return nil
}

// Describe the destination of a short unnamed connector, not its own name.
// Only inspect the immediately following maneuver in the same route leg.
func navigationConnectorTitle(road: String?, meters: Double, followingRoad: String?,
                              isConnectorTurn: Bool, followingIsArrival: Bool) -> String? {
  if let road, !road.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return road }
  guard isConnectorTurn, meters.isFinite, meters > 0, meters <= 75,
        !followingIsArrival, let next = followingRoad?.trimmingCharacters(in: .whitespacesAndNewlines),
        !next.isEmpty else { return nil }
  return "To " + next
}

// Distance milestones, with a cooldown, rather than only the SDK's final
// spoken instruction. Skipped milestones never produce a burst of old alerts.
struct NavigationAlertMilestones {
  private var step = ""
  private var lastBucket = -1
  private var lastSent = -Double.infinity
  mutating func shouldSend(step next: String, meters: Double, now: Double) -> Bool {
    guard meters.isFinite, meters >= 0 else { return false }
    if next != step { step = next; lastBucket = -1; lastSent = -Double.infinity }
    let bucket = meters <= 152.4 ? 3 : meters <= 402.336 ? 2 : meters <= 804.672 ? 1 : meters <= 1609.344 ? 0 : -1
    guard bucket > lastBucket, now - lastSent >= 20 else { return false }
    lastBucket = bucket
    lastSent = now
    return true
  }
}

// Use raw GPS so a position snapped to the road cannot qualify on its own.
struct NavigationArrivalProximity {
  private var firstNearbyFix: Date?
  private var lastNearbyFix: Date?

  mutating func qualifies(_ location: CLLocation, destination: CLLocation, now: Date) -> Bool {
    let age = now.timeIntervalSince(location.timestamp)
    guard (0...5).contains(age),
          (0...30).contains(location.horizontalAccuracy),
          (0...2).contains(location.speed),
          location.distance(from: destination) <= 75 else {
      self = .init()
      return false
    }
    if let lastNearbyFix {
      let gap = location.timestamp.timeIntervalSince(lastNearbyFix)
      guard gap > 0 else { return false }
      if gap > 5 { firstNearbyFix = nil }
    }
    if firstNearbyFix == nil { firstNearbyFix = location.timestamp }
    lastNearbyFix = location.timestamp
    return location.timestamp.timeIntervalSince(firstNearbyFix ?? location.timestamp) >= 5
  }
}

struct FreightIQRoadCoordinate: Record {
  @Field var latitude = 0.0
  @Field var longitude = 0.0

  var coordinate: CLLocationCoordinate2D {
    CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
  }
}

private final class StopRestrictionSession: @unchecked Sendable {
  static let shared = StopRestrictionSession()
  private let lock = NSLock()
  private var destination: CLLocationCoordinate2D?
  private var points: [CLLocationCoordinate2D] = []

  func update(destination: CLLocationCoordinate2D?, points: [CLLocationCoordinate2D] = []) {
    lock.lock()
    defer { lock.unlock() }
    self.destination = destination
    self.points = points
  }

  private func pointsForDestination(latitude: Double, longitude: Double) -> [CLLocationCoordinate2D] {
    lock.lock()
    defer { lock.unlock() }
    guard let destination,
          CLLocation(latitude: latitude, longitude: longitude).distance(
            from: CLLocation(latitude: destination.latitude, longitude: destination.longitude)
          ) < 100 else { return [] }
    return points
  }

  func rerouteURL(_ url: String) -> String {
    guard var components = URLComponents(string: url),
          let pathCoordinates = components.path.split(separator: "/").last?.split(separator: ";"),
          pathCoordinates.count == 2, let last = pathCoordinates.last else { return url }
    let coordinate = last.split(separator: ",").compactMap { Double($0) }
    guard coordinate.count == 2 else { return url }
    let exclusionPoints = pointsForDestination(latitude: coordinate[1], longitude: coordinate[0])
    guard !exclusionPoints.isEmpty else { return url }
    var items = components.queryItems ?? []
    let existing = items.first { $0.name == "exclude" }?.value?.split(separator: ",").map(String.init) ?? []
    let points = exclusionPoints.map { "point(\($0.longitude) \($0.latitude))" }
    items.removeAll { $0.name == "exclude" }
    items.append(URLQueryItem(name: "exclude", value: (existing.filter { !$0.hasPrefix("point(") } + points).joined(separator: ",")))
    components.queryItems = items
    return components.string ?? url
  }

  static func warning(for route: Route, road: LineString, exclusionPoints: [CLLocationCoordinate2D], location: CLLocation? = nil) -> String {
    guard let shape = route.shape, shape.coordinates.count >= 2 else {
      return "The route could not be checked against the marked road section."
    }
    if let location, (0...15).contains(location.horizontalAccuracy),
       let closest = road.closestCoordinate(to: location.coordinate),
       closest.index > 0, closest.index < road.coordinates.count - 1,
       CLLocation(latitude: closest.coordinate.latitude, longitude: closest.coordinate.longitude)
        .distance(from: location) <= 15 {
      return "A driver marked this section as inaccessible for tractor-trailers. Proceed with caution."
    }
    let reportedViolation = route.legs.first?.notifications?.contains {
      $0.kind == .violation && $0.subtype == .pointExclusion
    } == true
    // A route can pass the same junction on a different road. The editor
    // confirms these interior points are clear of neighboring roads.
    let crossesMarkedRoad = exclusionPoints.contains { coordinate in
      guard let closest = shape.closestCoordinate(to: coordinate) else { return true }
      return CLLocation(latitude: coordinate.latitude, longitude: coordinate.longitude).distance(
        from: CLLocation(latitude: closest.coordinate.latitude, longitude: closest.coordinate.longitude)
      ) <= 8
    }
    if reportedViolation || crossesMarkedRoad {
      return "This route uses a road section marked inaccessible for tractor-trailers."
    }
    return ""
  }
}

struct FreightIQNavigationStop: Record {
  @Field var id = ""
  @Field var name = ""
  @Field var street = ""
  @Field var latitude = 0.0
  @Field var longitude = 0.0
}

struct FreightIQVerifiedSpeedLimit: Record {
  @Field var mph = 0
  @Field var points: [FreightIQRoadCoordinate] = []
}

private func verifiedSpeedLimit(at location: CLLocation, segments: [FreightIQVerifiedSpeedLimit]) -> Int? {
  guard (0...15).contains(location.horizontalAccuracy), (0..<360).contains(location.course),
        (0...5).contains(-location.timestamp.timeIntervalSinceNow) else { return nil }
  let latitude = location.coordinate.latitude
  let longitude = location.coordinate.longitude
  let longitudeScale = 111_320 * cos(latitude * .pi / 180)
  let course = location.course * .pi / 180
  let east = sin(course)
  let north = cos(course)
  var match: Int?
  for segment in segments where (5...85).contains(segment.mph) {
    var matches = false
    for (index, pair) in zip(segment.points, segment.points.dropFirst()).enumerated() {
      let (start, end) = pair
      let x = (start.longitude - longitude) * longitudeScale
      let y = (start.latitude - latitude) * 111_320
      let dx = (end.longitude - start.longitude) * longitudeScale
      let dy = (end.latitude - start.latitude) * 111_320
      let length = hypot(dx, dy)
      guard length > 0, (dx * east + dy * north) / length >= 0.7071 else { continue }
      let projection = -(x * dx + y * dy) / (length * length)
      // Do not extend the posted zone before its first point or after its last point.
      guard !(index == 0 && projection < 0),
            !(index == segment.points.count - 2 && projection > 1) else { continue }
      let fraction = max(0, min(1, projection))
      if hypot(x + fraction * dx, y + fraction * dy) <= 15 {
        matches = true
        break
      }
    }
    guard matches else { continue }
    if let match, match != segment.mph { return nil }
    match = segment.mph
  }
  return match
}

struct FreightIQNavigationRequest: Record {
  @Field var homeBase = false
  @Field var id = ""
  @Field var stopId = ""
  @Field var name = ""
  @Field var latitude = 0.0
  @Field var longitude = 0.0
  @Field var originLatitude = 0.0
  @Field var originLongitude = 0.0
  @Field var dark = false
  @Field var preview = false
  @Field var stops: [FreightIQNavigationStop] = []
  @Field var speedLimits: [FreightIQVerifiedSpeedLimit] = []
  @Field var restrictedRoad: [FreightIQRoadCoordinate] = []
  @Field var exclusionPoints: [FreightIQRoadCoordinate] = []

  var hasRestriction: Bool {
    !restrictedRoad.isEmpty || !exclusionPoints.isEmpty
  }

  var validRestriction: Bool {
    restrictedRoad.count >= 2 && (1...10000).contains(exclusionPoints.count)
      && (restrictedRoad + exclusionPoints).allSatisfy {
        $0.latitude.isFinite && abs($0.latitude) <= 90 && $0.longitude.isFinite && abs($0.longitude) <= 180
      }
  }
}

class FreightIQNavigation: Module {
  func definition() -> ModuleDefinition {
    Name("FreightIQNavigation")
    OnCreate {
      Task { @MainActor in NavigationLiveActivity.clearDevelopmentActivities() }
    }
    Events("onOfflineDownloadProgress")
    AsyncFunction("offlineRouteCoverage") { (promise: Promise) in
      FreightIQOfflineRoute.shared.coverage(promise)
    }.runOnQueue(.main)
    AsyncFunction("downloadOfflineRoute") { (bounds: [Double], geometryJSON: String, promise: Promise) in
      FreightIQOfflineRoute.shared.download(bounds, geometryJSON: geometryJSON, promise: promise) { [weak self] fraction in
        self?.sendEvent("onOfflineDownloadProgress", ["fraction": fraction])
      }
    }.runOnQueue(.main)
    AsyncFunction("cancelOfflineRouteDownload") {
      FreightIQOfflineRoute.shared.cancel()
    }.runOnQueue(.main)
    AsyncFunction("removeOfflineRoute") { (promise: Promise) in
      FreightIQOfflineRoute.shared.remove(promise)
    }.runOnQueue(.main)
    View(FreightIQNavigationView.self) {
      Events("onState")
      Prop("request") { (view: FreightIQNavigationView, request: FreightIQNavigationRequest) in
        view.configure(request)
      }
      Prop("routeChoice") { (view: FreightIQNavigationView, choice: String) in
        view.selectRoute(choice)
      }
      Prop("feedbackRequest") { (view: FreightIQNavigationView, value: Int) in
        view.reportMapIssue(value)
      }
      Prop("dark") { (view: FreightIQNavigationView, dark: Bool) in
        view.setAppearance(dark)
      }
      Prop("bottomInset") { (view: FreightIQNavigationView, inset: Double) in
        view.setBottomInset(inset)
      }
    }
  }
}

// Preserve Mapbox's step selection and data; render reusable cards over its row views.
private final class NavigationStepCard: UIView {
  let arrow = ManeuverView()
  let distance = UILabel()
  let road = UILabel()
  let detail = UILabel()

  override init(frame: CGRect) {
    super.init(frame: frame)
    isUserInteractionEnabled = false
    layer.cornerRadius = 24
    layer.borderWidth = 1
    let labels = UIStackView(arrangedSubviews: [distance, road, detail])
    labels.axis = .vertical
    labels.spacing = 3
    let content = UIStackView(arrangedSubviews: [arrow, labels])
    content.alignment = .center
    content.spacing = 16
    content.translatesAutoresizingMaskIntoConstraints = false
    addSubview(content)
    NSLayoutConstraint.activate([
      content.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 18),
      content.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -18),
      content.topAnchor.constraint(equalTo: topAnchor, constant: 12),
      content.bottomAnchor.constraint(equalTo: bottomAnchor, constant: -12),
      arrow.widthAnchor.constraint(equalToConstant: 44),
      arrow.heightAnchor.constraint(equalToConstant: 44)
    ])
    distance.font = UIFontMetrics(forTextStyle: .title2).scaledFont(for: .systemFont(ofSize: 24, weight: .bold))
    road.font = UIFontMetrics(forTextStyle: .headline).scaledFont(for: .systemFont(ofSize: 19, weight: .semibold))
    detail.font = UIFontMetrics(forTextStyle: .footnote).scaledFont(for: .systemFont(ofSize: 14))
    road.numberOfLines = 2
    detail.numberOfLines = 1
    distance.adjustsFontSizeToFitWidth = true
    distance.minimumScaleFactor = 0.8
    isAccessibilityElement = true
  }
  required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }
}

private func travelDirection(course: Double, speed: Double) -> String? {
  guard (0..<360).contains(course), (1.5...100).contains(speed) else { return nil }
  return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Int((course + 22.5) / 45) % 8]
}

private final class NavigationCompassButton: UIButton {
  private let marker = UIView()
  private var bearing: Double?

  override init(frame: CGRect) {
    super.init(frame: frame)
    titleLabel?.font = .boldSystemFont(ofSize: 18)
    setTitleColor(.white, for: .normal)
    showDirection(nil)
    let ticks = UIBezierPath()
    for index in 0..<32 {
      let angle = CGFloat(index) * .pi / 16
      let length: CGFloat = index.isMultiple(of: 8) ? 6 : (index.isMultiple(of: 4) ? 4 : 2.5)
      func point(_ radius: CGFloat) -> CGPoint {
        CGPoint(x: 30 + sin(angle) * radius, y: 30 - cos(angle) * radius)
      }
      ticks.move(to: point(27))
      ticks.addLine(to: point(27 - length))
    }
    let ring = CAShapeLayer()
    ring.path = ticks.cgPath
    ring.strokeColor = UIColor.white.withAlphaComponent(0.85).cgColor
    ring.lineWidth = 1.25
    layer.addSublayer(ring)
    marker.frame = CGRect(x: 0, y: 0, width: 60, height: 60)
    marker.isUserInteractionEnabled = false
    let arrow = UIBezierPath()
    arrow.move(to: CGPoint(x: 30, y: 1))
    arrow.addLine(to: CGPoint(x: 35, y: 11))
    arrow.addLine(to: CGPoint(x: 25, y: 11))
    arrow.close()
    let north = CAShapeLayer()
    north.path = arrow.cgPath
    north.fillColor = UIColor(red: 1, green: 0.29, blue: 0.27, alpha: 1).cgColor
    marker.layer.addSublayer(north)
    addSubview(marker)
  }

  required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

  func showDirection(_ direction: String?) {
    let text = direction ?? "–"
    guard currentTitle != text else { return }
    setTitle(text, for: .normal)
    accessibilityValue = direction.map { "Travel direction, " + $0 } ?? "Direction unavailable"
  }

  func pointNorth(mapBearing: Double) {
    guard mapBearing.isFinite, mapBearing != bearing else { return }
    let animate = bearing != nil && !UIAccessibility.isReduceMotionEnabled
    bearing = mapBearing
    UIView.animate(withDuration: animate ? 0.18 : 0, delay: 0,
                   options: [.beginFromCurrentState, .allowUserInteraction, .curveLinear]) {
      self.marker.transform = CGAffineTransform(rotationAngle: -mapBearing * .pi / 180)
    }
  }
}

// Forward selection/scroll behavior to the SDK while formatting rows and headers.
private final class NavigationStepsDelegate: NSObject, UITableViewDelegate {
  weak var original: UITableViewDelegate?
  var format: ((UITableViewCell, IndexPath) -> Void)?
  var sectionTitle: ((Int) -> String?)?
  var rowHeight: ((IndexPath, CGFloat) -> CGFloat)?

  override func responds(to selector: Selector!) -> Bool {
    super.responds(to: selector) || original?.responds(to: selector) == true
  }
  override func forwardingTarget(for selector: Selector!) -> Any? {
    original?.responds(to: selector) == true ? original : super.forwardingTarget(for: selector)
  }
  func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat {
    rowHeight?(indexPath, tableView.bounds.width) ?? UIFontMetrics.default.scaledValue(for: 88)
  }
  func tableView(_ tableView: UITableView, willDisplay cell: UITableViewCell, forRowAt indexPath: IndexPath) {
    original?.tableView?(tableView, willDisplay: cell, forRowAt: indexPath)
    format?(cell, indexPath)
  }
  func tableView(_ tableView: UITableView, heightForHeaderInSection section: Int) -> CGFloat {
    sectionTitle?(section) == nil ? 0 : UITableView.automaticDimension
  }

  func tableView(_ tableView: UITableView, viewForHeaderInSection section: Int) -> UIView? {
    guard let address = sectionTitle?(section) else { return nil }
    let header = UITableViewHeaderFooterView(reuseIdentifier: nil)
    header.backgroundView = UIView()
    header.backgroundView?.backgroundColor = .clear
    let sunriseOrange = UIColor(red: 243/255.0, green: 154/255.0, blue: 63/255.0, alpha: 1)
    let pin = UIImageView(image: UIImage(systemName: "mappin.circle.fill"))
    pin.tintColor = sunriseOrange
    pin.contentMode = .scaleAspectFit
    let text = UILabel()
    text.numberOfLines = 0
    let content = NSMutableAttributedString(string: "NEXT STOP", attributes: [
      .foregroundColor: sunriseOrange, .font: UIFontMetrics.default.scaledFont(for: .boldSystemFont(ofSize: 13))
    ])
    if !address.isEmpty {
      content.append(NSAttributedString(string: "  " + address, attributes: [
        .foregroundColor: UIColor.white, .font: UIFontMetrics.default.scaledFont(for: .boldSystemFont(ofSize: 16))
      ]))
    }
    text.attributedText = content
    text.accessibilityLabel = address.isEmpty ? "Next stop" : "Next stop, " + address
    let strip = UIStackView(arrangedSubviews: [pin, text])
    strip.translatesAutoresizingMaskIntoConstraints = false
    strip.backgroundColor = UIColor(red: 0.10, green: 0.17, blue: 0.24, alpha: 1)
    strip.layer.cornerRadius = 9
    strip.alignment = .center
    strip.spacing = 7
    strip.isLayoutMarginsRelativeArrangement = true
    strip.layoutMargins = UIEdgeInsets(top: 9, left: 12, bottom: 9, right: 12)
    let host = header.contentView
    host.addSubview(strip)
    NSLayoutConstraint.activate([
      pin.widthAnchor.constraint(equalToConstant: 18), pin.heightAnchor.constraint(equalToConstant: 18),
      strip.leadingAnchor.constraint(equalTo: host.leadingAnchor, constant: 2),
      strip.trailingAnchor.constraint(equalTo: host.trailingAnchor, constant: -2),
      strip.topAnchor.constraint(equalTo: host.topAnchor, constant: 2),
      strip.bottomAnchor.constraint(equalTo: host.bottomAnchor, constant: -2)
    ])
    return header
  }
}

// Course is direction of travel, not the phone's compass heading. Near-zero
// speed can produce noisy course values that make a stationary start look off-route.
func navigationLocationWithoutStationaryCourse(_ raw: CLLocation) -> CLLocation {
  guard raw.speed < 1.5 else { return raw }
  guard raw.course >= 0 else { return raw }
  if let source = raw.sourceInformation {
    return CLLocation(coordinate: raw.coordinate, altitude: raw.altitude,
      horizontalAccuracy: raw.horizontalAccuracy, verticalAccuracy: raw.verticalAccuracy,
      course: -1, courseAccuracy: -1, speed: raw.speed, speedAccuracy: raw.speedAccuracy,
      timestamp: raw.timestamp, sourceInfo: source)
  }
  return CLLocation(coordinate: raw.coordinate, altitude: raw.altitude,
    horizontalAccuracy: raw.horizontalAccuracy, verticalAccuracy: raw.verticalAccuracy,
    course: -1, courseAccuracy: -1, speed: raw.speed, speedAccuracy: raw.speedAccuracy,
    timestamp: raw.timestamp)
}

private final class FreightIQNavigationLocationInput: NSObject, CLLocationManagerDelegate {
  private let manager = CLLocationManager()
  private let locations = PassthroughSubject<CLLocation, Never>()
  private let headings = PassthroughSubject<CLHeading, Never>()

  override init() {
    super.init()
    // Offline coverage creates this input even on an empty route.
    // Active navigation obtains permission and a GPS fix before starting guidance.
    let modes = Bundle.main.object(forInfoDictionaryKey: "UIBackgroundModes") as? [String] ?? []
    manager.allowsBackgroundLocationUpdates = modes.contains("location")
    manager.delegate = self
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations values: [CLLocation]) {
    guard let raw = values.last else { return }
    locations.send(navigationLocationWithoutStationaryCourse(raw))
  }

  func locationManager(_ manager: CLLocationManager, didUpdateHeading heading: CLHeading) {
    headings.send(heading)
  }

  static func make() -> LocationClient {
    assert(Thread.isMainThread)
    let input = FreightIQNavigationLocationInput()
    return LocationClient(
      locations: input.locations.eraseToAnyPublisher(), headings: input.headings.eraseToAnyPublisher(),
      startUpdatingLocation: { input.manager.startUpdatingLocation() },
      stopUpdatingLocation: { input.manager.stopUpdatingLocation() },
      startUpdatingHeading: { input.manager.startUpdatingHeading() },
      stopUpdatingHeading: { input.manager.stopUpdatingHeading() }
    )
  }
}

// The SDK builds list rows from step i's visual instructions, which describe i+1.
// Preserve its arrows/distances and resolve the road from that SAME visual maneuver.
// Current leg rows start at currentStep+1, so their road targets start at currentStep+2.
// Later leg rows start at depart, so their road targets start at index 1.
func navigationListSections<T>(_ legs: [[T]], legIndex: Int, stepIndex: Int) -> [[T]] {
  guard legs.indices.contains(legIndex) else { return [] }
  var sections: [[T]] = []
  let remaining = Array(legs[legIndex].dropFirst(max(0, stepIndex + 2)))
  if !remaining.isEmpty { sections.append(remaining) }
  for leg in legs.dropFirst(legIndex + 1) { sections.append(Array(leg.dropFirst())) }
  return sections
}

func navigationListStopIndex(section: Int, legIndex: Int, stepIndex: Int, legStepCount: Int) -> Int {
  // Mapbox drops the current section when no displayable maneuvers remain.
  let currentSectionVisible = stepIndex + 2 < legStepCount
  return legIndex + section + (currentSectionVisible ? 0 : 1)
}

// The SDK normally dismisses itself at its final destination. Arrival is only a
// status in FreightIQ; the driver's persisted action owns leaving this delivery.
private final class DeliveryNavigationController: NavigationViewController {
  var bottomOcclusion: CGFloat = 180 {
    didSet { view.setNeedsLayout() }
  }
  private var cameraStateSubscription: AnyCancellable?
  var verifiedSpeedLimits: [FreightIQVerifiedSpeedLimit] = []
  private var speedLimitSubscription: AnyCancellable?
  private var compassSubscription: AnyCancelable?
  private let speedDisplay = UIStackView()
  private var speedDisplayLeading: NSLayoutConstraint?
  private var speedDisplayBesideSDKSign: NSLayoutConstraint?
  private let currentSpeedBadge = UIStackView()
  private let currentSpeedValue = UILabel()
  private let currentSpeedUnit = UILabel()
  private var currentSpeedExpiry: DispatchWorkItem?
  private let speedLimitBadge = UIStackView()
  private let speedLimitValue = UILabel()
  private let speedLimitFormatter: NumberFormatter = {
    let formatter = NumberFormatter()
    formatter.roundingIncrement = 5
    return formatter
  }()
  var onReportCondition: (() -> Void)?
  private let conditionButton = UIButton(type: .system)
  private var lastHeadingUpBearing: CLLocationDirection?
  private let orientationButton = NavigationCompassButton(frame: .zero)
  private var headingUp = UserDefaults.standard.object(forKey: "navigationHeadingUp") as? Bool ?? true
  private let overviewToggle = UIButton(type: .system)
  private let recenterButton = UIButton(type: .system)
  private var wayNameBottom: NSLayoutConstraint?

  private func configureSpeedLimitBadge() {
    let legend = UILabel()
    legend.text = "SPEED\nLIMIT"
    legend.numberOfLines = 2
    legend.font = .systemFont(ofSize: 9, weight: .bold)
    speedLimitValue.font = .monospacedDigitSystemFont(ofSize: 23, weight: .bold)
    for label in [legend, speedLimitValue] {
      label.textColor = .black
      label.textAlignment = .center
      speedLimitBadge.addArrangedSubview(label)
    }
    speedLimitBadge.translatesAutoresizingMaskIntoConstraints = false
    speedLimitBadge.axis = .vertical
    speedLimitBadge.alignment = .center
    speedLimitBadge.isLayoutMarginsRelativeArrangement = true
    speedLimitBadge.layoutMargins = UIEdgeInsets(top: 5, left: 6, bottom: 5, right: 6)
    speedLimitBadge.backgroundColor = .white
    speedLimitBadge.layer.cornerRadius = 7
    let rim = UIView()
    rim.translatesAutoresizingMaskIntoConstraints = false
    rim.layer.borderColor = UIColor.black.cgColor
    rim.layer.borderWidth = 1.25
    rim.layer.cornerRadius = 5
    speedLimitBadge.addSubview(rim)
    NSLayoutConstraint.activate([
      rim.leadingAnchor.constraint(equalTo: speedLimitBadge.leadingAnchor, constant: 2),
      rim.trailingAnchor.constraint(equalTo: speedLimitBadge.trailingAnchor, constant: -2),
      rim.topAnchor.constraint(equalTo: speedLimitBadge.topAnchor, constant: 2),
      rim.bottomAnchor.constraint(equalTo: speedLimitBadge.bottomAnchor, constant: -2)
    ])
    speedLimitBadge.isUserInteractionEnabled = false
    speedLimitBadge.isAccessibilityElement = true
    speedLimitBadge.isHidden = true

    currentSpeedValue.font = .monospacedDigitSystemFont(ofSize: 23, weight: .bold)
    currentSpeedValue.textColor = UIColor(red: 1, green: 0.82, blue: 0.49, alpha: 1)
    currentSpeedUnit.font = .systemFont(ofSize: 10, weight: .semibold)
    currentSpeedUnit.textColor = .white
    for label in [currentSpeedValue, currentSpeedUnit] {
      label.textAlignment = .center
      currentSpeedBadge.addArrangedSubview(label)
    }
    currentSpeedBadge.axis = .vertical
    currentSpeedBadge.alignment = .center
    currentSpeedBadge.isLayoutMarginsRelativeArrangement = true
    currentSpeedBadge.layoutMargins = UIEdgeInsets(top: 4, left: 8, bottom: 4, right: 8)
    currentSpeedBadge.backgroundColor = UIColor(red: 0.067, green: 0.082, blue: 0.098, alpha: 1)
    currentSpeedBadge.layer.cornerRadius = 8
    currentSpeedBadge.isAccessibilityElement = true
    currentSpeedBadge.isHidden = true

    speedDisplay.axis = .horizontal
    speedDisplay.spacing = 4
    speedDisplay.alignment = .fill
    speedDisplay.isUserInteractionEnabled = false
    speedDisplay.translatesAutoresizingMaskIntoConstraints = false
    speedDisplay.addArrangedSubview(speedLimitBadge)
    speedDisplay.addArrangedSubview(currentSpeedBadge)
    navigationView.addSubview(speedDisplay)
    let sdkSign = navigationView.speedLimitView
    let leading = speedDisplay.leadingAnchor.constraint(equalTo: sdkSign.centerXAnchor, constant: -22)
    speedDisplayLeading = leading
    speedDisplayBesideSDKSign = speedDisplay.leadingAnchor.constraint(equalTo: sdkSign.trailingAnchor, constant: 4)
    let minimumSignWidth = speedLimitBadge.widthAnchor.constraint(greaterThanOrEqualToConstant: 44)
    minimumSignWidth.priority = .defaultHigh
    NSLayoutConstraint.activate([
      leading,
      speedDisplay.topAnchor.constraint(equalTo: sdkSign.topAnchor),
      minimumSignWidth,
    ])

    speedLimitSubscription = mapboxNavigation.navigation().locationMatching
      .receive(on: DispatchQueue.main)
      .sink { [weak self] state in
        guard let self else { return }
        let verified = verifiedSpeedLimit(at: state.location, segments: self.verifiedSpeedLimits)
        let showsSDKSign = verified == nil && state.speedLimit.signStandard != .mutcd && state.speedLimit.value != nil
        if let leading = self.speedDisplayLeading, let beside = self.speedDisplayBesideSDKSign,
           beside.isActive != showsSDKSign {
          if showsSDKSign {
            leading.isActive = false
            beside.isActive = true
          } else {
            beside.isActive = false
            leading.isActive = true
          }
        }
        let usesKilometers = verified == nil && (state.speedLimit.value.map { $0.unit == .kilometersPerHour }
          ?? (Locale.current.usesMetricSystem))
        self.updateCurrentSpeed(state.location, usesKilometers: usesKilometers)
        if let mph = verified {
          self.showsSpeedLimits = false
          self.speedLimitValue.text = String(mph)
          self.speedLimitBadge.accessibilityLabel = "Speed limit, \(mph) miles per hour"
          self.speedLimitBadge.isHidden = false
          return
        }
        let limit = state.speedLimit
        let useRoadSign = limit.signStandard == .mutcd
        self.showsSpeedLimits = !useRoadSign
        guard useRoadSign, let speed = limit.value, speed.value >= 0 else {
          self.speedLimitBadge.isHidden = true
          return
        }
        if speed.value.isInfinite || speed.value == 0 {
          self.speedLimitValue.text = "∞"
          self.speedLimitBadge.accessibilityLabel = "No posted speed limit"
        } else {
          self.speedLimitValue.text = self.speedLimitFormatter.string(for: speed.value) ?? "\(speed.value)"
          let spokenSpeed = MeasurementFormatter()
          spokenSpeed.unitOptions = .providedUnit
          spokenSpeed.unitStyle = .long
          self.speedLimitBadge.accessibilityLabel = "Speed limit, \(spokenSpeed.string(from: speed))"
        }
        self.speedLimitBadge.isHidden = false
      }
  }

  private func updateCurrentSpeed(_ location: CLLocation, usesKilometers: Bool) {
    currentSpeedExpiry?.cancel()
    let age = -location.timestamp.timeIntervalSinceNow
    guard (0..<5).contains(age), (0...100).contains(location.speed) else {
      currentSpeedBadge.isHidden = true
      orientationButton.showDirection(nil)
      return
    }
    let unit: UnitSpeed = usesKilometers ? .kilometersPerHour : .milesPerHour
    let speed = Measurement(value: location.speed, unit: UnitSpeed.metersPerSecond).converted(to: unit)
    let rounded = Int(speed.value.rounded())
    currentSpeedValue.text = String(rounded)
    currentSpeedUnit.text = usesKilometers ? "km/h" : "mph"
    currentSpeedBadge.accessibilityLabel = "Current speed, \(rounded) \(usesKilometers ? "kilometers per hour" : "miles per hour")"
    currentSpeedBadge.isHidden = false
    orientationButton.showDirection(travelDirection(course: location.course, speed: location.speed))
    let expiry = DispatchWorkItem { [weak self] in
      self?.currentSpeedBadge.isHidden = true
      self?.orientationButton.showDirection(nil)
    }
    currentSpeedExpiry = expiry
    DispatchQueue.main.asyncAfter(deadline: .now() + (5 - age), execute: expiry)
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    guard let navigationMapView else { return }
    let camera = navigationMapView.navigationCamera
    configureSpeedLimitBadge()

    // Mapbox uses Resume's hidden state to decide when to show its road label.
    for case let resume as ResumeButton in navigationView.subviews {
      resume.alpha = 0
      resume.isUserInteractionEnabled = false
      resume.accessibilityElementsHidden = true
    }

    for button in [overviewToggle, recenterButton, conditionButton, orientationButton] {
      button.translatesAutoresizingMaskIntoConstraints = false
      button.tintColor = .white
      button.backgroundColor = UIColor(red: 0.14, green: 0.22, blue: 0.31, alpha: 1)
      let diameter: CGFloat = button === orientationButton ? 60 : 50
      button.layer.cornerRadius = diameter / 2
      let height = button.heightAnchor.constraint(equalToConstant: diameter)
      // The stack collapses the recenter button while the camera is following.
      if button === recenterButton { height.priority = .defaultHigh }
      NSLayoutConstraint.activate([
        button.widthAnchor.constraint(equalToConstant: diameter),
        height,
      ])
    }
    overviewToggle.addTarget(self, action: #selector(toggleOverview), for: .touchUpInside)
    conditionButton.setImage(UIImage(systemName: "exclamationmark.bubble.fill"), for: .normal)
    conditionButton.accessibilityLabel = "Report a Condition"
    conditionButton.addTarget(self, action: #selector(reportCondition), for: .touchUpInside)
    // The pinned Mapbox SDK orders its default controls as overview, mute, feedback.
    let middleButtons = navigationView.floatingButtons?.dropFirst().dropLast() ?? []
    orientationButton.addTarget(self, action: #selector(toggleOrientation), for: .touchUpInside)
    applyOrientation()
    navigationView.floatingStackView.alignment = .center
    compassSubscription = navigationMapView.mapView.mapboxMap.onCameraChanged.observe { [weak self] event in
      self?.orientationButton.pointNorth(mapBearing: event.cameraState.bearing)
    }
    navigationView.floatingButtons = [orientationButton, overviewToggle] + Array(middleButtons) + [conditionButton, recenterButton]

    recenterButton.setImage(UIImage(systemName: "location.fill"), for: .normal)
    recenterButton.accessibilityLabel = "Recenter on current location"
    recenterButton.addTarget(self, action: #selector(followLocation), for: .touchUpInside)
    updateCameraControls(camera.currentCameraState)
    cameraStateSubscription = camera.cameraStates.sink { [weak self] state in
      self?.updateCameraControls(state)
    }
  }

  @objc private func toggleOrientation() {
    if headingUp, let map = navigationMapView,
       map.navigationCamera.currentCameraState == .following {
      lastHeadingUpBearing = map.mapView.mapboxMap.cameraState.bearing
    }
    headingUp.toggle()
    UserDefaults.standard.set(headingUp, forKey: "navigationHeadingUp")
    applyOrientation()
  }

  private func applyOrientation() {
    orientationButton.pointNorth(mapBearing: navigationMapView?.mapView.mapboxMap.cameraState.bearing ?? 0)
    orientationButton.accessibilityLabel = headingUp ? "Heading up. Switch to north up" : "North up. Switch to heading up"
    guard let map = navigationMapView,
          let source = map.navigationCamera.viewportDataSource as? MobileViewportDataSource else { return }
    source.options.followingCameraOptions.bearingUpdatesAllowed = headingUp
    let bearing = headingUp ? lastHeadingUpBearing : 0
    if let bearing {
      source.currentNavigationCameraOptions.followingCamera.bearing = bearing
      if map.navigationCamera.currentCameraState == .following {
        map.mapView.mapboxMap.setCamera(to: CameraOptions(bearing: bearing))
      }
    }
  }

  private var stepsDelegate: NavigationStepsDelegate?
  var stepsProgress: (() -> RouteProgress?)?
  var stepStops: [FreightIQNavigationStop] = []

  private func stopForDirectionSection(_ section: Int, progress: RouteProgress) -> FreightIQNavigationStop? {
    let stopIndex = navigationListStopIndex(section: section, legIndex: progress.legIndex,
      stepIndex: progress.currentLegProgress.stepIndex, legStepCount: progress.currentLeg.steps.count)
    return stepStops.indices.contains(stopIndex) ? stepStops[stopIndex] : nil
  }

  private func nextStopTitle(for section: Int) -> String? {
    guard let progress = stepsProgress?() else { return nil }
    let index = navigationListStopIndex(section: section, legIndex: progress.legIndex,
      stepIndex: progress.currentLegProgress.stepIndex, legStepCount: progress.currentLeg.steps.count)
    guard index > progress.legIndex else { return nil }
    guard stepStops.indices.contains(index) else { return "" }
    let stop = stepStops[index]
    let label = (stop.street.isEmpty ? stop.name : stop.street).trimmingCharacters(in: .whitespacesAndNewlines)
    return label
  }

  private func directionStep(at index: IndexPath, progress: RouteProgress) -> RouteStep? {
    let sections = navigationListSections(progress.navigationRoutes.mainRoute.route.legs.map(\.steps),
      legIndex: progress.legIndex, stepIndex: progress.currentLegProgress.stepIndex)
    guard sections.indices.contains(index.section), sections[index.section].indices.contains(index.row) else { return nil }
    return sections[index.section][index.row]
  }

  private func expandedDirectionRoadText(_ road: String) -> String {
    let shortName = road.replacingOccurrences(
      of: #"\bUnited States\s+(?:Highway|Hwy\.?)\s+(?=\d)"#,
      with: "US ", options: [.regularExpression, .caseInsensitive])
    return abbreviatedRoadText(shortName)
  }

  private func directionRowHeight(at index: IndexPath, width: CGFloat) -> CGFloat {
    guard let progress = stepsProgress?(), let step = directionStep(at: index, progress: progress)
    else { return UIFontMetrics.default.scaledValue(for: 88) }

    let road = navigationRoadTitle(names: step.names ?? step.exitNames,
      codes: step.codes, destinationCodes: step.destinationCodes)
    let isArrival = step.maneuverType == .arrive
    let title = isArrival ? step.instructions : road.map(expandedDirectionRoadText) ?? step.instructions
    let titleFont = UIFontMetrics(forTextStyle: .headline).scaledFont(for: .systemFont(ofSize: 19, weight: .semibold))
    let distanceFont = UIFontMetrics(forTextStyle: .title2).scaledFont(for: .systemFont(ofSize: 24, weight: .bold))
    let detailFont = UIFontMetrics(forTextStyle: .footnote).scaledFont(for: .systemFont(ofSize: 14))
    let titleWidth = max(1, width - 100)
    let textHeight = (title as NSString).boundingRect(
      with: CGSize(width: titleWidth, height: .greatestFiniteMagnitude),
      options: .usesLineFragmentOrigin, attributes: [.font: titleFont], context: nil
    ).height
    let titleHeight = min(2 * titleFont.lineHeight, max(titleFont.lineHeight, textHeight))
    let showsDetail = isArrival
      ? !(stopForDirectionSection(index.section, progress: progress)?.street.isEmpty ?? true)
      : !(step.exitCodes ?? []).isEmpty || (step.destinations ?? []).contains {
        navigationRoadKey($0) != navigationRoadKey(road ?? title)
      }
    let labelsHeight = distanceFont.lineHeight + 3 + titleHeight + (showsDetail ? 3 + detailFont.lineHeight : 0)
    // Card margins and padding are fixed. Text scales and can wrap to two lines.
    return ceil(max(44, labelsHeight) + 34)
  }

  private func formatDirectionRow(_ cell: UITableViewCell, at index: IndexPath) {
    guard let progress = stepsProgress?(),
          let step = directionStep(at: index, progress: progress),
          let row = cell.subviews.compactMap({ $0 as? StepInstructionsView }).first else { return }
    let night = styleManager?.currentStyleType == .night
    let primaryColor = night ? UIColor.white : UIColor(white: 0.098, alpha: 1)
    let secondaryColor = night ? UIColor(white: 0.77, alpha: 1) : UIColor(white: 0.216, alpha: 1)
    let road = step.maneuverType == .arrive ? nil : navigationRoadTitle(names: step.names ?? step.exitNames,
      codes: step.codes, destinationCodes: step.destinationCodes)
    let title = road.map(expandedDirectionRoadText) ?? row.primaryLabel.attributedText?.string ?? step.instructions
    var details = (step.destinations ?? []).filter { navigationRoadKey($0) != navigationRoadKey(road ?? title) }
    if step.maneuverType == .arrive {
      let street = stopForDirectionSection(index.section, progress: progress)?.street
        .components(separatedBy: ",").first?.trimmingCharacters(in: .whitespacesAndNewlines)
      details = street.flatMap { $0.isEmpty ? nil : [$0] } ?? []
    } else if let exits = step.exitCodes, !exits.isEmpty {
      details.insert("Exit " + exits.joined(separator: " / "), at: 0)
    }
    let card: NavigationStepCard
    if let existing = cell.subviews.compactMap({ $0 as? NavigationStepCard }).first { card = existing }
    else {
      card = NavigationStepCard()
      card.translatesAutoresizingMaskIntoConstraints = false
      cell.addSubview(card)
      NSLayoutConstraint.activate([
        card.leadingAnchor.constraint(equalTo: cell.leadingAnchor, constant: 2),
        card.trailingAnchor.constraint(equalTo: cell.trailingAnchor, constant: -2),
        card.topAnchor.constraint(equalTo: cell.topAnchor, constant: 4),
        card.bottomAnchor.constraint(equalTo: cell.bottomAnchor, constant: -6)
      ])
    }
    // SDK updates its original view on reuse; copy those same maneuver/distance values.
    row.isHidden = true
    cell.backgroundColor = .clear
    for separator in cell.subviews.compactMap({ $0 as? SeparatorView }) { separator.isHidden = true }
    card.backgroundColor = night ? UIColor(white: 0.065, alpha: 0.97) : UIColor(white: 0.98, alpha: 0.97)
    card.layer.borderColor = (night ? UIColor(white: 0.22, alpha: 1) : UIColor(white: 0.8, alpha: 1)).cgColor
    card.arrow.visualInstruction = row.maneuverView.visualInstruction
    card.arrow.drivingSide = row.maneuverView.drivingSide
    card.arrow.primaryColor = primaryColor
    card.arrow.secondaryColor = secondaryColor
    card.distance.text = row.distanceLabel.attributedText?.string ?? row.distanceLabel.text
    card.distance.textColor = primaryColor
    card.road.text = title
    card.road.textColor = primaryColor
    card.detail.text = details.joined(separator: " · ")
    card.detail.textColor = secondaryColor
    card.detail.isHidden = details.isEmpty
    row.accessibilityElementsHidden = true
    card.accessibilityLabel = [card.distance.text, step.instructions, card.detail.text].compactMap { $0 }.joined(separator: ", ")
  }

  private lazy var nextTurnTap = UITapGestureRecognizer(target: self, action: #selector(toggleTurnList))

  @objc private func toggleTurnList() {
    guard let top = children.compactMap({ $0 as? TopBannerViewController }).first,
          top.instructionsBannerView.showStepIndicator else { return }
    top.instructionsBannerView.sendActions(for: .touchUpInside)
  }

  private func configureTurnCardTaps() {
    guard let top = children.compactMap({ $0 as? TopBannerViewController }).first else { return }
    // The banner is already a UIControl. Let its existing tap and swipe handlers
    // receive touches even over the decorative arrow, grip and separators.
    let card = top.instructionsBannerView
    for part in card.subviews where !(part is UIControl) && part.gestureRecognizers?.isEmpty != false {
      part.isUserInteractionEnabled = false
    }
    if nextTurnTap.view !== top.nextBannerView {
      top.nextBannerView.isUserInteractionEnabled = true
      top.nextBannerView.addGestureRecognizer(nextTurnTap)
    }
  }

  private func sizeExpandedDirections(_ banner: UIView) {
    guard let top = children.compactMap({ $0 as? TopBannerViewController }).first,
          top.isDisplayingSteps,
          let steps = top.children.compactMap({ $0 as? StepsViewController }).first,
          let table = steps.view.subviews.compactMap({ $0 as? UITableView }).first,
          table.contentSize.height > 0 else { return }
    if table.delegate !== stepsDelegate {
      let proxy = NavigationStepsDelegate()
      proxy.original = table.delegate
      proxy.format = { [weak self] cell, index in self?.formatDirectionRow(cell, at: index) }
      proxy.sectionTitle = { [weak self] section in self?.nextStopTitle(for: section) }
      proxy.rowHeight = { [weak self] index, width in
        self?.directionRowHeight(at: index, width: width) ?? UIFontMetrics.default.scaledValue(for: 88)
      }
      stepsDelegate = proxy
      table.estimatedSectionHeaderHeight = 42
      table.delegate = proxy
      table.reloadData()
    }
    table.backgroundColor = .clear
    table.separatorStyle = .none
    table.decelerationRate = .normal
    table.alwaysBounceVertical = true
    table.contentInsetAdjustmentBehavior = .never
    table.contentInset = UIEdgeInsets(top: 4, left: 0, bottom: 8, right: 0)
    banner.backgroundColor = .clear
    steps.view.backgroundColor = .clear
    for background in steps.view.subviews.compactMap({ $0 as? StepsBackgroundView }) { background.backgroundColor = .clear }
    if let close = steps.view.subviews.compactMap({ $0 as? UIButton }).first {
      let edgeConstraints = steps.view.constraints.filter {
        $0.firstItem as? UIView === close && $0.secondItem as? UIView === steps.view &&
          ($0.firstAttribute == .leading || $0.firstAttribute == .trailing)
      }
      if edgeConstraints.count == 2 {
        NSLayoutConstraint.deactivate(edgeConstraints)
        NSLayoutConstraint.activate([
          close.centerXAnchor.constraint(equalTo: steps.view.centerXAnchor),
          close.widthAnchor.constraint(equalToConstant: 72),
        ])
      }
      close.setTitle(nil, for: .normal)
      let chevron = UIImage.SymbolConfiguration(pointSize: 30, weight: .heavy)
      close.setImage(UIImage(systemName: "chevron.up", withConfiguration: chevron), for: .normal)
      close.accessibilityLabel = "Collapse navigation steps"
      let night = styleManager?.currentStyleType == .night
      close.tintColor = night ? .white : .black
      close.backgroundColor = night ? UIColor(white: 0.065, alpha: 0.97) : UIColor(white: 0.98, alpha: 0.97)
      close.layer.cornerRadius = 27
      close.clipsToBounds = true
    }
    for cell in table.visibleCells {
      if let index = table.indexPath(for: cell) { formatDirectionRow(cell, at: index) }
    }
    let headerHeight = steps.view.convert(CGPoint.zero, to: banner).y
    // Keep the collapse control in its own space below the scrolling rows.
    let footerHeight = max(54, steps.view.bounds.height - table.bounds.height)
    let topY = top.view.convert(CGPoint.zero, to: view).y
    let availableHeight = max(0, view.bounds.height - bottomOcclusion - topY)
    let desiredHeight = min(availableHeight, headerHeight + table.contentSize.height + footerHeight + 12)
    // Mapbox 3.34.1 expands the top banner by tying its bottom to the host's bottom.
    guard let fullHeight = view.constraints.first(where: {
      $0.firstItem as? UIView === top.view && $0.secondItem as? UIView === view &&
        $0.firstAttribute == .bottom && $0.secondAttribute == .bottom
    }) else { return }
    let offset = topY + desiredHeight - view.bounds.height
    if abs(fullHeight.constant - offset) > 1 { fullHeight.constant = offset }
  }

  private func updateCameraControls(_ state: NavigationCameraState) {
    let isOverview = state == .overview
    overviewToggle.setImage(UIImage(systemName: isOverview ? "location.north.fill" : "point.topleft.down.to.point.bottomright.curvepath"), for: .normal)
    overviewToggle.accessibilityLabel = isOverview ? "Return to navigation view" : "Show route overview"
    recenterButton.isHidden = state != .idle
  }

  @objc private func toggleOverview() {
    guard let camera = navigationMapView?.navigationCamera else { return }
    camera.update(cameraState: camera.currentCameraState == .overview ? .following : .overview)
  }

  @objc private func reportCondition() {
    onReportCondition?()
  }

  @objc private func followLocation() {
    navigationMapView?.navigationCamera.update(cameraState: .following)
  }

  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    let banner = navigationView.topBannerContainerView
    banner.layer.cornerRadius = 26
    banner.clipsToBounds = true
    configureTurnCardTaps()
    sizeExpandedDirections(banner)
    for constraint in navigationView.constraints where constraint.firstItem as? UIView === banner {
      switch constraint.firstAttribute {
      case .leading: constraint.constant = 12
      case .trailing: constraint.constant = -12
      case .top: constraint.constant = 8
      default: break
      }
    }
    let wayName = navigationView.wayNameView
    // Mapbox can rebuild its layout constraints when the size class changes.
    for constraint in navigationView.constraints where constraint.firstItem === wayName
      && constraint.firstAttribute == .bottom
      && constraint.secondItem === navigationView.bottomBannerContainerView {
      constraint.isActive = false
    }
    if wayNameBottom == nil {
      let bottom = wayName.bottomAnchor.constraint(equalTo: navigationView.bottomAnchor)
      bottom.constant = -bottomOcclusion
      bottom.isActive = true
      wayNameBottom = bottom
    }
    wayNameBottom?.constant = -bottomOcclusion
    if var padding = navigationMapView?.viewportPadding {
      // Reserve the road label's height plus clearance below the location arrow.
      padding.bottom = bottomOcclusion + wayName.bounds.height + 20
      navigationMapView?.viewportPadding = padding
    }
    // Keep required map credits above FreightIQ's floating panel.
    navigationMapView?.mapView.ornaments.options.logo.margins.y = bottomOcclusion + 8
    // Group the map credits on the left, clear of the driving controls.
    navigationMapView?.mapView.ornaments.options.attributionButton.position = .bottomLeading
    navigationMapView?.mapView.ornaments.options.attributionButton.margins = CGPoint(x: 96, y: bottomOcclusion + 8)
    navigationMapView?.mapView.ornaments.options.attributionButton.tintColor = .lightGray
  }
  override func dismiss(animated flag: Bool, completion: (() -> Void)? = nil) {
    completion?()
  }
}


// A rolling window preserves FreightIQ order. Native arrival never authorizes the
// next leg; only a successfully persisted FreightIQ Complete/Skip supplies a new window.
final class FreightIQNavigationView: ExpoView, NavigationViewControllerDelegate {
  let onState = EventDispatcher()
  private var request: FreightIQNavigationRequest?
  private var pendingRoutes: NavigationRoutes?
  private var selectedRoutes: NavigationRoutes?
  private var isStartingGuidance = false
  private var pendingSelection: (routes: NavigationRoutes, index: Int)?
  private var task: Task<Void, Never>?
  private var controller: NavigationViewController?
  private var dark = false
  private var guidanceId: String?
  private var arrivalProximity = NavigationArrivalProximity()
  private var reportedArrivalStopId: String?
  private var finishedHomeRequestId: String?
  private var lastProgressAt = Date.distantPast
  private var bottomInset: CGFloat = 180
  private var alertMilestones = NavigationAlertMilestones()
  private var alertStep = ""
  private var isRerouting = false
  private var rerouteFailed = false
  private var rerouteRecoveryID = UUID()
  private var rerouteRecovery: Task<Void, Never>?
  private var lastRawLocation: CLLocation?
  private let liveActivity = NavigationLiveActivity()
  private let notificationId = "com.freightiq.navigation.maneuver"
  private static var provider: MapboxNavigationProvider { FreightIQOfflineRoute.shared.provider }


  func configure(_ next: FreightIQNavigationRequest) {
    guard next.id != request?.id else { return }
    if next.stopId != request?.stopId { reportedArrivalStopId = nil }
    selectedRoutes = nil
    pendingSelection = nil
    request = next
    if window != nil { calculate(next) }
  }

  func setAppearance(_ value: Bool) {
    dark = value
    controller?.overrideUserInterfaceStyle = value ? .dark : .light
    controller?.styleManager?.applyStyle(type: value ? .night : .day)
  }

  func setBottomInset(_ value: Double) {
    bottomInset = CGFloat(max(0, value))
    (controller as? DeliveryNavigationController)?.bottomOcclusion = bottomInset
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    // Loading Mapbox's controller can synchronously trigger another window callback.
    // Reconcile the final window state when that single startup has finished.
    guard !isStartingGuidance else { return }
    if window == nil {
      stop()
    } else if controller == nil, let request {
      if !request.preview, let selectedRoutes {
        startGuidance(selectedRoutes, request)
      } else if !request.preview, pendingSelection != nil {
        resumeSelection(request)
      } else {
        calculate(request)
      }
    }
  }

  private func emit(_ state: String, _ request: FreightIQNavigationRequest, message: String = "", legs: [[String: Any]] = []) {
    onState(["state": state, "requestId": request.id, "stopId": request.stopId, "message": message, "legs": legs])
  }

  private func legEstimates(_ route: Route, _ request: FreightIQNavigationRequest, progress: RouteProgress? = nil) -> [[String: Any]] {
    let expectedLegs = request.hasRestriction ? 1 : request.stops.count
    guard route.legs.count == expectedLegs else { return [] }
    return route.legs.enumerated().map { index, leg in
      ["stopId": request.stops[index].id,
       "seconds": index == 0 ? (progress?.currentLegProgress.durationRemaining ?? leg.expectedTravelTime) : leg.expectedTravelTime,
       "meters": index == 0 ? (progress?.currentLegProgress.distanceRemaining ?? leg.distance) : leg.distance]
    }
  }

  private func reportRestriction(_ progress: RouteProgress, _ request: FreightIQNavigationRequest, location: CLLocation) {
    guard request.validRestriction else { return }
    let leg = progress.currentLegProgress
    let upcoming = leg.currentStepProgress.distanceRemaining <= 500 ? leg.upcomingStep?.shape : nil
    let turnsOntoSection = request.exclusionPoints.contains { point in
      guard let closest = upcoming?.closestCoordinate(to: point.coordinate) else { return false }
      return CLLocation(latitude: point.latitude, longitude: point.longitude).distance(
        from: CLLocation(latitude: closest.coordinate.latitude, longitude: closest.coordinate.longitude)
      ) <= 8
    }
    let nearSection = (0...30).contains(location.horizontalAccuracy) && request.restrictedRoad.contains { point in
      CLLocation(latitude: point.latitude, longitude: point.longitude).distance(from: location) <= 75
    }
    emit("restriction", request, message: turnsOntoSection ? "Upcoming road was flagged restricted" : nearSection ? "Flagged road section nearby" : "")
  }

  private func calculate(_ next: FreightIQNavigationRequest) {
    guard next.id != finishedHomeRequestId else { return }
    task?.cancel()
    rerouteRecoveryID = UUID()
    rerouteRecovery?.cancel()
    rerouteRecovery = nil
    pendingRoutes = nil
    liveActivity.end()
    isRerouting = false
    rerouteFailed = false
    clearTurnNotification()
    arrivalProximity = NavigationArrivalProximity()
    lastProgressAt = .distantPast
    alertMilestones = NavigationAlertMilestones()
    alertStep = ""
    guidanceId = nil
    if controller != nil { Self.provider.tripSession().setToIdle() }
    emit("loading", next)
    task = Task { @MainActor [weak self] in
      do {
        guard !next.stops.isEmpty, next.stops.count <= 24, next.stops.first?.id == next.stopId else {
          self?.emit("error", next, message: "Your route could not be opened. Return to your route and try again.")
          return
        }
        let restricted = next.validRestriction
        let destinations = restricted ? Array(next.stops.prefix(1)) : next.stops
        let coordinates = [CLLocationCoordinate2D(latitude: next.originLatitude, longitude: next.originLongitude)]
          + destinations.map { CLLocationCoordinate2D(latitude: $0.latitude, longitude: $0.longitude) }
        let options = NavigationRouteOptions(coordinates: coordinates, profileIdentifier: .automobileAvoidingTraffic)
        options.includesAlternativeRoutes = next.preview
        if restricted { options.excludedLocations = next.exclusionPoints.prefix(50).map(\.coordinate) }
        StopRestrictionSession.shared.update(destination: restricted ? coordinates.last : nil,
                                             points: options.excludedLocations)
        let provider = Self.provider
        let routes: NavigationRoutes
        do {
          routes = try await provider.routingProvider().calculateRoutes(options: options).value
        } catch {
          guard restricted, !Task.isCancelled else { throw error }
          // Restrictions advise the driver; a failed avoidance request must not prevent guidance.
          options.excludedLocations = []
          routes = try await provider.routingProvider().calculateRoutes(options: options).value
        }
        guard !Task.isCancelled, let self, self.window != nil, self.request?.id == next.id else { return }
        if next.preview {
          let candidates = [routes.mainRoute.route] + routes.alternativeRoutes.map(\.route)
          let ordered = candidates.enumerated().sorted { left, right in
            guard restricted else { return left.offset < right.offset }
            let road = LineString(next.restrictedRoad.map(\.coordinate))
            let a = StopRestrictionSession.warning(for: left.element, road: road, exclusionPoints: next.exclusionPoints.map(\.coordinate)).isEmpty
            let b = StopRestrictionSession.warning(for: right.element, road: road, exclusionPoints: next.exclusionPoints.map(\.coordinate)).isEmpty
            return a == b ? left.offset < right.offset : a
          }
          let choices: [[String: Any]] = ordered.compactMap { index, route in
            guard let coordinates = route.shape?.coordinates, coordinates.count > 1 else { return nil }
            return ["index": index, "seconds": route.expectedTravelTime, "meters": route.distance,
                    "coordinates": coordinates.map { ["latitude": $0.latitude, "longitude": $0.longitude] },
                    "steps": route.legs.enumerated().flatMap { legIndex, leg in
                      leg.steps.map { step -> [String: Any] in
                        ["instruction": step.instructions, "roadName": (step.names ?? []).joined(separator: " / "),
                         "roadReference": (step.codes ?? []).joined(separator: " / "),
                         "meters": step.distance, "legIndex": legIndex]
                      }
                    }]
          }
          guard !choices.isEmpty else {
            self.emit("error", next, message: "No directions were found. Check your connection and try again.")
            return
          }
          self.pendingRoutes = routes
          self.onState(["state": "preview", "requestId": next.id, "stopId": next.stopId, "choices": choices])
        } else {
          self.startGuidance(routes, next)
        }
      } catch {
        guard !Task.isCancelled, let self, self.request?.id == next.id else { return }
        self.emit("error", next, message: "Could not calculate directions. Your route is still saved. Check your connection and try again.")
      }
    }
  }

  func selectRoute(_ choice: String) {
    guard let next = request, let routes = pendingRoutes,
          choice.hasPrefix(next.id + "|"),
          let index = Int(choice.dropFirst(next.id.count + 1)), index >= 0 else { return }
    // The selection survives temporary removal of this view from its window.
    request?.preview = false
    pendingSelection = (routes, index)
    pendingRoutes = nil
    resumeSelection(next)
  }

  private func resumeSelection(_ next: FreightIQNavigationRequest) {
    guard let selection = pendingSelection else { return }
    task?.cancel()
    task = Task { @MainActor [weak self] in
      let selected = selection.index == 0 ? selection.routes : await selection.routes.selectingAlternativeRoute(at: selection.index - 1)
      guard !Task.isCancelled, let self, self.window != nil, self.request?.id == next.id else { return }
      guard let selected else {
        self.emit("error", next, message: "Could not open the selected route. Try again.")
        return
      }
      self.startGuidance(selected, next)
    }
  }

  private func startGuidance(_ routes: NavigationRoutes, _ next: FreightIQNavigationRequest) {
    guard !isStartingGuidance else { return }
    isStartingGuidance = true
    defer {
      isStartingGuidance = false
      if window == nil { stop() }
    }
    if request?.id == next.id { request?.preview = false }
    selectedRoutes = routes
    pendingSelection = nil
    isRerouting = false
    rerouteFailed = false
    let provider = Self.provider
    if self.controller != nil {
      (self.controller as? DeliveryNavigationController)?.stepStops = next.stops
      provider.tripSession().startActiveGuidance(with: routes, startLegIndex: 0)
      self.guidanceId = next.id
      self.liveActivity.start()
      self.emit("started", next, legs: self.legEstimates(routes.mainRoute.route, next))
      return
    }
    let navigation = DeliveryNavigationController(navigationRoutes: routes, navigationOptions: NavigationOptions(
      mapboxNavigation: provider.mapboxNavigation,
      voiceController: provider.routeVoiceController,
      eventsManager: provider.eventsManager(),
      styles: [DayStyle(), NightStyle()],
      predictiveCacheManager: provider.predictiveCacheManager
    ))
    navigation.delegate = self
    navigation.verifiedSpeedLimits = next.speedLimits
    navigation.stepStops = next.stops
    navigation.sendsNotifications = false
    navigation.bottomOcclusion = self.bottomInset
    navigation.onReportCondition = { [weak self] in
      guard let self, let request = self.request, request.id == self.guidanceId else { return }
      self.emit("reportCondition", request)
    }
    navigation.stepsProgress = { [weak self] in
      guard self?.guidanceId != nil else { return nil }
      return Self.provider.mapboxNavigation.navigation().currentRouteProgress?.routeProgress
    }
    navigation.showsReportFeedback = false
    navigation.navigationView.bottomBannerContainerView.isHidden = true
    navigation.automaticallyAdjustsStyleForTimeOfDay = false
    navigation.overrideUserInterfaceStyle = self.dark ? .dark : .light
    navigation.styleManager?.applyStyle(type: self.dark ? .night : .day)
    guard let parent = self.reactViewController() else {
      self.emit("error", next, message: "Navigation could not open. Return to your route and try again.")
      return
    }
    parent.addChild(navigation)
    self.addSubview(navigation.view)
    navigation.view.frame = self.bounds
    navigation.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    // Center on the route origin while the navigation camera waits for its first location update.
    navigation.navigationMapView?.mapView.mapboxMap.setCamera(to: CameraOptions(center: CLLocationCoordinate2D(latitude: next.originLatitude, longitude: next.originLongitude), zoom: 15))
    navigation.didMove(toParent: parent)
    self.controller = navigation
    self.guidanceId = next.id
    self.liveActivity.start()
    self.emit("started", next, legs: self.legEstimates(routes.mainRoute.route, next))
  }

  private func stop() {
    rerouteRecoveryID = UUID()
    rerouteRecovery?.cancel()
    rerouteRecovery = nil
    isRerouting = false
    pendingRoutes = nil
    liveActivity.end()
    if request?.hasRestriction == true { StopRestrictionSession.shared.update(destination: nil) }
    clearTurnNotification()
    task?.cancel()
    task = nil
    guidanceId = nil
    if let controller {
      controller.delegate = nil
      controller.willMove(toParent: nil)
      controller.view.removeFromSuperview()
      controller.removeFromParent()
      self.controller = nil
      Self.provider.tripSession().setToIdle()
    }
  }

  func navigationViewController(
    _ navigationViewController: NavigationViewController,
    waypointCircleLayerWithIdentifier identifier: String,
    sourceIdentifier: String
  ) -> CircleLayer? {
    var layer = CircleLayer(id: identifier, source: sourceIdentifier)
    let opacity = Exp(.switchCase) {
      Exp(.any) { Exp(.get) { "waypointCompleted" } }
      0
      1
    }
    layer.circleColor = .constant(StyleColor(UIColor(red: 0.24, green: 0.72, blue: 0.25, alpha: 1)))
    layer.circleRadius = .constant(7)
    layer.circleStrokeColor = .constant(StyleColor(.white))
    layer.circleStrokeWidth = .constant(2)
    layer.circleOpacity = .expression(opacity)
    layer.circleStrokeOpacity = .expression(opacity)
    layer.circleEmissiveStrength = .constant(1)
    return layer
  }

  func navigationViewController(_ navigationViewController: NavigationViewController, didArriveAt waypoint: Waypoint) {
    guard let request, request.id == guidanceId else { return }
    reportArrival("arrived", request)
  }

  private func reportArrival(_ state: String, _ request: FreightIQNavigationRequest) {
    guard !request.preview, reportedArrivalStopId != request.stopId else { return }
    reportedArrivalStopId = request.stopId
    clearTurnNotification()
    liveActivity.end()
    if request.homeBase, request.stopId == "direct:home-base", request.stops.count == 1,
       request.stops.first?.id == request.stopId {
      // Detach outside the arrival callback unless another trip has taken over.
      DispatchQueue.main.async { [weak self] in
        guard let self, self.guidanceId == request.id, self.request?.id == request.id else { return }
        self.finishedHomeRequestId = request.id
        self.stop()
        self.request = nil
        self.selectedRoutes = nil
        self.emit(state, request)
      }
      return
    }
    emit(state, request)
  }

  func navigationViewController(_ navigationViewController: NavigationViewController, didUpdate progress: RouteProgress, with location: CLLocation, rawLocation: CLLocation) {
    guard let request, request.id == guidanceId else { return }
    selectedRoutes = progress.navigationRoutes
    lastRawLocation = rawLocation
    if rawLocation.horizontalAccuracy >= 0, rawLocation.horizontalAccuracy <= 100,
       (0...15).contains(-rawLocation.timestamp.timeIntervalSinceNow) {
      self.request?.originLatitude = rawLocation.coordinate.latitude
      self.request?.originLongitude = rawLocation.coordinate.longitude
    }
    let now = Date()
    if reportedArrivalStopId != request.stopId {
      let destination = CLLocation(latitude: request.latitude, longitude: request.longitude)
      if arrivalProximity.qualifies(rawLocation, destination: destination, now: now) {
        reportArrival("arrivedNearby", request)
      }
    }
    guard now.timeIntervalSince(lastProgressAt) >= 5 else { return }
    lastProgressAt = now
    if reportedArrivalStopId == request.stopId {
      if !request.homeBase, UIApplication.shared.applicationState == .active {
        reportRestriction(progress, request, location: rawLocation)
      }
      return
    }
    if !isRerouting, !rerouteFailed { updateLiveActivity(progress) }
    updateTurnNotification(progress)
    guard UIApplication.shared.applicationState == .active else { return }
    reportRestriction(progress, request, location: rawLocation)
    emit("progress", request, legs: legEstimates(progress.route, request, progress: progress))
  }

  func navigationViewController(_ navigationViewController: NavigationViewController, willRerouteFrom location: CLLocation?) {
    guard navigationViewController === controller, let request, request.id == guidanceId,
          reportedArrivalStopId != request.stopId else { return }
    if !isRerouting { emit("costReroute", request) }
    isRerouting = true
    clearTurnNotification()
    liveActivity.update(.init(instruction: "Rerouting…", arrow: "location.fill", distance: "", eta: nil))
  }

  func navigationViewController(_ navigationViewController: NavigationViewController, didRerouteAlong route: Route) {
    guard navigationViewController === controller else { return }
    isRerouting = false
    rerouteFailed = false
    rerouteRecoveryID = UUID()
    rerouteRecovery?.cancel()
    rerouteRecovery = nil
    lastProgressAt = .distantPast
  }

  func navigationViewController(_ navigationViewController: NavigationViewController, didFailToRerouteWith error: Error) {
    guard navigationViewController === controller, let request, request.id == guidanceId else { return }
    // A failed attempt is terminal, even if no restricted road is involved.
    isRerouting = false
    rerouteFailed = true
    lastProgressAt = .distantPast
    clearTurnNotification()
    liveActivity.update(.init(instruction: "Unable to update route", arrow: "location.fill", distance: "", eta: nil))
    guard rerouteRecovery == nil, let location = lastRawLocation,
          (0...15).contains(-location.timestamp.timeIntervalSinceNow),
          location.horizontalAccuracy >= 0, location.horizontalAccuracy <= 100 else { return }
    // Native legs advance only after FreightIQ Complete/Skip supplies a new request.
    // Preserve every remaining stop on ordinary routes; restricted requests cover one leg.
    let stops = request.validRestriction ? Array(request.stops.prefix(1)) : request.stops
    guard !stops.isEmpty else { return }
    liveActivity.update(.init(instruction: "Recalculating route…", arrow: "location.fill", distance: "", eta: nil))
    let recoveryID = UUID()
    rerouteRecoveryID = recoveryID
    rerouteRecovery = Task { @MainActor [weak self] in
      defer { if self?.rerouteRecoveryID == recoveryID { self?.rerouteRecovery = nil } }
      let coordinates = [location.coordinate] + stops.map {
        CLLocationCoordinate2D(latitude: $0.latitude, longitude: $0.longitude)
      }
      let options = NavigationRouteOptions(coordinates: coordinates, profileIdentifier: .automobileAvoidingTraffic)
      options.includesAlternativeRoutes = false
      do {
        let routes = try await Self.provider.routingProvider().calculateRoutes(options: options).value
        guard !Task.isCancelled, let self, self.window != nil,
              self.request?.id == request.id, self.guidanceId == request.id,
              self.rerouteRecoveryID == recoveryID else { return }
        self.emit("costRecovery", request)
        self.startGuidance(routes, request)
      } catch {
        guard !Task.isCancelled, let self, self.request?.id == request.id else { return }
        self.liveActivity.update(.init(instruction: "Unable to update route", arrow: "location.slash", distance: "", eta: nil))
        // Leave Mapbox's normal off-route recovery active for subsequent location updates.
      }
    }
  }

  private var lastFeedbackRequest = 0
  private var feedbackOpen = false

  func reportMapIssue(_ value: Int) {
    guard value > lastFeedbackRequest else { return }
    lastFeedbackRequest = value
    guard !feedbackOpen, guidanceId != nil,
          let map = controller?.navigationMapView?.mapView,
          let presenter = reactViewController(), presenter.presentedViewController == nil else { return }
    feedbackOpen = true
    let capturedRequest = guidanceId
    // Render only Mapbox content, excluding the React route/Intel cards above it.
    guard let image = try? map.snapshot() else {
      feedbackOpen = false
      let notice = UIAlertController(title: "Feedback unavailable", message: "Unable to capture the navigation map. Please try again.", preferredStyle: .alert)
      notice.addAction(UIAlertAction(title: "OK", style: .default))
      presenter.present(notice, animated: true)
      return
    }
    Task { @MainActor [weak self, weak presenter] in
      guard let self else { return }
      let manager = Self.provider.eventsManager()
      guard let feedback = await manager.createFeedback(screenshotOption: .custom(image)),
            let presenter, self.window != nil, self.guidanceId == capturedRequest else {
        self.feedbackOpen = false
        if let presenter, self.window != nil, self.guidanceId == capturedRequest {
          let notice = UIAlertController(title: "Feedback unavailable", message: "Mapbox could not prepare the report. Please try again with an active navigation session.", preferredStyle: .alert)
          notice.addAction(UIAlertAction(title: "OK", style: .default))
          presenter.present(notice, animated: true)
        }
        return
      }
      let categories: [(String, ActiveNavigationFeedbackType)] = [
        ("Missing Speed Limit", .missingSpeedLimit), ("Wrong Speed Limit", .wrongSpeedLimit),
        ("Other Map / Navigation Issue", .other)
      ]
      let menu = UIAlertController(title: "Report a Map Issue", message: "Send map feedback to Mapbox, separate from FreightIQ reports.", preferredStyle: .alert)
      for (title, type) in categories {
        menu.addAction(UIAlertAction(title: title, style: .default) { [weak self, weak presenter] _ in
          guard let self, let presenter else { return }
          let form = UIAlertController(title: title,
            message: "Shares the captured navigation map, location and navigation context with Mapbox. Notes are optional. Map corrections are reviewed by Mapbox.", preferredStyle: .alert)
          form.addTextField { $0.placeholder = "Optional details / posted speed limit" }
          form.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in self.feedbackOpen = false })
          form.addAction(UIAlertAction(title: "Send to Mapbox", style: .default) { [weak self, weak form, weak presenter] _ in
            let notes = form?.textFields?.first?.text.map { String($0.prefix(2000)) }
            Task { @MainActor in
              let result = await manager.sendActiveNavigationFeedback(feedback, type: type, description: notes, source: .user)
              self?.feedbackOpen = false
              guard let presenter, presenter.view.window != nil else { return }
              let notice = UIAlertController(title: result == nil ? "Feedback unavailable" : "Feedback submitted",
                message: result == nil ? "Mapbox could not accept this report. Please try again when connected." : "Handed to Mapbox for processing. A map correction is not immediate or guaranteed.", preferredStyle: .alert)
              notice.addAction(UIAlertAction(title: "OK", style: .default))
              presenter.present(notice, animated: true)
            }
          })
          presenter.present(form, animated: true)
        })
      }
      menu.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in self.feedbackOpen = false })
      presenter.present(menu, animated: true)
    }
  }

  func navigationViewController(_ navigationViewController: NavigationViewController,
                                roadNameAt location: CLLocation) -> String? {
    let navigation = Self.provider.mapboxNavigation.navigation()
    if let road = navigation.currentLocationMatching?.roadName?.text.trimmingCharacters(in: .whitespacesAndNewlines),
       !road.isEmpty {
      return abbreviatedRoadText(road)
    }

    // Some roads only have a reference on the route step. Use the current
    // step near the driver's location, never the road at the next turn.
    guard !isRerouting,
          let step = navigation.currentRouteProgress?.routeProgress.currentLegProgress.currentStep,
          step.maneuverType != .arrive,
          let point = step.shape?.closestCoordinate(to: location.coordinate),
          CLLocation(latitude: point.coordinate.latitude, longitude: point.coordinate.longitude).distance(from: location) <= 15,
          let road = navigationRoadTitle(names: step.names, codes: step.codes, destinationCodes: nil)
    else { return nil }
    return abbreviatedRoadText(road)
  }

  func label(_ label: InstructionLabel, willPresent instruction: VisualInstruction,
             as presented: NSAttributedString) -> NSAttributedString? {
    // Only customize the live primary banner, not lane guidance or the steps list.
    guard let banner = label.superview as? InstructionsBannerView,
          label === banner.primaryLabel,
          let progress = Self.provider.mapboxNavigation.navigation().currentRouteProgress?.routeProgress,
          let step = progress.currentLegProgress.upcomingStep,
          step.maneuverType != .arrive else { return nil }
    let ownRoad = navigationRoadTitle(names: step.names ?? step.exitNames, codes: step.codes,
                                      destinationCodes: step.destinationCodes)
    let following = progress.currentLegProgress.followOnStep
    let followingRoad = following.flatMap {
      navigationRoadTitle(names: $0.names ?? $0.exitNames, codes: $0.codes,
                          destinationCodes: $0.destinationCodes)
    }
    guard let road = navigationConnectorTitle(road: ownRoad, meters: step.distance,
      followingRoad: followingRoad, isConnectorTurn: step.maneuverType == .turn,
      followingIsArrival: following?.maneuverType == .arrive) else { return nil }
    // Do not repeat the SDK primary text: it can contain both a road name and its shield.
    var details = (step.destinations ?? []).filter {
      !navigationRoadKey($0).isEmpty && navigationRoadKey($0) != navigationRoadKey(road)
    }
    if let exits = step.exitCodes, !exits.isEmpty { details.insert("Exit " + exits.joined(separator: " / "), at: 0) }
    let detail = details.joined(separator: " · ")
    // Mapbox sets one primary line when it has a separate secondary label.
    // Do not override that layout or duplicate its secondary instruction.
    let showDetail = !detail.isEmpty && label.numberOfLines > 1
    var attributes = presented.length > 0 ? presented.attributes(at: 0, effectiveRange: nil) : [:]
    attributes[.font] = label.font ?? UIFont.boldSystemFont(ofSize: 30)
    let result = NSMutableAttributedString(string: abbreviatedRoadText(road), attributes: attributes)
    if showDetail {
      attributes[.font] = UIFont.systemFont(ofSize: 17)
      result.append(NSAttributedString(string: "\n" + detail, attributes: attributes))
    }
    return result
  }

  private func updateLiveActivity(_ progress: RouteProgress) {
    let leg = progress.currentLegProgress
    guard let instruction = leg.currentStep.instructionsDisplayedAlongStep?.last else { return }
    let primary = instruction.primaryInstruction
    let arrow: String
    switch primary.maneuverDirection?.rawValue {
    case "left", "sharp left": arrow = "arrow.turn.up.left"
    case "right", "sharp right": arrow = "arrow.turn.up.right"
    case "slight left": arrow = "arrow.up.left"
    case "slight right": arrow = "arrow.up.right"
    case "uturn": arrow = "arrow.uturn.left"
    default: arrow = "arrow.up"
    }
    let meters = leg.currentStepProgress.distanceRemaining
    guard meters.isFinite, meters >= 0 else { return }
    let distance = meters < 160.934
      ? "\(Int((meters * 3.28084 / 10).rounded()) * 10) ft"
      : String(format: "%.1f mi", meters / 1609.344)
    let seconds = leg.durationRemaining
    let eta = seconds.isFinite && seconds >= 0 ? Date().addingTimeInterval(seconds) : nil
    let minutes = seconds.isFinite && seconds >= 0 ? max(1, Int(ceil(seconds / 60))) : nil
    let remainingTime = minutes.map { $0 < 60 ? "\($0) min" : "\($0 / 60)h \($0 % 60)m" }
    let remainingDistance = leg.distanceRemaining.isFinite && leg.distanceRemaining >= 0
      ? String(format: "%.1f mi", leg.distanceRemaining / 1609.344) : nil
    liveActivity.update(.init(
      instruction: abbreviatedRoadText(primary.text ?? "Continue"),
      arrow: arrow, distance: distance, eta: eta, remainingTime: remainingTime, remainingDistance: remainingDistance
    ))
  }

  private func clearTurnNotification() {
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: [notificationId])
    center.removeDeliveredNotifications(withIdentifiers: [notificationId])
  }

  private func updateTurnNotification(_ progress: RouteProgress) {
    guard !isRerouting, !rerouteFailed else { clearTurnNotification(); return }
    guard UIApplication.shared.applicationState == .background else {
      clearTurnNotification()
      return
    }
    let leg = progress.currentLegProgress
    guard !leg.userHasArrivedAtWaypoint,
      let instruction = leg.currentStep.instructionsDisplayedAlongStep?.last else {
      clearTurnNotification()
      return
    }
    let meters = leg.currentStepProgress.distanceRemaining
    let key = "\(progress.legIndex):\(leg.stepIndex):\(leg.upcomingStep?.maneuverLocation.latitude ?? 0):\(leg.upcomingStep?.maneuverLocation.longitude ?? 0)"
    if key != alertStep {
      clearTurnNotification()
      alertStep = key
    }
    guard alertMilestones.shouldSend(step: key, meters: meters, now: Date().timeIntervalSince1970) else { return }
    let primary = instruction.primaryInstruction
    let direction = primary.maneuverDirection?.rawValue ?? "straight"
    var words: String
    switch direction {
    case "right": words = "Turn right"
    case "left": words = "Turn left"
    case "slight right": words = "Keep right"
    case "slight left": words = "Keep left"
    case "sharp right": words = "Sharp right"
    case "sharp left": words = "Sharp left"
    case "uturn": words = "U-turn"
    default: words = "Continue"
    }
    switch primary.maneuverType {
    case .arrive: words = "Arrive"
    case .takeOffRamp: words = direction.contains("left") ? "Exit left" : "Exit right"
    case .merge: words = "Merge"
    case .takeRoundabout, .turnAtRoundabout, .takeRotary: words = "At the roundabout"
    case .exitRotary, .exitRoundabout: words = "Exit the roundabout"
    default: break
    }
    let distance = meters >= 160.9344
      ? String(format: "%.1f mi", meters / 1609.344)
      : "\(max(0, Int((meters / 0.3048 / 50).rounded()) * 50)) ft"
    let content = UNMutableNotificationContent()
    content.title = "\(words) · \(distance)"
    content.body = abbreviatedRoadText(primary.text ?? leg.upcomingStep?.instructions ?? "Upcoming maneuver")
    let arrow = ManeuverView()
    arrow.frame = CGRect(x: 10, y: 10, width: 52, height: 52)
    arrow.visualInstruction = primary
    arrow.drivingSide = instruction.drivingSide
    arrow.primaryColor = .white
    arrow.secondaryColor = .lightGray
    arrow.layer.displayIfNeeded()
    let png = UIGraphicsImageRenderer(size: CGSize(width: 72, height: 72)).pngData { context in
      UIColor.black.setFill()
      context.fill(CGRect(x: 0, y: 0, width: 72, height: 72))
      context.cgContext.translateBy(x: 10, y: 10)
      arrow.layer.render(in: context.cgContext)
    }
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("freightiq-turn.png")
    if (try? png.write(to: url)) != nil,
      let attachment = try? UNNotificationAttachment(identifier: "turn", url: url) {
      content.attachments = [attachment]
    }
    clearTurnNotification()
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: notificationId, content: content, trigger: nil))
  }

  func navigationViewControllerDidDismiss(_ navigationViewController: NavigationViewController, byCanceling canceled: Bool) {
    guard canceled else { return }
    if let request { emit("closed", request) }
    stop()
  }
}

// All state changes run on the main queue. The same tile store serves downloads,
// the on-device router and the navigation map.
private final class OfflineRouteException: GenericException<String>, @unchecked Sendable {
  override var reason: String { param }
}

private final class FreightIQOfflineRoute {
  static let shared = FreightIQOfflineRoute()
  let provider: MapboxNavigationProvider
  private let store: TileStore
  private let manager = OfflineManager()
  private let styles: [StyleURI] = [.light, .dark]
  private let defaults = UserDefaults.standard
  private let readyKey = "FreightIQOfflineRoute.ready.v1"
  private let pendingKey = "FreightIQOfflineRoute.pending.v1"
  private var cancelDownload: (() -> Void)?
  private var cancelled = false
  private var removing = false

  private init() {
    let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    let directory = support.appendingPathComponent("FreightIQNavigationTiles", isDirectory: true)
    let configuration: TileStoreConfiguration
    do {
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
      configuration = .custom(directory)
    } catch {
      configuration = .default
    }
    store = configuration.navigatorLocation.tileStore
    MapboxMapsOptions.tileStore = store
    var routingConfig = RoutingConfig(datasetProfileIdentifier: .automobileAvoidingTraffic)
    routingConfig.rerouteConfig.urlOptionsCustomization = .init(StopRestrictionSession.shared.rerouteURL)
    routingConfig.fasterRouteDetectionConfig = nil
    routingConfig.alternativeRoutesDetectionConfig = nil
    let coreConfig = CoreConfig(
      routingConfig: routingConfig,
      locationSource: .custom(FreightIQNavigationLocationInput.make()),
      multilegAdvancing: .manually { _ in false },
      tilestoreConfig: configuration
    )
    provider = MapboxNavigationProvider(coreConfig: coreConfig)
    if let pending = defaults.string(forKey: pendingKey) {
      if pending != saved?.id { store.removeTileRegion(forId: pending) }
      defaults.removeObject(forKey: pendingKey)
    }
  }

  private var saved: (id: String, bounds: [Double])? {
    guard let record = defaults.dictionary(forKey: readyKey),
          let id = record["id"] as? String, let bounds = record["bounds"] as? [Double]
    else { return nil }
    return (id, bounds)
  }

  func coverage(_ promise: Promise) {
    guard let saved else { promise.resolve(nil); return }
    store.tileRegion(forId: saved.id) { result in
      guard let region = try? result.get(), region.requiredResourceCount > 0,
            region.completedResourceCount == region.requiredResourceCount
      else { promise.resolve(nil); return }
      self.checkStyles { complete in
        let record = self.defaults.dictionary(forKey: self.readyKey)
        let coverage: Any
        if let geometryJSON = record?["geometryJSON"] as? String {
          coverage = ["bounds": saved.bounds, "geometryJSON": geometryJSON]
        } else { coverage = saved.bounds }
        promise.resolve(complete && self.saved?.id == saved.id ? coverage : nil)
      }
    }
  }

  private func checkStyles(_ completion: @escaping (Bool) -> Void) {
    manager.allStylePacks { result in
      let packs = (try? result.get()) ?? []
      let completeStyles = Set(packs.filter {
        $0.requiredResourceCount > 0 && $0.completedResourceCount == $0.requiredResourceCount
      }.map(\.styleURI))
      DispatchQueue.main.async {
        completion(self.styles.allSatisfy { completeStyles.contains($0.rawValue) })
      }
    }
  }

  func download(_ bounds: [Double], geometryJSON: String? = nil, promise: Promise, progress: @escaping (Double) -> Void) {
    guard cancelDownload == nil, !removing else { promise.reject(OfflineRouteException("Wait for the current offline action to finish.")); return }
    guard bounds.count == 4, bounds.allSatisfy(\.isFinite),
          (-180...180).contains(bounds[0]), (-180...180).contains(bounds[2]),
          (-85...85).contains(bounds[1]), (-85...85).contains(bounds[3]),
          bounds[0] < bounds[2], bounds[1] < bounds[3]
    else { promise.reject(OfflineRouteException("Could not prepare offline coverage for this route.")); return }
    let (west, south, east, north) = (bounds[0], bounds[1], bounds[2], bounds[3])
    let ring = [(west, south), (east, south), (east, north), (west, north), (west, south)]
      .map { CLLocationCoordinate2D(latitude: $0.1, longitude: $0.0) }
    let geometry: Turf.Geometry
    if let geometryJSON {
      guard let data = geometryJSON.data(using: .utf8), let decoded = try? JSONDecoder().decode(Turf.Geometry.self, from: data) else {
        promise.reject(OfflineRouteException("Could not prepare offline road coverage.")); return
      }
      switch decoded {
      case .polygon, .multiPolygon: geometry = decoded
      default: promise.reject(OfflineRouteException("Could not prepare offline road coverage.")); return
      }
    } else { geometry = Polygon([ring]).geometry }
    let mapDescriptors = styles.map { style in
      manager.createTilesetDescriptor(for: TilesetDescriptorOptions(
        styleURI: style, zoomRange: 6...14, tilesets: nil,
        stylePackOptions: nil
      ))
    }
    guard let options = TileRegionLoadOptions(
      geometry: geometry,
      descriptors: [provider.getLatestNavigationTilesetDescriptor()] + mapDescriptors,
      metadata: nil, acceptExpired: false, networkRestriction: .none
    ) else { promise.reject(OfflineRouteException("Could not prepare offline coverage for this route.")); return }

    guard let styleOptions = StylePackLoadOptions(glyphsRasterizationMode: .ideographsRasterizedLocally) else {
      promise.reject(OfflineRouteException("Could not prepare offline map resources.")); return
    }
    let id = "freightiq-route-" + UUID().uuidString
    cancelled = false
    defaults.set(id, forKey: pendingKey)
    // Finish both styles explicitly before declaring the map and road data ready.
    // Descriptor resolution alone must not be the readiness signal.
    var downloads: [Cancelable] = []
    cancelDownload = { downloads.forEach { $0.cancel() } }
    let group = DispatchGroup()
    var styleFailed = false
    for style in styles {
      group.enter()
      let download = manager.loadStylePack(for: style,
        loadOptions: styleOptions,
        progress: { _ in }, completion: { result in
          DispatchQueue.main.async {
            if case .failure = result { styleFailed = true }
            group.leave()
          }
        })
      downloads.append(download)
    }
    group.notify(queue: .main) {
      guard !self.cancelled, !styleFailed else {
        self.defaults.set("map-resources", forKey: "FreightIQOfflineRoute.lastFailure")
        self.finishDownload(id, bounds: bounds, geometryJSON: geometryJSON, ready: false, promise: promise,
          message: self.cancelled ? "Offline download cancelled." : "Offline map resources could not be downloaded. Check your connection and try again.")
        return
      }
      progress(0.1)
      let operation = self.store.loadTileRegion(forId: id, loadOptions: options, progress: { state in
        guard state.requiredResourceCount > 0 else { return }
        let fraction = Double(state.completedResourceCount) / Double(state.requiredResourceCount)
        DispatchQueue.main.async {
          if self.defaults.string(forKey: self.pendingKey) == id { progress(0.1 + 0.9 * fraction) }
        }
      }, completion: { result in
        DispatchQueue.main.async {
          switch result {
          case .failure(let error):
            let message: String
            switch error as? MapboxMaps.TileRegionError {
            case .diskFull?: message = "Not enough storage for this offline route. Free up space and try again."
            case .tileCountExceeded?: message = "This offline area exceeds the map provider’s download limit. Try a smaller route."
            case .canceled?: message = "Offline download cancelled."
            default: message = "Offline road data could not be downloaded. Check your connection and try again."
            }
            self.defaults.set(message, forKey: "FreightIQOfflineRoute.lastFailure")
            self.finishDownload(id, bounds: bounds, geometryJSON: geometryJSON, ready: false, promise: promise, message: message)
          case .success(let region):
            guard region.requiredResourceCount > 0,
                  region.completedResourceCount == region.requiredResourceCount else {
              self.finishDownload(id, bounds: bounds, geometryJSON: geometryJSON, ready: false, promise: promise,
                message: "Offline road data is incomplete. Please try the download again.")
              return
            }
            self.checkStyles { ready in
              self.finishDownload(id, bounds: bounds, geometryJSON: geometryJSON, ready: ready, promise: promise,
                message: "Offline map resources could not be verified. Please try again.")
            }
          }
        }
      })
      downloads.append(operation)
    }
  }

  private func finishDownload(_ id: String, bounds: [Double], geometryJSON: String? = nil, ready: Bool, promise: Promise,
                              message: String = "Offline download did not finish. Please try again.") {
    guard defaults.string(forKey: pendingKey) == id else { return }
    defer { cancelDownload = nil; defaults.removeObject(forKey: pendingKey) }
    guard ready, !cancelled, defaults.string(forKey: pendingKey) == id else {
      store.removeTileRegion(forId: id)
      promise.reject(OfflineRouteException(cancelled ? "Offline download cancelled." : message))
      return
    }
    defaults.removeObject(forKey: "FreightIQOfflineRoute.lastFailure")
    let previous = saved?.id
    var record: [String: Any] = ["id": id, "bounds": bounds]
    if let geometryJSON { record["geometryJSON"] = geometryJSON }
    defaults.set(record, forKey: readyKey)
    if let previous { store.removeTileRegion(forId: previous) }
    promise.resolve(nil)
  }

  func cancel() {
    guard let cancelDownload else { return }
    cancelled = true
    cancelDownload()
  }

  func remove(_ promise: Promise) {
    guard cancelDownload == nil, !removing else { promise.reject(OfflineRouteException("Wait for the current offline action to finish.")); return }
    guard let saved else { promise.resolve(nil); return }
    removing = true
    store.removeRegion(forId: saved.id) { result in
      DispatchQueue.main.async {
        self.removing = false
        switch result {
        case .success:
          self.defaults.removeObject(forKey: self.readyKey)
          promise.resolve(nil)
        case .failure:
          promise.reject(OfflineRouteException("Could not remove the offline download."))
        }
      }
    }
  }
}

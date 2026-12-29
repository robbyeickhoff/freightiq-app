package expo.modules.freightiqnavigation

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.res.Configuration
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.view.MotionEvent
import android.view.ViewConfiguration
import com.mapbox.maps.ImageHolder
import com.mapbox.maps.plugin.LocationPuck2D
import com.mapbox.maps.plugin.PuckBearing
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.Icon
import android.widget.Button
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import com.mapbox.maps.EdgeInsets
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.ScrollView
import com.mapbox.api.directions.v5.models.RouteOptions
import com.mapbox.api.directions.v5.models.LegStep
import com.mapbox.api.directions.v5.models.StepManeuver
import com.mapbox.geojson.Point
import com.mapbox.geojson.LineString
import com.mapbox.turf.TurfMeasurement
import com.mapbox.turf.TurfMisc
import com.mapbox.navigation.core.reroute.RerouteOptionsAdapter
import com.mapbox.navigation.core.reroute.RerouteController
import com.mapbox.navigation.core.reroute.RerouteState
import com.mapbox.maps.CameraOptions
import com.mapbox.maps.MapView
import com.mapbox.maps.Style
import com.mapbox.maps.plugin.annotation.annotations
import com.mapbox.maps.plugin.annotation.generated.CircleAnnotationOptions
import com.mapbox.maps.plugin.annotation.generated.createCircleAnnotationManager
import com.mapbox.maps.plugin.annotation.generated.PolylineAnnotationOptions
import com.mapbox.maps.plugin.annotation.generated.createPolylineAnnotationManager
import com.mapbox.navigation.base.route.NavigationRoute
import com.mapbox.navigation.base.route.NavigationRouterCallback
import com.mapbox.navigation.base.route.RouterFailure
import com.mapbox.navigation.core.trip.session.RouteProgressObserver
import com.mapbox.common.location.Location
import com.mapbox.maps.plugin.locationcomponent.location
import com.mapbox.navigation.base.trip.model.RouteLegProgress
import com.mapbox.navigation.base.trip.model.RouteProgress
import com.mapbox.navigation.base.trip.model.RouteProgressState
import com.mapbox.navigation.core.arrival.ArrivalController
import com.mapbox.navigation.core.arrival.ArrivalObserver
import com.mapbox.navigation.core.directions.session.RoutesObserver
import com.mapbox.navigation.core.trip.session.LocationMatcherResult
import com.mapbox.navigation.base.speed.model.SpeedUnit
import com.mapbox.navigation.core.trip.session.LocationObserver
import com.mapbox.navigation.ui.maps.location.NavigationLocationProvider
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

// Screen text only; never feed abbreviations back to Mapbox routing or voice.
private val displayedRoadTypes = mapOf(
  "avenue" to "Ave",
  "boulevard" to "Blvd",
  "circle" to "Cir",
  "court" to "Ct",
  "crescent" to "Cres",
  "drive" to "Dr",
  "expressway" to "Expy",
  "freeway" to "Fwy",
  "highway" to "Hwy",
  "lane" to "Ln",
  "parkway" to "Pkwy",
  "place" to "Pl",
  "road" to "Rd",
  "square" to "Sq",
  "street" to "St",
  "terrace" to "Ter",
  "trail" to "Trl",
  "turnpike" to "Tpke",
  "alley" to "Aly"
)
private val displayedRoadPattern = Regex("""\b(avenue|boulevard|circle|court|crescent|drive|expressway|freeway|highway|lane|parkway|place|road|square|street|terrace|trail|turnpike|alley)\b(?=(?:\s+\d+[\w/.-]*)?(?:\s+(?:North|South|East|West|Northeast|Northwest|Southeast|Southwest|NE|NW|SE|SW|N|S|E|W))?(?:\s+(?:Apt\.?|Apartment|Unit|Suite|Ste\.?|#)\s*[^,;\n]+)?\s*(?:$|[,;\n.]|\s/\s))""", RegexOption.IGNORE_CASE)
// After suffix formatting, keep the street name in North Ave but shorten North Main Ave.
private val displayedDirectionPattern = Regex("""(^\s*(?:\d+[a-z]?(?:-\d+)?\s+)?|\bonto\s+|\bon\s+|\s/\s|\b(?:Ave|Blvd|Cir|Ct|Cres|Dr|Expy|Fwy|Hwy|Ln|Pkwy|Pl|Rd|Sq|St|Ter|Trl|Tpke|Aly|\d+)\s+)(North|South|East|West)\b(?!\s+(?:Ave|Blvd|Cir|Ct|Cres|Dr|Expy|Fwy|Hwy|Ln|Pkwy|Pl|Rd|Sq|St|Ter|Trl|Tpke|Aly)\b\s*(?:$|[,;.]|/|(?:Apt|Apartment|Unit|Suite|Ste)\b|#))(?=\s+\S|\s*(?:$|[,;.]))""", RegexOption.IGNORE_CASE)
internal fun abbreviatedRoadText(value: String): String {
  val shortened = displayedRoadPattern.replace(value) { match ->
    if (value.substring(0, match.range.first).isBlank() &&
        value.substring(match.range.last + 1).trimStart().firstOrNull()?.isDigit() != true) match.value
    else displayedRoadTypes[match.value.lowercase(java.util.Locale.ROOT)] ?: match.value
  }
  if (shortened.trim().matches(Regex("^(North|South|East|West)$", RegexOption.IGNORE_CASE))) return shortened
  return displayedDirectionPattern.replace(shortened) { match ->
    match.groupValues[1] + match.groupValues[2].take(1).uppercase(java.util.Locale.ROOT)
  }
}

// Mapbox's road name always comes first; references only fill a missing name.
internal fun navigationRoadTitle(name: String?, reference: String?): String =
  name.orEmpty().trim().ifBlank { reference.orEmpty().trim() }

class AndroidVerifiedSpeedLimit : Record {
  @Field var mph: Int = 0
  @Field var points: List<AndroidRoutePoint> = emptyList()
}

private fun verifiedSpeedLimit(location: Location, segments: List<AndroidVerifiedSpeedLimit>): Int? {
  val bearing = location.bearing ?: return null
  if ((location.horizontalAccuracy ?: Double.NaN) !in 0.0..15.0 || bearing !in 0.0..<360.0 ||
    System.currentTimeMillis() - location.timestamp !in 0L..5000L) return null
  val longitudeScale = 111_320 * kotlin.math.cos(Math.toRadians(location.latitude))
  val course = Math.toRadians(bearing)
  val east = kotlin.math.sin(course)
  val north = kotlin.math.cos(course)
  var match: Int? = null
  for (segment in segments) {
    if (segment.mph !in 5..85) continue
    for (index in 1 until segment.points.size) {
      val start = segment.points[index - 1]
      val end = segment.points[index]
      val x = (start.longitude - location.longitude) * longitudeScale
      val y = (start.latitude - location.latitude) * 111_320
      val dx = (end.longitude - start.longitude) * longitudeScale
      val dy = (end.latitude - start.latitude) * 111_320
      val length = kotlin.math.hypot(dx, dy)
      if (length <= 0 || (dx * east + dy * north) / length < 0.7071) continue
      val projection = -(x * dx + y * dy) / (length * length)
      // Do not extend the posted zone before its first point or after its last point.
      if ((index == 1 && projection < 0) || (index == segment.points.lastIndex && projection > 1)) continue
      val fraction = projection.coerceIn(0.0, 1.0)
      if (kotlin.math.hypot(x + fraction * dx, y + fraction * dy) <= 15) {
        if (match != null && match != segment.mph) return null
        match = segment.mph
        break
      }
    }
  }
  return match
}

class AndroidGuidanceRequest : Record {
  @Field var homeBase: Boolean = false
  @Field var id: String = ""
  @Field var stopId: String = ""
  @Field var preview: Boolean = false
  // The first routing waypoint can be on the address street, away from the delivery pin.
  @Field var latitude: Double = Double.NaN
  @Field var longitude: Double = Double.NaN
  fun deliveryPin(stop: AndroidGuidanceStop): Point =
    if (stop.id == stopId && latitude in -90.0..90.0 && longitude in -180.0..180.0)
      Point.fromLngLat(longitude, latitude)
    else Point.fromLngLat(stop.longitude, stop.latitude)

  @Field var originLatitude: Double = Double.NaN
  @Field var originLongitude: Double = Double.NaN
  @Field var stops: List<AndroidGuidanceStop> = emptyList()
  @Field var exclusionPoints: List<AndroidRoutePoint> = emptyList()
  @Field var restrictedRoad: List<AndroidRoutePoint> = emptyList()
  @Field var speedLimits: List<AndroidVerifiedSpeedLimit> = emptyList()
}

class AndroidGuidanceStop : Record {
  @Field var id: String = ""
  @Field var street: String = ""
  @Field var latitude: Double = Double.NaN
  @Field var longitude: Double = Double.NaN
}

private fun travelDirection(bearing: Double?, speed: Double): String? {
  if (bearing == null || bearing !in 0.0..<360.0 || speed !in 1.5..100.0) return null
  return listOf("N", "NE", "E", "SE", "S", "SW", "W", "NW")[((bearing + 22.5) / 45).toInt() % 8]
}

private class NavigationCompassButton(context: Context) : Button(context) {
  private val ink = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeWidth = 1.25f }
  private val arrow = Path().apply {
    moveTo(0f, -29f)
    lineTo(5f, -19f)
    lineTo(-5f, -19f)
    close()
  }
  private var angle = 0f
  private var target: Float? = null
  private var motion: android.animation.ValueAnimator? = null
  private var mode = ""

  init {
    gravity = Gravity.CENTER
    setPadding(0, 0, 0, 0)
    includeFontPadding = false
    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 18f)
    setTypeface(Typeface.DEFAULT_BOLD)
    setTextColor(Color.WHITE)
    background = GradientDrawable().apply {
      shape = GradientDrawable.OVAL
      setColor(Color.rgb(34, 54, 77))
    }
    showDirection(null)
  }

  fun showDirection(direction: String?) {
    val label = direction ?: "–"
    if (text.toString() != label) text = label
    contentDescription = (direction?.let { "Travel direction, $it" } ?: "Direction unavailable") + ". " + mode
  }

  fun showMode(headingUp: Boolean) {
    mode = if (headingUp) "Heading up. Switch to north up" else "North up. Switch to heading up"
    showDirection(text.toString().takeUnless { it == "–" })
  }

  fun pointNorth(bearing: Double) {
    if (!bearing.isFinite()) return
    val next = -bearing.toFloat()
    if (target == next) return
    motion?.cancel()
    val first = target == null
    target = next
    if (first) {
      angle = next
      invalidate()
      return
    }
    // Take the shorter arc even when the map crosses north.
    val delta = Math.IEEEremainder((next - angle).toDouble(), 360.0).toFloat()
    motion = android.animation.ValueAnimator.ofFloat(angle, angle + delta).apply {
      duration = 180
      addUpdateListener {
        angle = it.animatedValue as Float
        invalidate()
      }
      start()
    }
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    canvas.save()
    canvas.translate(width / 2f, height / 2f)
    canvas.scale(width / 60f, height / 60f)
    ink.color = Color.argb(217, 255, 255, 255)
    repeat(32) { i ->
      val length = when { i % 8 == 0 -> 6f; i % 4 == 0 -> 4f; else -> 2.5f }
      canvas.drawLine(0f, -27f, 0f, -27f + length, ink)
      canvas.rotate(11.25f)
    }
    canvas.rotate(angle)
    ink.color = Color.rgb(255, 74, 69)
    canvas.drawPath(arrow, ink)
    canvas.restore()
  }
}

class FreightIQAndroidNavigationView(context: Context, appContext: AppContext) :
  ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true
  private val container = FrameLayout(context)
  private val onState by EventDispatcher()
  private val offline = FreightIQOfflineRoute.get(context)
  private val map = MapView(context)
  private var darkMap = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
  private val lines = map.annotations.createPolylineAnnotationManager()
  private val stopMarkers = map.annotations.createCircleAnnotationManager()
  private val currentRoad = TextView(context).apply {
    textSize = 17f
    setTextColor(Color.WHITE)
    gravity = Gravity.CENTER
    maxLines = 1
    ellipsize = android.text.TextUtils.TruncateAt.END
    setPadding(dp(14), dp(7), dp(14), dp(7))
    background = roundedSurface(16)
    visibility = GONE
  }

  private val speedLimitValue = TextView(context).apply {
    gravity = Gravity.CENTER
    textSize = 23f
    setTextColor(Color.BLACK)
    setTypeface(Typeface.DEFAULT, Typeface.BOLD)
    includeFontPadding = false
  }
  private val speedLimitBadge = LinearLayout(context).apply {
    orientation = LinearLayout.VERTICAL
    gravity = Gravity.CENTER
    minimumWidth = dp(44)
    background = android.graphics.drawable.LayerDrawable(arrayOf(
      GradientDrawable().apply {
        setColor(Color.WHITE)
        cornerRadius = dp(7).toFloat()
      },
      GradientDrawable().apply {
        cornerRadius = dp(5).toFloat()
        setStroke((1.25f * resources.displayMetrics.density + 0.5f).toInt(), Color.BLACK)
      }
    )).apply { setLayerInset(1, dp(2), dp(2), dp(2), dp(2)) }
    setPadding(dp(6), dp(4), dp(6), dp(4))
    addView(TextView(context).apply {
      text = "SPEED\nLIMIT"
      textSize = 9f
      includeFontPadding = false
      gravity = Gravity.CENTER
      setTextColor(Color.BLACK)
      setTypeface(typeface, Typeface.BOLD)
      importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    })
    speedLimitValue.importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    addView(speedLimitValue)
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
    visibility = GONE
  }

  private val currentSpeedValue = TextView(context).apply {
    gravity = Gravity.CENTER
    textSize = 23f
    setTextColor(Color.rgb(255, 209, 125))
    setTypeface(Typeface.MONOSPACE, Typeface.BOLD)
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
  }
  private val currentSpeedUnit = TextView(context).apply {
    gravity = Gravity.CENTER
    textSize = 10f
    setTextColor(Color.WHITE)
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
  }
  private val currentSpeedBadge = LinearLayout(context).apply {
    orientation = LinearLayout.VERTICAL
    gravity = Gravity.CENTER
    background = stepCardSurface().apply { cornerRadius = dp(8).toFloat() }
    setPadding(dp(8), dp(4), dp(8), dp(4))
    addView(currentSpeedValue)
    addView(currentSpeedUnit)
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
    visibility = GONE
  }
  private val speedDisplay = LinearLayout(context).apply {
    orientation = LinearLayout.HORIZONTAL
    addView(speedLimitBadge, LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.MATCH_PARENT))
    addView(currentSpeedBadge, LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.MATCH_PARENT))
  }
  private val hideCurrentSpeed = Runnable {
    currentSpeedBadge.visibility = GONE
    orientationButton.showDirection(null)
  }

  private fun updateCurrentSpeed(location: Location?, unit: SpeedUnit, hasLimit: Boolean) {
    removeCallbacks(hideCurrentSpeed)
    val metersPerSecond = location?.speed
    val age = location?.let { System.currentTimeMillis() - it.timestamp }
    if (metersPerSecond == null || metersPerSecond !in 0.0..100.0 || age == null || age !in 0L..<5000L) {
      hideCurrentSpeed.run()
      return
    }
    orientationButton.showDirection(travelDirection(location.bearing, metersPerSecond))
    val usesKilometers = unit != SpeedUnit.MILES_PER_HOUR
    val multiplier = if (usesKilometers) 3.6 else 2.236936
    val speed = kotlin.math.round(metersPerSecond * multiplier).toInt()
    currentSpeedValue.text = speed.toString()
    currentSpeedUnit.text = if (usesKilometers) "km/h" else "mph"
    val label = if (usesKilometers) "kilometers per hour" else "miles per hour"
    currentSpeedBadge.contentDescription = "Current speed, $speed $label"
    val params = currentSpeedBadge.layoutParams as LinearLayout.LayoutParams
    val margin = if (hasLimit) dp(4) else 0
    if (params.marginStart != margin) {
      params.marginStart = margin
      currentSpeedBadge.layoutParams = params
    }
    currentSpeedBadge.visibility = VISIBLE
    postDelayed(hideCurrentSpeed, 5000L - age)
  }

  private val maneuverArrow = TextView(context).apply {
    textSize = 42f
    setTypeface(typeface, Typeface.BOLD)
    gravity = Gravity.CENTER
    setTextColor(Color.WHITE)
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
  }
  private val instructions = TextView(context).apply {
    setTextColor(Color.WHITE)
    textSize = 23f
    setTypeface(typeface, Typeface.BOLD)
  }
  private val turnDistance = TextView(context).apply {
    setTextColor(Color.WHITE)
    textSize = 18f
  }
  private val guidanceHeader = LinearLayout(context).apply {
    gravity = Gravity.CENTER_VERTICAL
    setPadding(dp(10), dp(10), dp(16), dp(10))
    addView(maneuverArrow, LinearLayout.LayoutParams(dp(54), LayoutParams.WRAP_CONTENT))
    addView(LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      addView(instructions)
      addView(turnDistance)
    }, LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))
  }
  private val stepRows = LinearLayout(context).apply {
    orientation = LinearLayout.VERTICAL
  }
  // Hold the SDK's current route while collapsed, not a view hierarchy per turn.
  private var routeStepsForList: List<LegStep> = emptyList()
  private var upcomingStart = 0
  private var upcomingStreet = ""
  private var directionsRoute: NavigationRoute? = null
  private var directionStops: List<AndroidGuidanceStop> = emptyList()
  private data class StepSection(
    val street: String, val steps: List<LegStep>, val firstDistance: Double?, val nextStop: Boolean
  )
  private var displayedSteps: List<StepSection>? = null
  private val stepsScroll = ScrollView(context).apply {
    visibility = GONE
    isSmoothScrollingEnabled = true
    isVerticalScrollBarEnabled = true
    clipToPadding = false
    setPadding(0, dp(6), 0, dp(2))
    addView(stepRows)
  }
  private val stepsClose = ImageButton(context).apply {
    contentDescription = "Collapse navigation steps"
    scaleType = ImageView.ScaleType.CENTER
    setPadding(0, 0, 0, 0)
    val chevron = Bitmap.createBitmap(dp(36), dp(28), Bitmap.Config.ARGB_8888)
    val path = Path().apply {
      moveTo(dp(4).toFloat(), dp(18).toFloat())
      lineTo(dp(18).toFloat(), dp(10).toFloat())
      lineTo(dp(32).toFloat(), dp(18).toFloat())
    }
    Canvas(chevron).drawPath(path, Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      style = Paint.Style.STROKE
      strokeWidth = dp(5).toFloat()
      strokeCap = Paint.Cap.ROUND
      strokeJoin = Paint.Join.ROUND
    })
    setImageBitmap(chevron)
    background = stepCardSurface()
    isFocusable = true
    visibility = GONE
    setOnClickListener { showSteps(false) }
  }
  private val guidanceToggle = LinearLayout(context).apply {
    orientation = LinearLayout.VERTICAL
    isFocusable = true
    addView(guidanceHeader)
    addView(android.view.View(context).apply {
      background = GradientDrawable().apply {
        cornerRadius = dp(2).toFloat()
        setColor(Color.rgb(155, 170, 185))
      }
    }, LinearLayout.LayoutParams(dp(32), dp(4)).apply {
      gravity = Gravity.CENTER_HORIZONTAL
      bottomMargin = dp(8)
    })
    setOnClickListener { showSteps(stepsScroll.visibility != VISIBLE) }
  }
  private var controlsInset = 180
  private val guidance = object : LinearLayout(context) {
    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
      if (MeasureSpec.getMode(heightMeasureSpec) == MeasureSpec.UNSPECIFIED) {
        super.onMeasure(widthMeasureSpec, heightMeasureSpec)
        return
      }
      val roadLabelHeight = if (currentRoad.visibility == VISIBLE) currentRoad.height else 0
      val availableHeight = if (stepsScroll.visibility == VISIBLE)
        (MeasureSpec.getSize(heightMeasureSpec) - dp(controlsInset) - roadLabelHeight - dp(24)).coerceAtLeast(dp(120))
      else MeasureSpec.getSize(heightMeasureSpec) / 2
      super.onMeasure(widthMeasureSpec, MeasureSpec.makeMeasureSpec(availableHeight, MeasureSpec.AT_MOST))
      // Keep the header readable even when large system text takes more space.
      if (measuredHeight < guidanceToggle.measuredHeight) {
        super.onMeasure(widthMeasureSpec, heightMeasureSpec)
      }
    }
  }.apply {
    orientation = LinearLayout.VERTICAL
    background = roundedSurface(18)
    addView(guidanceToggle)
    addView(stepsScroll, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, 1f))
    addView(stepsClose, LinearLayout.LayoutParams(dp(72), dp(48)).apply {
      gravity = Gravity.CENTER_HORIZONTAL
      topMargin = dp(4)
    })
  }

  private fun showSteps(expanded: Boolean) {
    if (expanded) {
      renderUpcomingSteps()
    } else {
      stepRows.removeAllViews()
      displayedSteps = null
    }
    stepsScroll.visibility = if (expanded) VISIBLE else GONE
    stepsClose.visibility = if (expanded) VISIBLE else GONE
    guidance.background = if (expanded) null else roundedSurface(18)
    guidanceToggle.background = if (expanded) stepCardSurface() else null
    androidx.core.view.ViewCompat.setStateDescription(guidanceToggle, if (expanded) "Directions expanded" else "Directions collapsed")
  }

  private val tools = LinearLayout(context)

  fun updateBottomInset(inset: Int) {
    controlsInset = inset
    guidance.requestLayout()
    val params = tools.layoutParams as FrameLayout.LayoutParams
    params.bottomMargin = dp(inset)
    tools.layoutParams = params
    val roadParams = currentRoad.layoutParams as FrameLayout.LayoutParams
    roadParams.bottomMargin = dp(inset)
    currentRoad.layoutParams = roadParams
  }

  private val preferences = context.getSharedPreferences("navigation", Context.MODE_PRIVATE)
  private var headingUp = preferences.getBoolean("headingUp", true)
  private var course = 0.0
  private var following = true

  private fun updateFollowingCamera(recenter: Boolean = false) {
    val position = lastPosition ?: return
    val camera = CameraOptions.Builder().center(position).bearing(if (headingUp) course else 0.0)
    if (recenter) camera.zoom(15.0)
    map.mapboxMap.setCamera(camera.build())
  }

  private var compassSubscription: com.mapbox.common.Cancelable? = null
  private val orientationButton = NavigationCompassButton(context).apply {
    showMode(headingUp)
    setOnClickListener {
      headingUp = !headingUp
      preferences.edit().putBoolean("headingUp", headingUp).apply()
      showMode(headingUp)
      if (following) updateFollowingCamera()
    }
  }
  private var lastPosition: Point? = null
  private var routePoints: List<Point> = emptyList()

  private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

  private fun stepCardSurface() = GradientDrawable().apply {
    cornerRadius = dp(24).toFloat()
    setColor(Color.rgb(17, 21, 25))
    setStroke(dp(1), Color.rgb(48, 54, 60))
  }

  private fun roundedSurface(radius: Int) = GradientDrawable().apply {
    cornerRadius = dp(radius).toFloat()
    setColor(Color.rgb(34, 54, 77))
  }

  private fun followLocation() {
    following = true
    overview.text = "↝"
    overview.contentDescription = "Route overview"
    updateFollowingCamera(recenter = true)
  }

  private val overview = mapButton("↝", "Route overview") {
    if (!following) {
      followLocation()
    } else if (routePoints.size >= 2) {
      following = false
      val padding = EdgeInsets(dp(125).toDouble(), dp(28).toDouble(), dp(140).toDouble(), dp(60).toDouble())
      map.mapboxMap.setCamera(map.mapboxMap.cameraForCoordinates(routePoints, padding, 0.0, 0.0))
      overviewLabelForReturn()
    }
  }

  private fun overviewLabelForReturn() {
    overview.text = "➤"
    overview.contentDescription = "Recenter on my location"
  }

  private fun mapButton(symbol: String, label: String, action: () -> Unit) =
    Button(context).apply {
      text = symbol
      contentDescription = label
      textSize = 22f
      setTextColor(Color.WHITE)
      background = roundedSurface(28)
      setPadding(0, 0, 0, 0)
      setOnClickListener { action() }
    }

  private var request: AndroidGuidanceRequest? = null
  private var activeRequest: AndroidGuidanceRequest? = null
  private var arrived = false
  private var finishedHomeRequestId: String? = null
  private var lastProgressAt = 0L
  private var lastRestriction: String? = null
  private var firstNearbyFix: Long? = null
  private var lastNearbyFix: Long? = null
  private var requestedRouteId: Long? = null
  private val navigation by lazy {
    offline.navigation
  }
  private val notificationManager = context.getSystemService(NotificationManager::class.java)
  private var lastNotificationContent: Triple<String, String, String>? = null
  private val notificationArrows = mutableMapOf<String, Icon>()

  private fun notificationArrow(arrow: String): Icon = notificationArrows.getOrPut(arrow) {
    val size = dp(24).coerceAtLeast(24)
    val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      typeface = Typeface.DEFAULT_BOLD
      textAlign = Paint.Align.CENTER
      textSize = size * 0.9f
    }
    val baseline = (size - paint.ascent() - paint.descent()) / 2
    Canvas(bitmap).drawText(arrow, size / 2f, baseline, paint)
    Icon.createWithBitmap(bitmap)
  }

  private fun publishTurnNotification(instruction: String, distance: String, maneuverArrow: String) {
    if (instruction.isBlank() || arrived) return
    if (Build.VERSION.SDK_INT >= 33 &&
      context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return
    val arrow = maneuverArrow.ifBlank { "↑" }
    val content = Triple(instruction, distance, arrow)
    if (lastNotificationContent == content) return
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    launch.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val reopen = PendingIntent.getActivity(context, 0, launch, PendingIntent.FLAG_IMMUTABLE)
    val channel = "freightiq_active_guidance"
    notificationManager.createNotificationChannel(
      NotificationChannel(channel, "Active navigation", NotificationManager.IMPORTANCE_LOW)
    )
    val notification = Notification.Builder(context, channel)
      .setSmallIcon(notificationArrow(arrow))
      .setContentTitle(abbreviatedRoadText(instruction))
      .setContentText(distance.takeIf(String::isNotBlank)?.let { "In $it" })
      .setContentIntent(reopen)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setCategory(Notification.CATEGORY_NAVIGATION)
    if (Build.VERSION.SDK_INT >= 36) {
      notification.addExtras(android.os.Bundle().apply { putBoolean("android.requestPromotedOngoing", true) })
      if (distance.isNotBlank()) {
        notification.setShortCriticalText(distance.replace(".0 mi", " mi").replace(" ", ""))
      }
    }
    notificationManager.notify(9201, notification.build())
    lastNotificationContent = content
  }

  private fun clearTurnNotification() {
    notificationManager.cancel(9201)
    lastNotificationContent = null
  }

  private var trackedRoadStep: LegStep? = null

  private val progressObserver = RouteProgressObserver { progress ->
    trackedRoadStep = null
    val current = activeRequest ?: return@RouteProgressObserver
    if (current.preview || (arrived && current.homeBase)) return@RouteProgressObserver
    val leg = progress.currentLegProgress ?: return@RouteProgressObserver
    if (leg.legIndex != 0) return@RouteProgressObserver
    val step = leg.currentStepProgress
    if (progress.currentState == RouteProgressState.TRACKING) {
      trackedRoadStep = step?.step?.takeUnless { it.maneuver()?.type() == "arrive" }
    }
    val routeSteps = progress.navigationRoute.directionsRoute.legs()?.getOrNull(leg.legIndex)?.steps().orEmpty()
    // A step's maneuver is at its start. Its remaining distance leads to the next step.
    val nextStep = step?.let { routeSteps.getOrNull(it.stepIndex + 1) }
    val guidanceStep = nextStep ?: step?.step?.takeIf { it.maneuver()?.type() == "arrive" }
    val maneuver = guidanceStep?.maneuver()
    val arrow = maneuverIcon(maneuver)
    val distance = formatDistance(step?.distanceRemaining?.toDouble())
    val instruction = maneuver?.instruction().orEmpty()
    if (instruction.isBlank()) {
      if (lastNotificationContent != null) clearTurnNotification()
    } else {
      publishTurnNotification(instruction, distance, arrow)
    }
    // Background guidance still owns notifications, location and arrival.
    // Do not queue screen work for a paused React Native surface.
    if (!hasWindowFocus() || windowVisibility != VISIBLE) return@RouteProgressObserver
    maneuverArrow.text = arrow
    maneuverArrow.visibility = if (arrow.isEmpty()) GONE else VISIBLE
    turnDistance.text = distance
    turnDistance.visibility = if (turnDistance.text.isEmpty()) GONE else VISIBLE
    val turnLabel = abbreviatedRoadText(guidanceStep?.let(::stepLabel).orEmpty())
    instructions.text = android.text.SpannableString(turnLabel).apply {
      val detailStart = turnLabel.indexOf('\n')
      if (detailStart >= 0) setSpan(android.text.style.RelativeSizeSpan(0.72f), detailStart + 1,
        length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    }
    guidanceToggle.contentDescription = listOf(turnDistance.text, maneuver?.instruction())
      .filterNot { it.isNullOrBlank() }.joinToString(", ")
    guidance.visibility = if (instructions.text.isEmpty()) GONE else VISIBLE

    val start = step?.let { (it.stepIndex + 2).coerceIn(0, routeSteps.size) } ?: routeSteps.size
    val street = current.stops.getOrNull(leg.legIndex)?.street.orEmpty()
    if (directionsRoute !== progress.navigationRoute || directionStops !== current.stops ||
      routeStepsForList !== routeSteps || upcomingStart != start || upcomingStreet != street) {
      directionsRoute = progress.navigationRoute
      directionStops = current.stops
      routeStepsForList = routeSteps
      upcomingStart = start
      upcomingStreet = street
      if (stepsScroll.visibility == VISIBLE) renderUpcomingSteps()
    }
    val upcomingPoints = if (current.exclusionPoints.isNotEmpty() && (step?.distanceRemaining ?: Float.MAX_VALUE) <= 500f) {
      nextStep?.geometry()?.let { LineString.fromPolyline(it, 6).coordinates() }.orEmpty()
    } else emptyList()
    val turnsOntoSection = upcomingPoints.size >= 2 && current.exclusionPoints.any {
      val point = it.toPoint()
      val closest = TurfMisc.nearestPointOnLine(point, upcomingPoints, "meters").geometry() as? Point
      closest != null && TurfMeasurement.distance(point, closest, "meters") <= 8
    }
    val nearSection = lastPosition?.let { position -> current.restrictedRoad.any {
      TurfMeasurement.distance(position, it.toPoint(), "meters") <= 75
    } } == true
    val warning = if (turnsOntoSection) "Upcoming road was flagged restricted"
      else if (nearSection) "Flagged road section nearby" else ""
    if (warning != lastRestriction) {
      lastRestriction = warning
      emit(current, "restriction", warning)
    }
    if (arrived) return@RouteProgressObserver
    val now = android.os.SystemClock.elapsedRealtime()
    if (lastProgressAt != 0L && now - lastProgressAt < 5_000L) return@RouteProgressObserver
    lastProgressAt = now
    publishLegs(current, "progress", progress.navigationRoute, leg.durationRemaining, leg.distanceRemaining.toDouble())
  }

  private fun maneuverIcon(maneuver: StepManeuver?): String {
    return when (maneuver?.type()) {
      "arrive" -> "⚑"
      "exit roundabout", "exit rotary", "roundabout", "rotary", "roundabout turn" -> "⟳"
      else -> when (maneuver?.modifier()) {
        "left" -> "↰"
        "right" -> "↱"
        "slight left", "sharp left" -> "↖"
        "slight right", "sharp right" -> "↗"
        "uturn" -> "↶"
        "straight" -> "↑"
        else -> if (maneuver?.type() == "depart") "↑" else ""
      }
    }
  }

  private var lastFeedbackRequest = 0
  private var feedbackOpen = false

  @OptIn(com.mapbox.navigation.base.ExperimentalPreviewMapboxNavigationAPI::class)
  fun reportMapIssue(value: Int) {
    if (value <= lastFeedbackRequest) return
    lastFeedbackRequest = value
    val activity = appContext.currentActivity ?: return
    if (feedbackOpen || activeRequest == null || !isAttachedToWindow) return
    feedbackOpen = true
    val metadata = try { navigation.provideFeedbackMetadataWrapper() } catch (_: Exception) {
      feedbackOpen = false
      android.app.AlertDialog.Builder(activity).setTitle("Feedback unavailable")
        .setMessage("Mapbox feedback requires an active navigation session with telemetry enabled.")
        .setPositiveButton("OK", null).show()
      return
    }
    // MapView snapshot excludes FreightIQ's route and Intel cards.
    map.snapshot { bitmap ->
      activity.runOnUiThread {
        if (bitmap == null || !isAttachedToWindow || activity.isFinishing) {
          feedbackOpen = false
          return@runOnUiThread
        }
        val choices = arrayOf("Missing Speed Limit", "Wrong Speed Limit", "Other Map / Navigation Issue")
        android.app.AlertDialog.Builder(activity).setTitle("Report a Map Issue")
          .setItems(choices) { _, index ->
            val notes = android.widget.EditText(activity).apply {
              hint = "Optional details / posted speed limit"
              maxLines = 4
              setPadding(dp(20), dp(8), dp(20), dp(8))
            }
            android.app.AlertDialog.Builder(activity).setTitle(choices[index])
              .setMessage("Shares the captured map, location and navigation context with Mapbox, separate from FreightIQ reports.")
              .setView(notes)
              .setNegativeButton("Cancel") { _, _ -> feedbackOpen = false }
              .setOnCancelListener { feedbackOpen = false }
              .setPositiveButton("Send to Mapbox") { _, _ ->
                try {
                  val event = com.mapbox.navigation.core.telemetry.events.FeedbackEvent
                  val speed = index < 2
                  val report = com.mapbox.navigation.core.telemetry.UserFeedback.Builder(
                    if (speed) event.INCORRECT_VISUAL else event.OTHER_ISSUE,
                    choices[index] + ": " + notes.text.toString().take(2000)
                  ).screenshot(bitmap).feedbackMetadata(metadata.get())
                  if (speed) report.feedbackSubTypes(listOf(event.INCORRECT_SPEED_LIMIT))
                  navigation.postUserFeedback(report.build())
                  android.app.AlertDialog.Builder(activity).setTitle("Feedback submitted")
                    .setMessage("Handed to Mapbox for processing. Delivery and map corrections are not confirmed by this screen.")
                    .setPositiveButton("OK", null).show()
                } catch (_: Exception) {
                  android.app.AlertDialog.Builder(activity).setTitle("Feedback unavailable")
                    .setMessage("Unable to submit this report. Please try again when connected.")
                    .setPositiveButton("OK", null).show()
                } finally { feedbackOpen = false }
              }.show()
          }.setNegativeButton("Cancel") { _, _ -> feedbackOpen = false }
          .setOnCancelListener { feedbackOpen = false }.show()
      }
    }
  }

  private fun stepLabel(step: LegStep): String {
    val maneuver = step.maneuver()
    val instruction = maneuver?.instruction().orEmpty()
    val road = navigationRoadTitle(step.name(), step.ref())
    if (maneuver?.type() == "arrive" || road.isBlank()) return instruction.ifBlank { road }
    val details = mutableListOf<String>()
    step.exits()?.takeIf { it.isNotBlank() }?.let { details.add("Exit $it") }
    step.destinations()?.takeIf { it.isNotBlank() && !it.equals(road, ignoreCase = true) }
      ?.let { details.add("Toward $it") }
    if (maneuver?.modifier() == "uturn") details.add("U-turn if permitted")
    // Keep roundabout exit sequencing when supplied by the maneuver instruction.
    if (maneuver?.type() in setOf("roundabout", "rotary", "exit roundabout", "exit rotary"))
      details.add(instruction)
    return if (details.isEmpty()) road else "$road\n${details.joinToString(" · ")}"

  }

  private fun formatDistance(meters: Double?): String = when {
    meters == null || !meters.isFinite() || meters < 0 -> ""
    meters >= 160.9344 -> String.format(java.util.Locale.US, "%.1f mi", meters / 1609.344)
    else -> "${kotlin.math.round(meters * 3.28084 / 10).toInt() * 10} ft"
  }

  private val sunriseOrange = Color.rgb(243, 154, 63)
  private val stopPin by lazy {
    val size = dp(18)
    Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888).also { bitmap ->
      val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = sunriseOrange }
      Canvas(bitmap).apply {
        scale(size / 18f, size / 18f)
        drawPath(Path().apply {
          moveTo(9f, 18f)
          cubicTo(7f, 15f, 2f, 11f, 2f, 7f)
          cubicTo(2f, -2f, 16f, -2f, 16f, 7f)
          cubicTo(16f, 11f, 11f, 15f, 9f, 18f)
        }, paint)
        paint.color = Color.rgb(26, 43, 61)
        drawCircle(9f, 7f, 2.5f, paint)
      }
    }
  }

  private fun addNextStopDivider(street: String) {
    val title = "NEXT STOP"
    val caption = android.text.SpannableString(if (street.isBlank()) title else "$title  $street")
    caption.setSpan(android.text.style.ForegroundColorSpan(sunriseOrange), 0, title.length, 0)
    caption.setSpan(android.text.style.RelativeSizeSpan(0.82f), 0, title.length, 0)
    stepRows.addView(TextView(context).apply {
      text = caption
      textSize = 16f
      setTypeface(typeface, Typeface.BOLD)
      setTextColor(Color.WHITE)
      gravity = Gravity.CENTER_VERTICAL
      setCompoundDrawablesRelativeWithIntrinsicBounds(android.graphics.drawable.BitmapDrawable(resources, stopPin), null, null, null)
      compoundDrawablePadding = dp(7)
      setPadding(dp(12), dp(9), dp(12), dp(9))
      background = GradientDrawable().apply {
        setColor(Color.rgb(26, 43, 61))
        cornerRadius = dp(9).toFloat()
      }
    }, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(8) })
  }

  private fun renderUpcomingSteps() {
    val sections = buildList {
      if (upcomingStart < routeStepsForList.size) {
        add(StepSection(upcomingStreet, routeStepsForList.drop(upcomingStart),
          routeStepsForList.getOrNull(upcomingStart - 1)?.distance(), false))
      }
      // Preview only the legs already supplied by guidance. The departure step
      // gives the distance to the first maneuver after each stop.
      val legs = directionsRoute?.directionsRoute?.legs().orEmpty()
      for (i in 1 until minOf(legs.size, directionStops.size)) {
        val steps = legs[i].steps().orEmpty()
        if (steps.size > 1) {
          add(StepSection(directionStops[i].street.trim(), steps.drop(1), steps.first().distance(), true))
        }
      }
    }
    if (displayedSteps == sections) return
    displayedSteps = sections
    stepRows.removeAllViews()
    if (sections.isEmpty()) {
      stepRows.addView(TextView(context).apply {
        text = "No further steps before this stop."
        setTextColor(Color.WHITE)
        setPadding(dp(16), dp(12), dp(16), dp(12))
      })
    }
    for (section in sections) {
      if (section.nextStop) addNextStopDivider(section.street)
      section.steps.forEachIndexed { index, step ->
        val row = LinearLayout(context).apply {
          gravity = Gravity.CENTER_VERTICAL
          minimumHeight = dp(82)
          background = stepCardSurface()
          setPadding(dp(16), dp(11), dp(16), dp(11))
          addView(TextView(context).apply {
            gravity = Gravity.CENTER
            textSize = 38f
            setTextColor(Color.WHITE)
            importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
          }, LinearLayout.LayoutParams(dp(56), LayoutParams.WRAP_CONTENT))
          addView(LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            addView(TextView(context).apply {
              textSize = 24f
              setTypeface(typeface, Typeface.BOLD)
              setTextColor(Color.WHITE)
            })
            addView(TextView(context).apply {
              text = abbreviatedRoadText(stepLabel(step))
              textSize = 19f
              setTextColor(Color.rgb(215, 220, 225))
              setPadding(0, dp(4), 0, 0)
            })
          }, LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))
          importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
          isFocusable = true
        }
        stepRows.addView(row, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(8) })
        val distance = formatDistance(if (index == 0) section.firstDistance else section.steps[index - 1].distance())
        val icon = maneuverIcon(step.maneuver())
        val indicator = row.getChildAt(0) as TextView
        if (indicator.text.toString() != icon) indicator.text = icon
        val labels = row.getChildAt(1) as LinearLayout
        val distanceLabel = labels.getChildAt(0) as TextView
        if (distanceLabel.text.toString() != distance) distanceLabel.text = distance
        val arrivalStreet = section.street.substringBefore(',').trim()
          .takeIf { step.maneuver()?.type() == "arrive" && it.isNotEmpty() }
        if (step.maneuver()?.type() == "arrive") {
          val label = labels.getChildAt(1) as TextView
          val instruction = abbreviatedRoadText(stepLabel(step))
          val text = listOfNotNull(instruction, arrivalStreet).joinToString("\n")
          if (label.text.toString() != text) label.text = text
        }
        row.contentDescription = listOf(distance, step.maneuver()?.instruction(), arrivalStreet)
          .filterNot { it.isNullOrBlank() }.joinToString(", ")
      }
    }
    stepsScroll.scrollTo(0, 0)
  }

  private var latestSpeedLimitFix: Location? = null

  private val locationProvider = NavigationLocationProvider()
  private val locationObserver = object : LocationObserver {
    override fun onNewRawLocation(rawLocation: Location) {
      latestSpeedLimitFix = rawLocation
      if ((rawLocation.horizontalAccuracy ?: Double.NaN) in 0.0..100.0) {
        rawReroutePosition = Point.fromLngLat(rawLocation.longitude, rawLocation.latitude)
        rawRerouteTimestamp = rawLocation.timestamp
        if (System.currentTimeMillis() - rawLocation.timestamp in 0L..15_000L) {
          activeRequest?.originLatitude = rawLocation.latitude
          activeRequest?.originLongitude = rawLocation.longitude
        }
      }
      val current = activeRequest ?: return
      val destination = current.stops.firstOrNull() ?: return
      if (arrived) return
      val timestamp = rawLocation.timestamp
      val position = Point.fromLngLat(rawLocation.longitude, rawLocation.latitude)
      val target = current.deliveryPin(destination)
      if (System.currentTimeMillis() - timestamp !in 0L..5_000L ||
        (rawLocation.horizontalAccuracy ?: Double.NaN) !in 0.0..30.0 ||
        (rawLocation.speed ?: Double.NaN) !in 0.0..2.0 ||
        TurfMeasurement.distance(position, target, "meters") > 75.0
      ) {
        firstNearbyFix = null
        lastNearbyFix = null
        return
      }
      lastNearbyFix?.let { previous ->
        if (timestamp <= previous) return
        if (timestamp - previous > 5_000L) firstNearbyFix = null
      }
      val first = firstNearbyFix ?: timestamp.also { firstNearbyFix = it }
      lastNearbyFix = timestamp
      if (timestamp - first >= 5_000L) markArrival("arrivedNearby")
    }

    override fun onNewLocationMatcherResult(locationMatcherResult: LocationMatcherResult) {
      if (!hasWindowFocus() || windowVisibility != VISIBLE) return
      val request = activeRequest
      if (request != null && !request.preview) {
        val verified = latestSpeedLimitFix?.let { verifiedSpeedLimit(it, request.speedLimits) }
        val provider = locationMatcherResult.speedLimitInfo
        val speed = verified ?: provider.speed?.takeIf { it > 0 }
        val unit = when {
          verified != null -> SpeedUnit.MILES_PER_HOUR
          speed != null -> provider.unit
          java.util.Locale.getDefault().country == "US" -> SpeedUnit.MILES_PER_HOUR
          else -> SpeedUnit.KILOMETERS_PER_HOUR
        }
        speedLimitBadge.visibility = if (speed == null) GONE else VISIBLE
        updateCurrentSpeed(latestSpeedLimitFix, unit, speed != null)
        if (speed != null) {
          val (displayed, label) = when (unit) {
            SpeedUnit.MILES_PER_HOUR -> speed to "miles per hour"
            SpeedUnit.KILOMETERS_PER_HOUR -> speed to "kilometers per hour"
            SpeedUnit.METERS_PER_SECOND -> kotlin.math.round(speed * 3.6).toInt() to "kilometers per hour"
          }
          speedLimitValue.text = displayed.toString()
          speedLimitBadge.contentDescription = "Speed limit, $displayed $label"
        }
      }
      val roadName = locationMatcherResult.road?.components
        ?.firstNotNullOfOrNull { it.text?.trim()?.takeIf(String::isNotEmpty) }
      val routeRoad = trackedRoadStep?.takeUnless { locationMatcherResult.isOffRoad }
      val roadLabel = abbreviatedRoadText(roadName ?: navigationRoadTitle(routeRoad?.name(), routeRoad?.ref()))
      if (currentRoad.text.toString() != roadLabel) {
        currentRoad.text = roadLabel
        currentRoad.visibility = if (roadLabel.isBlank()) GONE else VISIBLE
        if (stepsScroll.visibility == VISIBLE) guidance.requestLayout()
      }
      val location = locationMatcherResult.enhancedLocation
      locationProvider.changePosition(location, locationMatcherResult.keyPoints)
      lastPosition = Point.fromLngLat(location.longitude, location.latitude)
      location.bearing?.takeIf { it.isFinite() }?.let { course = it }
      if (following) updateFollowingCamera()
    }
  }

  private val arrivalObserver = object : ArrivalObserver {
    override fun onWaypointArrival(routeProgress: RouteProgress) = markArrival()
    override fun onFinalDestinationArrival(routeProgress: RouteProgress) = markArrival()
    override fun onNextRouteLegStart(routeLegProgress: RouteLegProgress) = Unit
  }

  private fun markArrival(state: String = "arrived") {
    val current = activeRequest ?: return
    if (arrived) return
    if (current.preview) return
    arrived = true
    clearTurnNotification()
    if (current.homeBase && current.stopId == "direct:home-base" && current.stops.singleOrNull()?.id == current.stopId) {
      // Unregister observers outside the arrival callback. A new pickup takes precedence.
      post {
        if (activeRequest === current && request === current && arrived) {
          finishedHomeRequestId = current.id
          request = null
          stop()
          emit(current, state)
        }
      }
      return
    }
    emit(current, state)
  }

  private val routesObserver = RoutesObserver { result ->
    // An SDK reroute that succeeds wins over an older fresh-route recovery.
    if (result.navigationRoutes.isNotEmpty() && advisoryReroutePending) {
      recoveryGeneration++
      advisoryReroutePending = false
      requestedRouteId?.let(navigation::cancelRouteRequest)
      requestedRouteId = null
    }
    lines.deleteAll()
    stopMarkers.deleteAll()
    val current = activeRequest ?: return@RoutesObserver
    val route = result.navigationRoutes.firstOrNull() ?: return@RoutesObserver
    val legCount = route.directionsRoute.legs().orEmpty().size
    stopMarkers.create(current.stops.take(legCount).map { stop ->
      CircleAnnotationOptions()
        .withPoint(current.deliveryPin(stop))
        .withCircleRadius(7.0)
        .withCircleColor("#3DB840")
        .withCircleStrokeColor("#FFFFFF")
        .withCircleStrokeWidth(2.0)
    })
    val geometry = route.directionsRoute.geometry()
    if (geometry != null) {
      val points = com.mapbox.geojson.LineString.fromPolyline(geometry, 6).coordinates()
      routePoints = points
      lines.create(PolylineAnnotationOptions().withPoints(points).withLineColor("#43A6FF").withLineWidth(7.0))
    }
  }

  init {
    addView(container, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    container.addView(map, FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    guidance.visibility = GONE
    showSteps(false)
    container.addView(guidance, FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.TOP).apply {
      setMargins(dp(12), dp(8), dp(12), 0)
    })
    container.addView(speedDisplay, FrameLayout.LayoutParams(
      LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.START
    ).apply { marginStart = dp(12) })
    guidance.addOnLayoutChangeListener { _, _, _, _, bottom, _, _, _, _ ->
      speedDisplay.translationY = bottom.toFloat() + dp(8)
    }
    tools.apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      addView(orientationButton, LinearLayout.LayoutParams(dp(60), dp(60)).apply { bottomMargin = dp(8) })
      addView(overview, LinearLayout.LayoutParams(dp(52), dp(52)))
      addView(mapButton("⚑", "Report a condition") {
        activeRequest?.let { emit(it, "reportCondition") }
      }, LinearLayout.LayoutParams(dp(52), dp(52)).apply { topMargin = dp(8) })
    }
    container.addView(tools, FrameLayout.LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT, Gravity.BOTTOM or Gravity.END).apply {
      bottomMargin = dp(128)
      marginEnd = dp(12)
    })
    container.addView(currentRoad, FrameLayout.LayoutParams(
      LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
    ).apply {
      setMargins(dp(72), 0, dp(72), dp(128))
    })
    currentRoad.addOnLayoutChangeListener { _, _, top, _, bottom, _, oldTop, _, oldBottom ->
      if (bottom - top != oldBottom - oldTop && stepsScroll.visibility == VISIBLE) {
        guidance.requestLayout()
      }
    }
    map.location.setLocationProvider(locationProvider)
    map.location.updateSettings {
      enabled = true
      puckBearingEnabled = true
      puckBearing = PuckBearing.COURSE
      locationPuck = LocationPuck2D(bearingImage = ImageHolder.from(locationArrow()))
    }
    val touchSlop = ViewConfiguration.get(context).scaledTouchSlop
    var touchX = 0f
    var touchY = 0f
    map.setOnTouchListener { _, event ->
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          touchX = event.x
          touchY = event.y
        }
        MotionEvent.ACTION_POINTER_DOWN -> pauseFollowing()
        MotionEvent.ACTION_MOVE -> {
          if (kotlin.math.hypot(event.x - touchX, event.y - touchY) > touchSlop) {
            pauseFollowing()
          }
        }
      }
      false
    }
    map.mapboxMap.loadStyle(if (darkMap) Style.DARK else Style.LIGHT)
  }

  fun setDark(value: Boolean) {
    if (darkMap == value) return
    darkMap = value
    map.mapboxMap.loadStyle(if (darkMap) Style.DARK else Style.LIGHT)
  }

  private fun pauseFollowing() {
    if (!following) return
    following = false
    overviewLabelForReturn()
  }

  private fun locationArrow(): Bitmap {
    val size = dp(44)
    val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    canvas.scale(size / 44f, size / 44f)
    val arrow = Path().apply {
      moveTo(22f, 4f)
      lineTo(38f, 36f)
      lineTo(22f, 29f)
      lineTo(6f, 36f)
      close()
    }
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      style = Paint.Style.STROKE
      strokeWidth = 5f
      strokeJoin = Paint.Join.ROUND
    }
    canvas.drawPath(arrow, paint)
    paint.style = Paint.Style.FILL
    paint.color = Color.rgb(28, 112, 247)
    canvas.drawPath(arrow, paint)
    return bitmap
  }

  fun setRequest(next: AndroidGuidanceRequest) {
    if (request?.id == next.id || finishedHomeRequestId == next.id) return
    request = next
    if (isAttachedToWindow) start(next)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    orientationButton.pointNorth(map.mapboxMap.cameraState.bearing)
    compassSubscription = map.mapboxMap.subscribeCameraChanged {
      orientationButton.pointNorth(it.cameraState.bearing)
    }
    request?.let(::start)
  }

  override fun onDetachedFromWindow() {
    compassSubscription?.cancel()
    compassSubscription = null
    stop()
    super.onDetachedFromWindow()
  }

  private var pendingRoutes = emptyList<NavigationRoute>()
  private var rawReroutePosition: Point? = null
  private var rawRerouteTimestamp = 0L
  private var recoveryGeneration = 0L
  private var advisoryReroutePending = false
  private val advisoryRerouteObserver = RerouteController.RerouteStateObserver { state ->
    val current = activeRequest
    val position = rawReroutePosition
    val stops = current?.stops.orEmpty()
    if (state is RerouteState.FetchingRoute && current != null && !current.preview && !arrived) emit(current, "costReroute")
    if (state is RerouteState.Failed && current != null && position != null &&
      stops.isNotEmpty() && System.currentTimeMillis() - rawRerouteTimestamp in 0L..15_000L &&
      !arrived && !advisoryReroutePending) {
      val origin = AndroidRoutePoint().apply { latitude = position.latitude(); longitude = position.longitude() }
      val remaining = if (current.exclusionPoints.isNotEmpty()) stops.take(1) else stops
      val destinations = remaining.map { stop ->
        AndroidRoutePoint().apply { latitude = stop.latitude; longitude = stop.longitude }
      }
      advisoryReroutePending = true
      val generation = ++recoveryGeneration
      requestedRouteId = navigation.requestRoutes(androidRouteOptions(origin, destinations, false), object : NavigationRouterCallback {
        override fun onCanceled(routeOptions: RouteOptions, routerOrigin: String) { if (activeRequest === current && recoveryGeneration == generation) advisoryReroutePending = false }
        override fun onFailure(reasons: List<RouterFailure>, routeOptions: RouteOptions) { if (activeRequest === current && recoveryGeneration == generation) advisoryReroutePending = false }
        override fun onRoutesReady(routes: List<NavigationRoute>, routerOrigin: String) {
          if (activeRequest !== current || recoveryGeneration != generation) return
          advisoryReroutePending = false
          routes.firstOrNull()?.let {
            emit(current, "costRecovery")
            startGuidance(current, it)
          }
        }
      })
    }
  }

  fun selectRoute(choice: String) {
    val request = activeRequest ?: return
    val prefix = request.id + "|"
    if (!choice.startsWith(prefix)) return
    val index = choice.removePrefix(prefix).toIntOrNull() ?: return
    val route = pendingRoutes.getOrNull(index) ?: return
    pendingRoutes = emptyList()
    startGuidance(request, route)
  }

  private fun startGuidance(request: AndroidGuidanceRequest, route: NavigationRoute) {
    // Reattaching an already-started trip must restore guidance, not reopen preview.
    request.preview = false
    navigation.setNavigationRoutes(listOf(route))
    navigation.startTripSession()
    publishLegs(request, "started", route)
  }

  private fun stop() {
    lastRestriction = null
    lastProgressAt = 0L
    pendingRoutes = emptyList()
    directionsRoute = null
    directionStops = emptyList()
    routeStepsForList = emptyList()
    upcomingStart = 0
    upcomingStreet = ""
    showSteps(false)
    if (activeRequest == null) return
    activeRequest = null
    trackedRoadStep = null
    latestSpeedLimitFix = null
    removeCallbacks(hideCurrentSpeed)
    hideCurrentSpeed.run()
    speedLimitBadge.visibility = GONE
    recoveryGeneration++
    rawReroutePosition = null
    rawRerouteTimestamp = 0L
    currentRoad.text = null
    currentRoad.visibility = GONE
    stopMarkers.deleteAll()
    clearTurnNotification()
    requestedRouteId?.let(navigation::cancelRouteRequest)
    requestedRouteId = null
    navigation.unregisterRouteProgressObserver(progressObserver)
    navigation.unregisterLocationObserver(locationObserver)
    navigation.unregisterArrivalObserver(arrivalObserver)
    navigation.unregisterRoutesObserver(routesObserver)
    navigation.getRerouteController()?.unregisterRerouteStateObserver(advisoryRerouteObserver)
    advisoryReroutePending = false
    navigation.setRerouteOptionsAdapter(null)
    navigation.setArrivalController()
    navigation.stopTripSession()
    navigation.setNavigationRoutes(emptyList())
  }

  private fun start(next: AndroidGuidanceRequest) {
    stop()
    val restricted = next.restrictedRoad.size >= 2 && next.exclusionPoints.size in 1..10000 &&
      (next.restrictedRoad + next.exclusionPoints).any {
        !it.latitude.isFinite() || kotlin.math.abs(it.latitude) > 90 ||
          !it.longitude.isFinite() || kotlin.math.abs(it.longitude) > 180
      }.not()
    val origin = AndroidRoutePoint().apply {
      latitude = next.originLatitude
      longitude = next.originLongitude
    }
    val stops = next.stops.map { stop ->
      AndroidRoutePoint().apply {
        latitude = stop.latitude
        longitude = stop.longitude
      }
    }
    try {
      val routeStops = if (restricted) stops.take(1) else stops
      val exclusions = next.exclusionPoints.take(50).joinToString(",") {
        val point = it.toPoint()
        "point(${point.longitude()} ${point.latitude()})"
      }
      val baseOptions = androidRouteOptions(origin, routeStops, next.preview)
      val options = if (restricted) baseOptions.toBuilder().exclude(exclusions).build() else baseOptions
      if (restricted) {
        navigation.setRerouteOptionsAdapter(object : RerouteOptionsAdapter {
          override fun onRouteOptions(routeOptions: RouteOptions): RouteOptions =
            routeOptions.toBuilder().exclude(exclusions).build()
        })
      }
      activeRequest = next
      arrived = false
      firstNearbyFix = null
      lastNearbyFix = null
      routePoints = emptyList()
      course = 0.0
      lastPosition = origin.toPoint()
      followLocation()
      guidance.visibility = GONE
      showSteps(false)
      lines.deleteAll()
      navigation.registerRouteProgressObserver(progressObserver)
      navigation.registerLocationObserver(locationObserver)
      navigation.registerArrivalObserver(arrivalObserver)
      navigation.registerRoutesObserver(routesObserver)
      navigation.getRerouteController()?.registerRerouteStateObserver(advisoryRerouteObserver)
      navigation.setArrivalController(object : ArrivalController {
        override fun navigateNextRouteLeg(routeLegProgress: RouteLegProgress): Boolean = false
      })
      var retriedWithoutExclusions = false
      requestedRouteId = navigation.requestRoutes(options, object : NavigationRouterCallback {
        override fun onCanceled(routeOptions: RouteOptions, routerOrigin: String) = Unit

        override fun onFailure(reasons: List<RouterFailure>, routeOptions: RouteOptions) {
          if (activeRequest === next && restricted && !retriedWithoutExclusions) {
            retriedWithoutExclusions = true
            requestedRouteId = navigation.requestRoutes(baseOptions, this)
            return
          }
          if (activeRequest === next) emit(next, "error", "Could not calculate directions. Try again.")
        }

        override fun onRoutesReady(routes: List<NavigationRoute>, routerOrigin: String) {
          if (activeRequest !== next) return
          val route = routes.sortedBy { conflictsWithRestriction(next, it) }.firstOrNull()
          if (route == null) {
            if (restricted && !retriedWithoutExclusions) {
              retriedWithoutExclusions = true
              requestedRouteId = navigation.requestRoutes(baseOptions, this)
              return
            }
            emit(next, "error", "No directions found. Try again.")
            return
          }
          if (!next.preview) {
            startGuidance(next, route)
            return
          }
          pendingRoutes = routes.sortedBy { conflictsWithRestriction(next, it) }
          val choices = pendingRoutes.mapIndexedNotNull { index, candidate ->
            val directions = candidate.directionsRoute
            val geometry = directions.geometry() ?: return@mapIndexedNotNull null
            val coordinates = LineString.fromPolyline(geometry, 6).coordinates()
            if (coordinates.size < 2) return@mapIndexedNotNull null
            mapOf(
              "index" to index, "seconds" to directions.duration(), "meters" to directions.distance(),
              "coordinates" to coordinates.map { mapOf("latitude" to it.latitude(), "longitude" to it.longitude()) },
              "steps" to directions.legs().orEmpty().flatMapIndexed { legIndex, leg ->
                leg.steps().orEmpty().map { step ->
                  mapOf("instruction" to step.maneuver()?.instruction().orEmpty(),
                    "roadName" to step.name().orEmpty(), "roadReference" to step.ref().orEmpty(),
                    "meters" to (step.distance() ?: 0.0), "legIndex" to legIndex)
                }
              },
            )
          }
          if (choices.isEmpty()) {
            stop()
            emit(next, "error", "No directions were found. Check your connection and try again.")
            return
          }
          onState(mapOf("requestId" to next.id, "stopId" to next.stopId, "state" to "preview", "choices" to choices))
        }
      })
    } catch (error: Exception) {
      stop()
      emit(next, "error", "Could not start Android navigation. Try again.")
    }
  }

  private fun conflictsWithRestriction(request: AndroidGuidanceRequest, route: NavigationRoute): Boolean {
    if (request.exclusionPoints.isEmpty()) return false
    val geometry = route.directionsRoute.geometry() ?: return true
    val points = LineString.fromPolyline(geometry, 6).coordinates()
    if (points.size < 2) return true
    return request.exclusionPoints.any {
      val point = it.toPoint()
      val closest = TurfMisc.nearestPointOnLine(point, points, "meters").geometry() as? Point
      closest == null || TurfMeasurement.distance(point, closest, "meters") <= 8
    }
  }

  private fun publishLegs(
    current: AndroidGuidanceRequest,
    state: String,
    route: NavigationRoute,
    remainingSeconds: Double? = null,
    remainingMeters: Double? = null,
  ) {
    val legs = route.directionsRoute.legs().orEmpty().zip(current.stops).mapIndexed { index, (leg, stop) ->
      mapOf(
        "stopId" to stop.id,
        "seconds" to (if (index == 0) remainingSeconds ?: leg.duration() else leg.duration()),
        "meters" to (if (index == 0) remainingMeters ?: leg.distance() else leg.distance()),
      )
    }
    emit(current, state, legs = legs)
  }

  private fun emit(
    current: AndroidGuidanceRequest,
    state: String,
    message: String = "",
    legs: List<Map<String, Any?>> = emptyList(),
  ) {
    onState(mapOf("requestId" to current.id, "stopId" to current.stopId, "state" to state, "message" to message, "legs" to legs))
  }
}

package expo.modules.freightiqnavigation

import android.content.Context
import android.widget.FrameLayout
import com.mapbox.geojson.Point
import com.mapbox.maps.CameraOptions
import com.mapbox.maps.CameraBoundsOptions
import com.mapbox.maps.EdgeInsets
import com.mapbox.maps.MapView
import com.mapbox.maps.Style
import com.mapbox.maps.plugin.annotation.annotations
import com.mapbox.maps.plugin.annotation.generated.CircleAnnotationOptions
import com.mapbox.maps.plugin.annotation.generated.createCircleAnnotationManager
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

class FreightIQOfflineDeliveryZoneView(context: Context, appContext: AppContext) :
  ExpoView(context, appContext) {
  private val offline = FreightIQOfflineRoute.get(context)
  private val map = MapView(context)
  private val markers = map.annotations.createCircleAnnotationManager()
  private var points = emptyList<Point>()
  private var maxZoom = FreightIQOfflineRoute.MAP_MAX_ZOOM.toDouble()
  private var destroyed = false

  init {
    addView(map, FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    map.mapboxMap.setBounds(CameraBoundsOptions.Builder().maxZoom(maxZoom).build())
    map.addOnLayoutChangeListener { _, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom ->
      if (right - left != oldRight - oldLeft || bottom - top != oldBottom - oldTop) fit()
    }
  }

  fun setDark(dark: Boolean) {
    map.mapboxMap.loadStyle(if (dark) Style.DARK else Style.LIGHT)
  }

  fun setPoints(value: List<AndroidRoutePoint>) {
    if (value.size != 2) return
    val next = value.map { it.toPoint() }
    if (points == next) return
    points = next
    updateZoom(false)
    markers.deleteAll()
    markers.create(points.zip(listOf("#168329", "#2563EB")).map { (point, color) ->
      CircleAnnotationOptions().withPoint(point).withCircleRadius(8.0)
        .withCircleColor(color).withCircleStrokeColor("#FFFFFF").withCircleStrokeWidth(2.0)
    })
    fit()
    offline.checkCloseup(next[1]) { available ->
      if (available && !destroyed && points === next) {
        updateZoom(true)
        fit()
      }
    }
  }

  private fun updateZoom(closeup: Boolean) {
    maxZoom = (if (closeup) FreightIQOfflineRoute.ZONE_MAX_ZOOM else FreightIQOfflineRoute.MAP_MAX_ZOOM).toDouble()
    map.mapboxMap.setBounds(CameraBoundsOptions.Builder().maxZoom(maxZoom).build())
  }

  private fun fit() {
    if (points.size != 2 || map.width <= 0 || map.height <= 0) return
    val padding = 36.0 * resources.displayMetrics.density
    val fittingPoints = points
    val fittingZoom = maxZoom
    map.mapboxMap.cameraForCoordinates(
      fittingPoints, CameraOptions.Builder().build(),
      EdgeInsets(padding, padding, padding, padding), fittingZoom, null,
    ) { options ->
      if (!destroyed && isAttachedToWindow && points === fittingPoints && maxZoom == fittingZoom) {
        map.mapboxMap.setCamera(options)
      }
    }
  }

  fun destroy() {
    destroyed = true
    map.onDestroy()
  }
}

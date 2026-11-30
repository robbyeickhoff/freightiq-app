import ExpoModulesCore

struct YardCoordinates: Record {
  @Field var embedded = false
  @Field var stopLatitude = 0.0
  @Field var stopLongitude = 0.0
  @Field var deliveryZoneLatitude = 0.0
  @Field var deliveryZoneLongitude = 0.0
}

public class FreightIQ3DYardViewModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FreightIQ3DYardView")

    Constant("is3DConfigured") {
      #if FREIGHTIQ_3D_YARD_VIEW
      return !(Bundle.main.object(forInfoDictionaryKey: "FreightIQGoogleMaps3DAPIKey") as? String ?? "").isEmpty
      #else
      return false
      #endif
    }

    View(FreightIQ3DYardView.self) {
      Events("onInitialized", "onError")

      Prop("coordinates") { (view: FreightIQ3DYardView, value: YardCoordinates) in
        view.setCoordinates(
          embedded: value.embedded,
          stopLatitude: value.stopLatitude,
          stopLongitude: value.stopLongitude,
          deliveryZoneLatitude: value.deliveryZoneLatitude,
          deliveryZoneLongitude: value.deliveryZoneLongitude
        )
      }

      Prop("resetToken") { (view: FreightIQ3DYardView, value: Int) in
        view.resetCamera(token: value)
      }
    }
  }
}

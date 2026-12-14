import { HelpGuide } from "@/components/help/HelpGuide";
import { Text, View } from "react-native";
import { useHelpGuideStyles } from "@/components/help/use-help-guide-styles";
import { MapButton } from "../MapButton";
import { MapIcon } from "../MapIcon";

export default function UsingTheMapContent() {
  const styles = useHelpGuideStyles();
  const sections = [
    {
      id: "findingYourself",
      title: "Locate Me",
      body: (
        <>
          <View style={styles.iconRow}>
            <View style={styles.iconLeft}>
              <MapIcon>◎</MapIcon>
            </View>

            <Text style={styles.stepText}>
              Tap Locate Me to center the map on your current location. The blue marker shows where
              you are, while the orange crosshair marks the map’s selected position.
            </Text>
          </View>
        </>
      ),
    },
    {
      id: "creatingStop",
      title: "Create a Stop",
      body: (
        <>
          <View style={styles.iconRow}>
            <View style={styles.iconLeft}>
              <MapIcon>＋</MapIcon>
            </View>

            <Text style={styles.stepText}>
              Move the orange crosshair to the customer’s location, then tap the plus control.
              Review the proposed name and address before confirming Create Stop Here.
            </Text>
          </View>
        </>
      ),
    },
    {
      id: "mapViews",
      title: "Map Views",
      body: (
        <>
          <View style={styles.iconRow}>
            <View style={styles.iconLeft}>
              <MapIcon>🛰</MapIcon>
            </View>

            <Text style={styles.stepText}>
              Switch between Standard and Satellite views. Standard follows FreightIQ’s Light or
              Dark appearance. Satellite imagery helps identify buildings, loading areas, access
              roads, and Delivery Zones.
            </Text>
          </View>
        </>
      ),
    },
    {
      id: "showStops",
      title: "Show Stops",
      body: (
        <>
          <View style={styles.exampleItem}>
            <View style={styles.buttonWrapper}>
              <MapButton>Show Stops</MapButton>
            </View>
            <Text style={styles.exampleText}>Loads every FreightIQ stop visible on the map.</Text>
          </View>

          <View style={styles.exampleItem}>
            <View style={styles.buttonWrapper}>
              <MapButton>Hide Stops</MapButton>
            </View>
            <Text style={styles.exampleText}>
              Removes FreightIQ stop pins for a cleaner map without deleting any stops.
            </Text>
          </View>
        </>
      ),
    },
    {
      id: "mapTools",
      title: "Offline Map Tools",
      body: (
        <>
          <View style={styles.iconRow}>
            <View style={styles.iconLeft}>
              <MapIcon>⚙︎</MapIcon>
            </View>

            <Text style={styles.stepText}>
              Tap Settings to deliberately save up to 50 stops from the current map view. A saved
              offline copy includes the stop location, Delivery Zone, Core Intel, and current Driver
              Reports. FreightIQ shows when each copy was saved. Use Manage Offline Stops to refresh
              or remove copies; ordinary map browsing does not add to this list.
            </Text>
          </View>
        </>
      ),
    },
  ];
  return (
    <HelpGuide
      title={"Using the Map"}
      intro={
        "The map control rail keeps the most important location, creation, view, and offline tools within easy reach."
      }
      sections={sections}
    />
  );
}

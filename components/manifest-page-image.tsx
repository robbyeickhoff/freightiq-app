import { useEffect, useState } from "react";
import { ActivityIndicator, type ImageStyle, Text, View } from "react-native";
import { Image } from "expo-image";
import { ImageManipulator, type ImageRef } from "expo-image-manipulator";
import { queueManifestImages } from "@/utils/manifest-photo-import";
import { manifestPhotoData, type ManifestPhoto } from "@/utils/manifest-storage";

// Decode one page at a time. Keep only the small native bitmap for each
// thumbnail, never a list of full-size data URLs or unprotected preview files.

export function ManifestPageImage({ userId, photo: { id, uri }, style, thumbnail = false }: {
  userId: string;
  photo: ManifestPhoto;
  style: ImageStyle;
  thumbnail?: boolean;
}) {
  const [image, setImage] = useState<ImageRef | null>();
  useEffect(() => {
    let active = true;
    let ref: ImageRef | undefined;
    setImage(undefined);
    void queueManifestImages(async () => {
      if (!active) return;
      const data = await manifestPhotoData(userId, { id, uri });
      if (!active) return;
      const context = ImageManipulator.manipulate(data);
      try {
        if (thumbnail) context.resize({ width: 300 });
        ref = await context.renderAsync();
        if (active) setImage(ref);
        else ref.release();
      } finally {
        context.release();
      }
    }).catch(() => { if (active) setImage(null); });
    return () => {
      active = false;
      ref?.release();
    };
  }, [id, uri, userId, thumbnail]);

  if (!image) {
    return (
      <View style={[style, { alignItems: "center", justifyContent: "center", backgroundColor: "#222" }]}>
        {image === null ? <Text style={{ color: "#fff" }}>Page unavailable</Text> : <ActivityIndicator />}
      </View>
    );
  }
  return (
    <Image source={image} cachePolicy="none" style={style} contentFit={thumbnail ? "cover" : "contain"}
      accessibilityLabel={thumbnail ? undefined : "Selected manifest photo"} />
  );
}

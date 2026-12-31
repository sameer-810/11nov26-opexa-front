import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';

export class CaptureError extends Error {}

// Current GPS position. "mocked" is true when Android reports a fake-location app.
export async function currentPosition() {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') throw new CaptureError('Allow location access to mark attendance.');
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracy: pos.coords.accuracy ?? 9999,
    mocked: Boolean((pos as unknown as { mocked?: boolean }).mocked),
  };
}

type Point = { lat: number; lng: number };
export function metresBetween(a: Point, b: Point) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.sqrt(h)));
}

// Follows the person while the screen is open, to move their dot on the map. Nothing is saved or sent. Never asks for
// permission by itself. Returns the function that stops it.
export function followPosition(onMove: (p: Point) => void): () => void {
  let stopped = false;
  let sub: { remove: () => void } | undefined;
  const stop = () => { try { sub?.remove(); } catch { /* expo-location's web unsubscribe can throw */ } };
  void (async () => {
    try {
      if ((await Location.getForegroundPermissionsAsync()).status !== 'granted') return;
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 5 },
        (p) => { if (!stopped) onMove({ lat: p.coords.latitude, lng: p.coords.longitude }); });
      if (stopped) stop();
    } catch { /* no live dot; checking in still reads the position itself */ }
  })();
  return () => { stopped = true; stop(); };
}

// How far the person is from a place, when they already allowed their location; null when it is not known. Never asks.
export async function metresFrom(places: { lat: number; lng: number }[]): Promise<number[] | null> {
  try {
    if ((await Location.getForegroundPermissionsAsync()).status !== 'granted') return null;
    const { latitude, longitude } = (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })).coords;
    return places.map((p) => metresBetween({ lat: latitude, lng: longitude }, p));
  } catch {
    return null;
  }
}

// Front-camera selfie, shrunk to ~480 px so it uploads quickly on site networks.
export async function takeSelfie(): Promise<Blob | { uri: string; name: string; type: string }> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (perm.status !== 'granted') throw new CaptureError('Allow camera access to take the attendance selfie.');
  const shot = await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.front, quality: 0.6, allowsEditing: false, mediaTypes: ['images'] });
  if (shot.canceled || !shot.assets?.[0]) throw new CaptureError('Selfie was not taken.');
  const small = await ImageManipulator.manipulateAsync(shot.assets[0].uri, [{ resize: { width: 480 } }], { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG });
  if (Platform.OS === 'web') return (await fetch(small.uri)).blob();
  return { uri: small.uri, name: 'selfie.jpg', type: 'image/jpeg' };
}

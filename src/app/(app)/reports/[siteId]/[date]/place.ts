import type { Place } from "@/features/operations/domain/entry";

/** Asks the browser where this device is. Null if refused, unavailable, or the page is not on HTTPS or localhost. */
export function currentPlace(): Promise<Place | null> {
  if (!navigator.geolocation || !window.isSecureContext) return Promise.resolve(null);
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    ),
  );
}

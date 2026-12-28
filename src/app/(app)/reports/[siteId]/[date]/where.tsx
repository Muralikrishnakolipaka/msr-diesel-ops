import type { Place } from "@/features/operations/domain/entry";

/** Where someone said they were. The phone reports it, so treat it as a guide, not proof. */
export function Where({ place }: { place: Place }) {
  const at = `${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}`;
  return (
    <p className="hint">
      Sent from about {at} (within {place.accuracy} m).{" "}
      <a href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=15/${place.lat}/${place.lng}`} target="_blank" rel="noreferrer noopener">
        See on a map
      </a>
    </p>
  );
}

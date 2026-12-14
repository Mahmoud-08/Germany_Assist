import { MapPin } from 'lucide-react';
import type { ContentPlace } from '../api/client';
import { ContentSourceNote } from './ContentSourceNote';
import { LinkedText } from './LinkedText';

// More than this many (the Foreign Ministry offices) start folded, so a step stays readable.
const ALWAYS_OPEN = 3;

// Where to go (GM-65). A place is a link to its own Google Maps listing, so no address is typed
// out here. Not on the map = we say who to ask. Every place has its own source.
export function PlaceList({ places }: { places: ContentPlace[] }) {
  if (places.length === 0) return null;

  const list = (
    <ul className="rows">
      {places.map((place) => (
        <PlaceRow key={place.name} place={place} />
      ))}
    </ul>
  );

  if (places.length <= ALWAYS_OPEN) return list;
  return (
    <details>
      <summary className="cursor-pointer underline decoration-dotted underline-offset-4">
        Show locations ({places.length} places)
      </summary>
      <div className="mt-3">{list}</div>
    </details>
  );
}

function PlaceRow({ place }: { place: ContentPlace }) {
  return (
    <li>
      {place.map_url ? (
        <a
          href={place.map_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-start gap-1 self-start underline"
        >
          <MapPin size={16} aria-hidden className="mt-1 shrink-0" />
          <strong>{place.name}</strong>
        </a>
      ) : (
        <strong>{place.name}</strong>
      )}
      {/* Arabic for the taxi driver and the signs at the door. */}
      <span lang="ar" dir="rtl">
        {place.name_ar}
      </span>
      {!place.map_url && <span>Location not known.</span>}
      {place.ask && (
        <span>
          <LinkedText text={place.ask} />
        </span>
      )}
      {place.hours && <span className="card-meta">{place.hours}</span>}
      <ContentSourceNote source={place.source} />
    </li>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { AlertCircle, ExternalLink, LocateFixed, MapPin, Navigation, Star } from 'lucide-react';
import type { MapsSearchResponse } from '../types/search';

interface MapsPlacesViewProps {
  query: string;
}

interface InteractivePlace {
  id: string;
  name: string;
  address: string;
  position: { lat: number; lng: number };
  rating?: number;
  ratingCount?: number;
  mapsUri?: string;
}

const DEFAULT_CENTER = { lat: 37.7749, lng: -122.4194 };

interface AdvancedMarkerInstance {
  position?: unknown;
}

interface PlaceMarkerProps {
  place: InteractivePlace;
  isSelected: boolean;
  onSelect: () => void;
  onClose: () => void;
}

function PlaceMarker({
  place,
  isSelected,
  onSelect,
  onClose,
}: PlaceMarkerProps) {
  const [marker, setMarker] = useState<AdvancedMarkerInstance | null>(null);
  const refCallback = useCallback((m: unknown) => {
    setMarker((m as AdvancedMarkerInstance | null) ?? null);
  }, []);

  return (
    <>
      <AdvancedMarker
        ref={refCallback}
        position={place.position}
        title={place.name}
        onClick={onSelect}
      >
        <Pin
          background={isSelected ? '#1D4ED8' : '#0F172A'}
          borderColor="#FFFFFF"
          glyphColor="#FFFFFF"
          scale={isSelected ? 1.2 : 1}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow
          anchor={marker as unknown as Parameters<typeof InfoWindow>[0]['anchor']}
          onCloseClick={onClose}
          maxWidth={260}
        >
          <div className="text-stone-900 p-0.5">
            <div className="font-semibold text-sm leading-snug">{place.name}</div>
            {place.address && (
              <div className="text-xs text-stone-600 mt-1">{place.address}</div>
            )}
            {place.rating !== undefined && (
              <div className="text-xs text-stone-700 mt-1 flex items-center gap-1 tabular-nums">
                <Star className="w-3 h-3 text-amber-500 fill-amber-500" aria-hidden="true" />
                <span>{place.rating.toFixed(1)}</span>
                {place.ratingCount !== undefined && (
                  <span className="text-stone-500">({place.ratingCount})</span>
                )}
              </div>
            )}
            {place.mapsUri && (
              <a
                href={place.mapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline mt-2"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function InteractivePlacesController({
  query,
  userCoords,
  selectedPlaceId,
  onSelectPlace,
  onPlacesLoaded,
}: {
  query: string;
  userCoords: { lat: number; lng: number } | null;
  selectedPlaceId: string | null;
  onSelectPlace: (id: string | null) => void;
  onPlacesLoaded: (places: InteractivePlace[]) => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const [places, setPlaces] = useState<InteractivePlace[]>([]);

  useEffect(() => {
    if (!placesLib || !query.trim()) return;
    let cancelled = false;

    async function searchPlaces() {
      try {
        const request = {
          textQuery: query,
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'rating',
            'userRatingCount',
            'googleMapsURI',
          ],
          maxResultCount: 10,
          ...(userCoords
            ? {
                locationBias: {
                  center: userCoords,
                  radius: 20000,
                },
              }
            : {}),
        };

        const placesApi = placesLib as unknown as {
          Place: {
            searchByText: (req: typeof request) => Promise<{
              places?: Array<{
                id?: string;
                displayName?: string;
                formattedAddress?: string;
                location?: { lat: () => number; lng: () => number };
                rating?: number;
                userRatingCount?: number;
                googleMapsURI?: string;
              }>;
            }>;
          };
        };

        const { places: found } = await placesApi.Place.searchByText(request);
        if (cancelled) return;

        const mapped: InteractivePlace[] = [];
        for (const p of found ?? []) {
          if (!p.location) continue;
          mapped.push({
            id: p.id || `${p.location.lat()}-${p.location.lng()}`,
            name: p.displayName || 'Place',
            address: p.formattedAddress || '',
            position: { lat: p.location.lat(), lng: p.location.lng() },
            rating: p.rating ?? undefined,
            ratingCount: p.userRatingCount ?? undefined,
            mapsUri: p.googleMapsURI ?? undefined,
          });
        }

        setPlaces(mapped);
        onPlacesLoaded(mapped);

        if (map && mapped.length > 0) {
          if (mapped.length === 1) {
            map.panTo(mapped[0].position);
            map.setZoom(14);
          } else {
            const gMaps = (
              window as unknown as {
                google?: {
                  maps?: {
                    LatLngBounds: new () => {
                      extend: (pos: { lat: number; lng: number }) => void;
                    };
                  };
                };
              }
            ).google?.maps;
            if (gMaps?.LatLngBounds) {
              const bounds = new gMaps.LatLngBounds();
              mapped.forEach((m) => bounds.extend(m.position));
              map.fitBounds(bounds as unknown as Parameters<typeof map.fitBounds>[0], 48);
            }
          }
        }
      } catch {
        // Places library search errors are handled gracefully while grounded places remain visible
      }
    }

    void searchPlaces();
    return () => {
      cancelled = true;
    };
  }, [placesLib, map, query, userCoords, onPlacesLoaded]);

  return (
    <>
      {places.map((p) => (
        <PlaceMarker
          key={p.id}
          place={p}
          isSelected={selectedPlaceId === p.id}
          onSelect={() => onSelectPlace(p.id)}
          onClose={() => onSelectPlace(null)}
        />
      ))}
    </>
  );
}

function MapSurface({
  query,
  userCoords,
  selectedPlaceId,
  onSelectPlace,
  onPlacesLoaded,
}: {
  query: string;
  userCoords: { lat: number; lng: number } | null;
  selectedPlaceId: string | null;
  onSelectPlace: (id: string | null) => void;
  onPlacesLoaded: (places: InteractivePlace[]) => void;
}) {
  const status = useApiLoadingStatus();

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="h-[420px] rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B] flex flex-col items-center justify-center p-6 text-center">
        <MapPin className="w-8 h-8 text-stone-400 dark:text-zinc-500 mb-3" aria-hidden="true" />
        <p className="text-sm font-medium text-stone-900 dark:text-zinc-100">
          Interactive map could not be loaded
        </p>
        <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400 max-w-sm">
          Verify your Google Maps Platform API key configuration or quota limits. Grounded place links remain accessible below.
        </p>
      </div>
    );
  }

  return (
    <div className="h-[420px] w-full rounded-xl overflow-hidden border border-stone-200 dark:border-zinc-800 bg-stone-100 dark:bg-zinc-900">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={userCoords || DEFAULT_CENTER}
        defaultZoom={12}
        gestureHandling="greedy"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <InteractivePlacesController
          query={query}
          userCoords={userCoords}
          selectedPlaceId={selectedPlaceId}
          onSelectPlace={onSelectPlace}
          onPlacesLoaded={onPlacesLoaded}
        />
      </GoogleMap>
    </div>
  );
}

function renderGroundedAnswerLines(text: string): React.ReactNode {
  const lines = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line, i) => {
    const clean = line.replace(/^[-*•]\s+/, '');
    const parts = clean.split(/(\*\*[^*]+\*\*)/g);
    const content = parts.map((p, idx) =>
      p.startsWith('**') && p.endsWith('**') ? (
        <strong key={idx} className="font-semibold text-stone-900 dark:text-zinc-100">
          {p.slice(2, -2)}
        </strong>
      ) : (
        <React.Fragment key={idx}>{p}</React.Fragment>
      )
    );
    if (/^[-*•]\s+/.test(line)) {
      return (
        <div key={i} className="flex items-start gap-2.5">
          <span className="mt-2 w-1.5 h-1.5 rounded-full bg-stone-400 dark:bg-zinc-500 shrink-0" />
          <p>{content}</p>
        </div>
      );
    }
    return <p key={i}>{content}</p>;
  });
}

export function MapsPlacesView({ query }: MapsPlacesViewProps) {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [groundedData, setGroundedData] = useState<MapsSearchResponse | null>(null);
  const [groundedError, setGroundedError] = useState<string | null>(null);
  const [isGroundingLoading, setIsGroundingLoading] = useState(false);

  const [interactivePlaces, setInteractivePlaces] = useState<InteractivePlace[]>([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);

  const handlePlacesLoaded = useCallback((list: InteractivePlace[]) => {
    setInteractivePlaces(list);
    setSelectedPlaceId(list[0]?.id ?? null);
  }, []);

  const fetchMapsGrounding = useCallback(
    async (coords: { lat: number; lng: number } | null) => {
      if (!query.trim()) return;
      setIsGroundingLoading(true);
      setGroundedError(null);
      try {
        const res = await fetch('/api/maps-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query,
            ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
          }),
        });
        const payload = await res.json();
        if (!res.ok) {
          throw new Error(payload?.error || 'Google Maps grounding failed.');
        }
        setGroundedData(payload as MapsSearchResponse);
      } catch (err: unknown) {
        setGroundedError(
          err instanceof Error ? err.message : 'Unable to retrieve Google Maps data.'
        );
      } finally {
        setIsGroundingLoading(false);
      }
    },
    [query]
  );

  useEffect(() => {
    void fetchMapsGrounding(userCoords);
  }, [fetchMapsGrounding, userCoords]);

  function requestGeolocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { timeout: 6000 }
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-zinc-400">
          <Navigation className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
          <span>Interactive Google Maps &amp; Maps Grounding</span>
          {userCoords && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Near {userCoords.lat.toFixed(3)}, {userCoords.lng.toFixed(3)}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={requestGeolocation}
          disabled={locating}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B] text-stone-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
        >
          <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{locating ? 'Locating…' : userCoords ? 'Update location' : 'Use my location'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          {mapsApiKey ? (
            <APIProvider apiKey={mapsApiKey} libraries={['places', 'marker']}>
              <MapSurface
                query={query}
                userCoords={userCoords}
                selectedPlaceId={selectedPlaceId}
                onSelectPlace={setSelectedPlaceId}
                onPlacesLoaded={handlePlacesLoaded}
              />
            </APIProvider>
          ) : (
            <div className="h-[320px] rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#14161B] flex flex-col items-center justify-center p-6 text-center">
              <MapPin className="w-7 h-7 text-stone-400 dark:text-zinc-500 mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-stone-800 dark:text-zinc-200">
                Google Maps API key not detected
              </p>
              <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
                Set <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> to render the interactive map canvas.
              </p>
            </div>
          )}

          {interactivePlaces.length > 0 && (
            <div className="bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl divide-y divide-stone-200/80 dark:divide-zinc-800/80">
              {interactivePlaces.map((place) => {
                const selected = selectedPlaceId === place.id;
                return (
                  <div
                    key={place.id}
                    className={`p-4 flex items-start justify-between gap-4 transition-colors ${
                      selected ? 'bg-blue-50/60 dark:bg-blue-950/20' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPlaceId(place.id)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                        {place.name}
                      </div>
                      {place.address && (
                        <div className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
                          {place.address}
                        </div>
                      )}
                      {place.rating !== undefined && (
                        <div className="mt-1.5 inline-flex items-center gap-1 text-xs text-stone-700 dark:text-zinc-300 tabular-nums">
                          <Star className="w-3 h-3 text-amber-500 fill-amber-500" aria-hidden="true" />
                          <span>{place.rating.toFixed(1)}</span>
                          {place.ratingCount !== undefined && (
                            <span className="text-stone-400 dark:text-zinc-500">
                              ({place.ratingCount} reviews)
                            </span>
                          )}
                        </div>
                      )}
                    </button>

                    {place.mapsUri && (
                      <a
                        href={place.mapsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-stone-200 dark:border-zinc-700 text-blue-700 dark:text-blue-400 hover:bg-stone-50 dark:hover:bg-zinc-800 shrink-0 whitespace-nowrap"
                      >
                        <span>Directions</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Google Maps Grounding AI Panel */}
        <div className="lg:col-span-5 space-y-5">
          {isGroundingLoading && (
            <div className="bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl p-5 space-y-3 animate-pulse">
              <div className="h-3 w-40 bg-stone-200 dark:bg-zinc-800 rounded" />
              <div className="h-4 w-full bg-stone-200 dark:bg-zinc-800 rounded" />
              <div className="h-4 w-5/6 bg-stone-200 dark:bg-zinc-800 rounded" />
              <div className="h-4 w-2/3 bg-stone-200 dark:bg-zinc-800 rounded" />
            </div>
          )}

          {!isGroundingLoading && groundedError && (
            <div className="bg-white dark:bg-[#14161B] border border-amber-200 dark:border-amber-900/50 rounded-xl p-5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">Google Maps Grounding unavailable</p>
                <p className="mt-1 opacity-90">{groundedError}</p>
              </div>
            </div>
          )}

          {!isGroundingLoading && groundedData && (
            <>
              {groundedData.answerMarkdown && (
                <section className="bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl p-5">
                  <div className="text-xs font-medium text-stone-500 dark:text-zinc-400 pb-3 mb-3 border-b border-stone-200/80 dark:border-zinc-800/80 flex items-center justify-between">
                    <span>Maps Grounding Summary</span>
                    <span className="tabular-nums">
                      {(groundedData.durationMs / 1000).toFixed(2)}s
                    </span>
                  </div>
                  <div className="space-y-2.5 text-sm leading-relaxed text-stone-700 dark:text-zinc-300">
                    {renderGroundedAnswerLines(groundedData.answerMarkdown)}
                  </div>
                </section>
              )}

              {groundedData.places.length > 0 && (
                <section className="bg-white dark:bg-[#14161B] border border-stone-200 dark:border-zinc-800 rounded-xl p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 mb-3">
                    Grounded Google Maps Places
                  </h3>
                  <ul className="divide-y divide-stone-200/80 dark:divide-zinc-800/80">
                    {groundedData.places.map((p) => (
                      <li key={p.uri} className="py-3 first:pt-0 last:pb-0">
                        <a
                          href={p.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          <span>{p.title}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        </a>
                        {p.reviewSnippets && p.reviewSnippets.length > 0 && (
                          <div className="mt-1.5 space-y-1">
                            {p.reviewSnippets.map((snippet, idx) => (
                              <p
                                key={idx}
                                className="text-xs text-stone-600 dark:text-zinc-400 italic"
                              >
                                &ldquo;{snippet}&rdquo;
                              </p>
                            ))}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

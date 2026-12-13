import { useEffect, useState } from 'react';
import { Bike, Phone, Truck } from 'lucide-react';
import { api } from '@/services/api';
import { timeAgo } from '@/components/dashboard';

interface Tracking {
  active: boolean;
  kind?: 'pickup' | 'delivery';
  rider?: { name: string; phone: string | null };
  startedAt?: string | null;
  location?: { lat: number; lng: number; at: string } | null;
}

/**
 * Map for one point. With VITE_GOOGLE_MAPS_EMBED_KEY set it uses the official Google Maps
 * Embed API; without a key it uses OpenStreetMap, which is free and needs no key.
 */
function mapSrc(lat: number, lng: number) {
  const key = import.meta.env.VITE_GOOGLE_MAPS_EMBED_KEY;
  if (key) return `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${lat},${lng}&zoom=16`;
  const d = 0.006;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d},${lng + d},${lat + d}&layer=mapnik&marker=${lat},${lng}`;
}

/**
 * Shows where the rider is while they are on the way. Only appears during an active trip,
 * and checks again every 15 seconds.
 */
export function RiderTracking({ orderId, status, onArrived }: { orderId: string; status: string; onArrived?: () => void }) {
  const watch = status === 'awaiting_handover' || status === 'out_for_delivery';
  const [t, setT] = useState<Tracking | null>(null);

  useEffect(() => {
    if (!watch) { setT(null); return; }
    let stop = false;
    let wasActive = false;
    const load = () =>
      api<Tracking>(`/tracking/${orderId}`)
        .then((r) => {
          if (stop) return;
          // The trip just ended: refresh the order so the new step shows.
          if (wasActive && !r.active) onArrived?.();
          wasActive = r.active;
          setT(r);
        })
        .catch(() => undefined);
    void load();
    const id = setInterval(load, 15_000);
    return () => { stop = true; clearInterval(id); };
  }, [orderId, watch, onArrived]);

  if (!t?.active) return null;
  const Icon = t.kind === 'pickup' ? Bike : Truck;
  return (
    <section className="overflow-hidden rounded-[28px] bg-white ring-2 ring-orange-300">
      <div className="flex flex-wrap items-center gap-4 p-5 sm:p-6">
        <span className="relative grid size-12 place-items-center rounded-2xl bg-orange-400 text-teal-950">
          <Icon className="size-6" />
          <span className="absolute -right-1 -top-1 size-3 rounded-full bg-teal-500 ring-2 ring-white animate-led" />
        </span>
        <div className="min-w-48 flex-1">
          <h2 className="font-display text-xl font-bold">{t.rider?.name} is on the way {t.kind === 'pickup' ? 'to pick up your clothes' : 'with your clothes'}</h2>
          <p className="text-sm text-ink-soft">{t.location ? `Location updated ${timeAgo(t.location.at)}.` : 'The map will show as soon as we get their location.'}</p>
        </div>
        {t.rider?.phone && <a href={`tel:${t.rider.phone}`} className="btn btn-ghost"><Phone className="size-4" />Call rider</a>}
      </div>
      {t.location && (
        <iframe
          title="Where the rider is now"
          className="h-72 w-full border-0 sm:h-80"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          src={mapSrc(t.location.lat, t.location.lng)}
        />
      )}
      {t.location && (
        <div className="flex justify-end px-5 py-3">
          <a href={`https://www.google.com/maps/search/?api=1&query=${t.location.lat},${t.location.lng}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-teal-700 hover:underline">Open in Google Maps</a>
        </div>
      )}
    </section>
  );
}

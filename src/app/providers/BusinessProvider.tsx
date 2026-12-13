import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Service } from '@shared/catalog';
import { DEFAULT_SERVICES } from '@shared/catalog';
import { DEFAULT_SETTINGS, toPublicSettings, type PublicSettings } from '@shared/settings';
import { api } from '@/services/api';

interface BusinessValue {
  settings: PublicSettings;
  services: Service[];
  ready: boolean;
  refresh: () => void;
}

const BusinessContext = createContext<BusinessValue | null>(null);

/** Public business info and the live service catalogue, shared by every page. */
export function BusinessProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<PublicSettings>(toPublicSettings(DEFAULT_SETTINGS));
  const [services, setServices] = useState<Service[]>(DEFAULT_SERVICES);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(() => {
    Promise.all([api<PublicSettings>('/settings/public'), api<Service[]>('/services')])
      .then(([s, list]) => {
        setSettings(s);
        setServices(list);
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return <BusinessContext.Provider value={{ settings, services, ready, refresh }}>{children}</BusinessContext.Provider>;
}

export function useBusiness() {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error('useBusiness must be used inside BusinessProvider');
  return ctx;
}

export function whatsappLink(number: string | null, text?: string) {
  if (!number) return null;
  const digits = number.replace(/\D/g, '').replace(/^0/, '234');
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

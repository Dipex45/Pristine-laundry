export interface JobDTO {
  kind: 'pickup' | 'delivery';
  id: string;
  date: string;
  slot: { id: string; label: string; start: string; end: string } | null;
  status: 'scheduled' | 'assigned' | 'in_progress' | 'done' | 'cancelled';
  acceptedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  note: string | null;
  receivedBy: string | null;
  rider: { id: string; name: string } | null;
  order: {
    id: string;
    number: string;
    status: string;
    customer: { name: string; phone: string | null };
    address: string | null;
    landmark: string | null;
    area: string | null;
    instructions: string | null;
    balanceKobo: number | null;
  };
}

export const JOB_STATUS: Record<JobDTO['status'], { label: string; cls: string }> = {
  scheduled: { label: 'No rider yet', cls: 'bg-orange-100 text-orange-700' },
  assigned: { label: 'Rider given', cls: 'bg-teal-50 text-teal-800' },
  in_progress: { label: 'On the way', cls: 'bg-orange-400 text-teal-950' },
  done: { label: 'Done', cls: 'bg-teal-700 text-white' },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-600' },
};

export function mapsLink(address: string | null, landmark: string | null, area: string | null) {
  const q = [address, landmark, area, 'Ile-Ife, Osun State, Nigeria'].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function to12(hm: string) {
  const [h, m] = hm.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h >= 12 ? 'pm' : 'am'}`;
}

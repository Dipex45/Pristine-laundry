import { PortalHeader } from '@/app/layouts/PortalLayout';
import { EmptyState, ModulePage } from '@/components/dashboard';
import { OrderRow } from '@/pages/customer/Customer';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/app/providers/AuthProvider';
import { can } from '@shared/roles';
import { usePageTitle } from '@/lib/usePageTitle';
import type { OrderDTO } from '@/types/order';

const FLOOR = ['received', 'inspection', 'payment_confirmed', 'processing', 'quality_inspection', 'packaging'];

export function StaffHome() {
  usePageTitle('Staff');
  const { user } = useAuth();
  const canSee = can(user!.roles, 'orders.view_all');
  const { data, loading } = useApi<OrderDTO[]>(canSee ? '/orders' : null);
  const jobs = (data ?? []).filter((o) => FLOOR.includes(o.status));
  return (
    <div>
      <PortalHeader title="Laundry floor" intro="Orders currently in the shop, from inspection to packaging." />
      {!canSee ? (
        <EmptyState title="Your jobs are in My jobs" body="Open My jobs to see your pickups and deliveries." action={{ to: "/staff/assignments", label: "Open My jobs" }} />
      ) : loading ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : jobs.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">{jobs.map((o) => <OrderRow key={o.id} o={o} to={`/admin/orders/${o.id}`} />)}</ul>
      ) : <EmptyState title="Nothing on the floor" body="Orders appear here once they are received at the shop." />}
    </div>
  );
}

export { StaffJobs as StaffAssignments } from './Jobs';

export const ROLES = [
  'owner',
  'branch_manager',
  'receptionist',
  'laundry_operator',
  'pickup_rider',
  'delivery_rider',
  'accountant',
  'customer',
  'corporate_customer',
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner / Super Admin',
  branch_manager: 'Branch Manager',
  receptionist: 'Receptionist',
  laundry_operator: 'Laundry Operator',
  pickup_rider: 'Pickup Rider',
  delivery_rider: 'Delivery Rider',
  accountant: 'Accountant',
  customer: 'Customer',
  corporate_customer: 'Corporate Customer',
};

export type Permission =
  | 'orders.view_all'
  | 'orders.update_status'
  | 'orders.edit_price'
  | 'bookings.approve'
  | 'customers.view'
  | 'services.manage'
  | 'pricing.manage'
  | 'payments.view'
  | 'payments.record'
  | 'refunds.approve'
  | 'reports.financial'
  | 'staff.manage'
  | 'settings.manage'
  | 'content.manage'
  | 'audit.view'
  | 'logistics.assigned'
  | 'logistics.manage'
  | 'branches.manage';

const ALL: Permission[] = [
  'orders.view_all', 'orders.update_status', 'orders.edit_price', 'bookings.approve', 'customers.view',
  'services.manage', 'pricing.manage', 'payments.view', 'payments.record', 'refunds.approve',
  'reports.financial', 'staff.manage', 'settings.manage', 'content.manage', 'audit.view',
  'logistics.assigned', 'logistics.manage', 'branches.manage',
];

/**
 * Critical rules from the spec are enforced by omission: riders never get orders.edit_price,
 * operators never get payments.record, only owner/accountant can see financial reports, and
 * only the owner approves refunds until the owner delegates it.
 */
export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  owner: ALL,
  branch_manager: ['orders.view_all', 'orders.update_status', 'orders.edit_price', 'bookings.approve', 'customers.view', 'payments.view', 'logistics.assigned', 'logistics.manage'],
  receptionist: ['orders.view_all', 'bookings.approve', 'customers.view', 'orders.update_status', 'logistics.manage'],
  laundry_operator: ['orders.view_all', 'orders.update_status'],
  pickup_rider: ['logistics.assigned'],
  delivery_rider: ['logistics.assigned'],
  accountant: ['payments.view', 'payments.record', 'reports.financial', 'orders.view_all'],
  customer: [],
  corporate_customer: [],
};

export function can(roles: readonly Role[], permission: Permission): boolean {
  return roles.some((r) => ROLE_PERMISSIONS[r].includes(permission));
}

export function isStaff(roles: readonly Role[]): boolean {
  return roles.some((r) => r !== 'customer' && r !== 'corporate_customer');
}

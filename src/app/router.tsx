import { lazy, Suspense, type ComponentType } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import {
  BadgePercent, Bell, Bike, Building2, CalendarDays, ClipboardCheck, CreditCard, FileClock, Gift, Home, LayoutDashboard,
  ListOrdered, MapPin, MessageSquareWarning, Newspaper, Package, PackageCheck, Receipt, RotateCcw, Settings, Shirt, Star,
  Tags, Truck, User, UserCog, Users, Wallet, BarChart3, Repeat, Share2, Crown,
} from 'lucide-react';
import { PublicLayout } from './layouts/PublicLayout';
import { PortalLayout, type NavGroup } from './layouts/PortalLayout';
import { isStaff } from '@shared/roles';
import Home_ from '@/pages/public/Home';

type Mod = Record<string, ComponentType>;
function lazyNamed(loader: () => Promise<Mod>, name: string) {
  return lazy(() => loader().then((m) => ({ default: m[name] })));
}

const pub = () => import('@/pages/public/Info') as unknown as Promise<Mod>;
const svc = () => import('@/pages/public/Services') as unknown as Promise<Mod>;
const auth = () => import('@/pages/auth/Auth') as unknown as Promise<Mod>;
const cust = () => import('@/pages/customer/Customer') as unknown as Promise<Mod>;
const adm = () => import('@/pages/admin/Admin') as unknown as Promise<Mod>;
const stf = () => import('@/pages/staff/Staff') as unknown as Promise<Mod>;

const L = (loader: () => Promise<Mod>, name: string) => {
  const C = lazyNamed(loader, name);
  return <C />;
};

const Pricing = lazy(() => import('@/pages/public/Pricing'));
const Book = lazy(() => import('@/pages/public/Book'));
const NotFound = lazy(() => import('@/pages/public/NotFound'));
const ReceiptPage = lazy(() => import('@/pages/Receipt'));

const customerNav: NavGroup[] = [
  { items: [
    { to: '/customer/dashboard', label: 'Home', icon: LayoutDashboard },
    { to: '/customer/orders', label: 'My orders', icon: ListOrdered },
    { to: '/customer/payments', label: 'Payments', icon: CreditCard },
  ] },
  { title: 'Extras', items: [
    { to: '/customer/subscriptions', label: 'Monthly plans', icon: Crown },
    { to: '/customer/loyalty', label: 'Rewards', icon: Gift },
    { to: '/customer/referrals', label: 'Refer a friend', icon: Share2 },
  ] },
  { title: 'Account', items: [
    { to: '/customer/addresses', label: 'My addresses', icon: MapPin },
    { to: '/customer/notifications', label: 'Updates', icon: Bell },
    { to: '/customer/support', label: 'Help', icon: MessageSquareWarning },
    { to: '/customer/profile', label: 'Profile', icon: User },
  ] },
];

const adminNav: NavGroup[] = [
  { title: 'Operations', items: [
    { to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/admin/orders', label: 'Orders', icon: Package },
    { to: '/admin/bookings', label: 'Booking approvals', icon: ClipboardCheck },
    { to: '/admin/pickups', label: 'Pickups', icon: Bike },
    { to: '/admin/deliveries', label: 'Deliveries', icon: Truck },
    { to: '/admin/riders', label: 'Riders', icon: MapPin },
    { to: '/admin/calendar', label: 'Calendar', icon: CalendarDays },
    { to: '/staff/assignments', label: 'My jobs (rider)', icon: Truck },
  ] },
  { title: 'Customers', items: [
    { to: '/admin/customers', label: 'Customers', icon: Users },
    { to: '/admin/corporate', label: 'Corporate', icon: Building2 },
    { to: '/admin/reviews', label: 'Reviews', icon: Star },
  ] },
  { title: 'Catalogue & growth', items: [
    { to: '/admin/services', label: 'Services', icon: Shirt },
    { to: '/admin/pricing', label: 'Pricing', icon: Tags },
    { to: '/admin/promotions', label: 'Promotions', icon: BadgePercent },
    { to: '/admin/subscriptions', label: 'Subscriptions', icon: Repeat },
    { to: '/admin/loyalty', label: 'Loyalty', icon: Gift },
    { to: '/admin/referrals', label: 'Referrals', icon: Share2 },
  ] },
  { title: 'Finance', items: [
    { to: '/admin/payments', label: 'Payments', icon: Wallet },
    { to: '/admin/refunds', label: 'Refunds', icon: RotateCcw },
    { to: '/admin/expenses', label: 'Expenses', icon: Receipt },
    { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  ] },
  { title: 'Business', items: [
    { to: '/admin/staff', label: 'Staff', icon: UserCog },
    { to: '/admin/branches', label: 'Branches', icon: Home },
    { to: '/admin/content', label: 'Website content', icon: Newspaper },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
    { to: '/admin/audit-logs', label: 'Audit logs', icon: FileClock },
  ] },
];

const staffNav: NavGroup[] = [
  { items: [
    { to: '/staff', label: 'Laundry floor', icon: PackageCheck },
    { to: '/staff/assignments', label: 'My jobs', icon: Bike },
  ] },
];

const Fallback = () => <div className="grid min-h-[50vh] place-items-center"><span className="size-10 animate-spin rounded-full border-4 border-teal-200 border-t-teal-700" /></div>;
const S = () => <Suspense fallback={<Fallback />}><Outlet /></Suspense>;

const adminPages = ['corporate', 'pickups', 'deliveries', 'riders', 'calendar', 'staff', 'payments', 'refunds', 'subscriptions', 'loyalty', 'referrals', 'promotions', 'reviews', 'reports', 'expenses', 'branches', 'content'];
const pascal = (s: string) => s.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [{
      element: <S />,
      children: [
        { index: true, element: <Home_ /> },
        { path: 'about', element: L(pub, 'AboutPage') },
        { path: 'services', element: L(svc, 'ServicesPage') },
        { path: 'services/:slug', element: L(svc, 'ServiceDetailPage') },
        { path: 'pricing', element: <Pricing /> },
        { path: 'how-it-works', element: L(pub, 'HowItWorksPage') },
        { path: 'faq', element: L(pub, 'FaqPage') },
        { path: 'contact', element: L(pub, 'ContactPage') },
        { path: 'book', element: <Book /> },
        { path: 'privacy', element: L(pub, 'PrivacyPage') },
        { path: 'terms', element: L(pub, 'TermsPage') },
        { path: '*', element: <NotFound /> },
      ],
    }],
  },
  {
    element: <S />,
    children: [
      { path: 'login', element: L(auth, 'LoginPage') },
      { path: 'register', element: L(auth, 'RegisterPage') },
      { path: 'forgot-password', element: L(auth, 'ForgotPasswordPage') },
      { path: 'receipt/:id', element: <ReceiptPage /> },
    ],
  },
  {
    path: 'customer',
    element: <PortalLayout groups={customerNav} area="My Pristine" allow={(r) => r.includes('customer') || r.includes('corporate_customer') || r.includes('owner')} cta={{ to: '/customer/bookings/new', label: 'New booking' }} />,
    children: [{
      element: <S />,
      children: [
        { index: true, element: <Navigate to="dashboard" replace /> },
        { path: 'dashboard', element: L(cust, 'CustomerDashboard') },
        { path: 'bookings/new', element: L(cust, 'CustomerNewBooking') },
        { path: 'orders', element: L(cust, 'CustomerOrders') },
        { path: 'orders/:id', element: L(cust, 'CustomerOrderDetail') },
        { path: 'payments', element: L(cust, 'CustomerPayments') },
        { path: 'subscriptions', element: L(cust, 'CustomerSubscriptions') },
        { path: 'loyalty', element: L(cust, 'CustomerLoyalty') },
        { path: 'referrals', element: L(cust, 'CustomerReferrals') },
        { path: 'addresses', element: L(cust, 'CustomerAddresses') },
        { path: 'notifications', element: L(cust, 'CustomerNotifications') },
        { path: 'support', element: L(cust, 'CustomerSupport') },
        { path: 'profile', element: L(cust, 'CustomerProfile') },
      ],
    }],
  },
  {
    path: 'admin',
    element: <PortalLayout groups={adminNav} area="Admin portal" allow={isStaff} />,
    children: [{
      element: <S />,
      children: [
        { index: true, element: <Navigate to="dashboard" replace /> },
        { path: 'dashboard', element: L(adm, 'AdminDashboard') },
        { path: 'orders', element: L(adm, 'AdminOrders') },
        { path: 'orders/:id', element: L(adm, 'AdminOrderDetail') },
        { path: 'bookings', element: L(adm, 'AdminBookings') },
        { path: 'customers', element: L(adm, 'AdminCustomers') },
        { path: 'services', element: L(adm, 'AdminServices') },
        { path: 'pricing', element: L(adm, 'AdminPricing') },
        { path: 'settings', element: L(adm, 'AdminSettings') },
        { path: 'audit-logs', element: L(adm, 'AdminAuditLogs') },
        ...adminPages.map((p) => ({ path: p, element: L(adm, `Admin${pascal(p)}`) })),
      ],
    }],
  },
  {
    path: 'staff',
    element: <PortalLayout groups={staffNav} area="Staff portal" allow={isStaff} />,
    children: [{
      element: <S />,
      children: [
        { index: true, element: L(stf, 'StaffHome') },
        { path: 'assignments', element: L(stf, 'StaffAssignments') },
      ],
    }],
  },
]);

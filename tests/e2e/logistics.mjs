// Pickup -> wash -> delivery with a rider, live location and customer updates.
import { checker, client, ownerPassword, setTestPrices } from './helpers.mjs';

const { check, finish } = checker();

const owner = client(), cust = client(), other = client(), rider = client();
const stamp = Date.now();
await owner('/auth/login', { email: 'owner@pristine.test', password: ownerPassword() });
await setTestPrices(owner);
const riderEmail = `rider${stamp}@pristine.test`;
const mk = await owner('/admin/staff', { name: 'Tunde Rider', email: riderEmail, phone: '08022223333', password: 'rider-pass-123', role: 'pickup_rider' });
check('rider account created', mk.status === 201);
await rider('/auth/login', { email: riderEmail, password: 'rider-pass-123' });

await cust('/auth/register', { name: 'Kemi Test', email: `kemi${stamp}@pristine.test`, phone: '08011117777', password: 'test-pass-123' });
await other('/auth/register', { name: 'Other Test', email: `other${stamp}@pristine.test`, phone: '08011118888', password: 'test-pass-123' });
const addr = await cust('/addresses', { label: 'Home', line: '12 Test Avenue, Oja Ife', landmark: 'Near the mosque', areaId: 'area_oja_ife' });
check('address saved as main', addr.status === 201 && addr.json.isDefault === true);
check('other customer cannot delete it', (await other(`/addresses/${addr.json.id}`, undefined, 'DELETE')).status === 404);

const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
let order = (await cust('/bookings', { lines: [{ serviceId: 'svc_wash', quantity: 3 }], fulfilment: 'pickup_delivery', express: false, areaId: 'area_oja_ife', addressLine: addr.json.line, landmark: addr.json.landmark, date: tomorrow, slotId: 'slot_morning', idempotencyKey: 'lg-' + stamp })).json.order;
check('booking confirmed', order.status === 'awaiting_handover');

let board = (await owner(`/admin/jobs?date=${tomorrow}`)).json;
const pj = board.pickups.find((j) => j.order.id === order.id);
check('pickup job created for the booked day and slot', pj && pj.status === 'scheduled' && pj.slot?.id === 'slot_morning');
const riderId = mk.json.id;
check('rider is in the list of riders', board.riders.some((r) => r.id === riderId));
check('rider cannot plan jobs', (await rider(`/admin/jobs/pickup/${pj.id}`, { riderId }, 'PATCH')).status === 403);
check('owner gives job to rider', (await owner(`/admin/jobs/pickup/${pj.id}`, { riderId }, 'PATCH')).status === 200);

let mine = (await rider('/staff/jobs')).json;
check('rider sees the job with the address', mine.length === 1 && mine[0].order.address === addr.json.line);
check('no location before the trip starts', (await rider('/tracking/location', { kind: 'pickup', jobId: pj.id, lat: 7.48, lng: 4.56 })).status === 409);
await rider(`/staff/jobs/pickup/${pj.id}/accept`, {});
const start = await rider(`/staff/jobs/pickup/${pj.id}/start`, {});
check('rider starts the trip', start.status === 200, start.json.message);
check('rider location saved during trip', (await rider('/tracking/location', { kind: 'pickup', jobId: pj.id, lat: 7.4905, lng: 4.5521 })).status === 200);
const track = (await cust(`/tracking/${order.id}`)).json;
check('customer sees rider on the way with location', track.active && track.kind === 'pickup' && track.location?.lat === 7.4905 && track.rider?.name === 'Tunde');
check('other customer cannot see the rider', (await other(`/tracking/${order.id}`)).status === 404);
check('owner cannot take the job from a rider mid-trip', (await owner(`/admin/jobs/pickup/${pj.id}`, { riderId: null }, 'PATCH')).status === 400);
const picked = await rider(`/staff/jobs/pickup/${pj.id}/done`, {});
check('pickup done moves order to "Received at our shop"', picked.status === 200 && (await cust(`/orders/${order.id}`)).json.status === 'received');
check('tracking stops after the trip', (await cust(`/tracking/${order.id}`)).json.active === false);

// Shop work and payment.
await owner(`/admin/orders/${order.id}/status`, { to: 'inspection' });
await owner(`/admin/orders/${order.id}/quotation`, { lines: [{ serviceId: 'svc_wash', quantity: 3 }] });
await owner(`/admin/orders/${order.id}/cash`, { amountKobo: 400_000 });
for (const to of ['processing', 'quality_inspection', 'packaging', 'ready']) await owner(`/admin/orders/${order.id}/status`, { to });
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
board = (await owner(`/admin/jobs?date=${today}`)).json;
const dj = board.deliveries.find((j) => j.order.id === order.id);
check('delivery job created for today when ready', !!dj && dj.status === 'scheduled');
await owner(`/admin/jobs/delivery/${dj.id}`, { riderId }, 'PATCH');
await rider(`/staff/jobs/delivery/${dj.id}/start`, {});
check('starting delivery puts order "On the way"', (await cust(`/orders/${order.id}`)).json.status === 'out_for_delivery');
const prob = await rider(`/staff/jobs/delivery/${dj.id}/problem`, { note: 'Customer not at home' });
check('problem sends order back to ready', prob.status === 200 && (await cust(`/orders/${order.id}`)).json.status === 'ready');
await rider(`/staff/jobs/delivery/${dj.id}/start`, {});
check('delivery needs the receiver name', (await rider(`/staff/jobs/delivery/${dj.id}/done`, {})).status === 400);
const del = await rider(`/staff/jobs/delivery/${dj.id}/done`, { receivedBy: 'Kemi' });
check('delivered', del.status === 200 && (await cust(`/orders/${order.id}`)).json.status === 'delivered');

const notes = (await cust('/notifications')).json;
const titles = notes.items.map((n) => n.title.replace(/^PL-\d+-\d+: /, ''));
check('customer got updates for each step', ['Booking confirmed', 'We have your clothes', 'Ready for payment', 'Payment received', 'Washing has started', 'Your clothes are ready', 'On the way to you', 'Delivered'].every((t) => titles.includes(t)), `${notes.unread} unread`);
await cust('/notifications/read', {});
check('mark all as read', (await cust('/notifications')).json.unread === 0);
const riderNotes = (await rider('/notifications')).json.items.map((n) => n.title);
check('rider was told about new jobs', riderNotes.filter((t) => t.startsWith('New ')).length >= 2);
const ownerNotes = (await owner('/notifications')).json.items.map((n) => n.title);
check('owner was told about the problem', ownerNotes.some((t) => t.startsWith('Delivery problem')));

const week = (await owner(`/admin/jobs/week?from=${today}`)).json;
check('calendar counts the jobs', week.days.length === 7 && week.days[0].deliveries >= 1 && week.days[1].pickups >= 1);
const hist = (await owner(`/orders/${order.id}`)).json.history.map((h) => h.byName);
check('history shows the rider by name', hist.includes('Tunde Rider'));

finish();

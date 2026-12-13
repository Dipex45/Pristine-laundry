// Shared helpers for the end-to-end tests. They talk to a running dev server
// (npm run dev) and create test data only (emails ending in @pristine.test).
import fs from 'node:fs';

export const B = (process.env.E2E_URL || 'http://localhost:3000') + '/api/v1';

export function ownerPassword() {
  const env = fs.readFileSync(new URL('../../.env', import.meta.url), 'utf8');
  const m = env.match(/OWNER_PASSWORD="?([^"\n]+)"?/);
  if (!m) throw new Error('OWNER_PASSWORD missing in .env');
  return m[1];
}

/** A tiny API client that keeps its own sign-in cookie. */
export function client() {
  let cookie = '';
  return async (path, body, method) => {
    const res = await fetch(B + path, {
      method: method ?? (body ? 'POST' : 'GET'),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = text; }
    return { status: res.status, json };
  };
}

export function checker() {
  let fails = 0;
  const check = (label, cond, extra = '') => {
    console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`);
    if (!cond) fails++;
  };
  const finish = () => {
    console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
    if (fails) process.exitCode = 1;
  };
  return { check, finish };
}

/** Test prices only. The real prices are set by the owner in Admin, Pricing. */
export async function setTestPrices(owner) {
  await owner('/admin/services/svc_wash', { unitPriceKobo: 100_000 }, 'PATCH');
  const st = (await owner('/admin/settings')).json;
  await owner('/admin/settings', { pricing: { ...st.pricing, pickupFeeKobo: 50_000, deliveryFeeKobo: 50_000 }, acceptsCash: true, acceptsBankTransfer: true }, 'PATCH');
}

export const lagosDay = (offset = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date(Date.now() + offset * 86_400_000));

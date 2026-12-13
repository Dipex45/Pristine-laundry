import crypto from 'node:crypto';
import { validWebhookSignature } from './paystack';

describe('Paystack webhook signature', () => {
  const secret = 'sk_test_example_only';
  const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { id: 1, reference: 'PLP-1' } }));
  const sign = (b: Buffer, s = secret) => crypto.createHmac('sha512', s).update(b).digest('hex');

  it('accepts a correctly signed body', () => {
    expect(validWebhookSignature(body, sign(body), secret)).toBe(true);
  });
  it('rejects a changed body, a wrong key, or no signature', () => {
    const changed = Buffer.from(body.toString().replace('PLP-1', 'PLP-2'));
    expect(validWebhookSignature(changed, sign(body), secret)).toBe(false);
    expect(validWebhookSignature(body, sign(body, 'sk_test_other'), secret)).toBe(false);
    expect(validWebhookSignature(body, undefined, secret)).toBe(false);
    expect(validWebhookSignature(body, 'not-hex', secret)).toBe(false);
  });
  it('rejects everything when no key is set', () => {
    expect(validWebhookSignature(body, sign(body), undefined)).toBe(false);
  });
});

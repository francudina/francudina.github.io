import test from 'node:test';
import assert from 'node:assert/strict';
import { createInquirySender } from '../assets/mail-client.mjs';

test('network retries preserve request identity when Turnstile refreshes, while edited content gets a new identity', async () => {
  const payloads = [];
  let count = 0;
  const send = createInquirySender('https://example.com', {
    uuid:() => `reference-${++count}`,
    fetcher:async (url, options) => {
      payloads.push(JSON.parse(options.body));
      if (payloads.length === 1) throw new Error('Connection interrupted');
      return Response.json({ ok:true });
    }
  });
  const payload = { type:'launch-notification', email:'visitor@example.com', message:'', selection:[{ id:'lamp-01' }], consent:true, website:'' };
  await assert.rejects(send(payload, 'expired-token'), /interrupted/);
  await send(payload, 'fresh-token');
  assert.equal(payloads[0].requestId, payloads[1].requestId);
  assert.notEqual(payloads[0].turnstileToken, payloads[1].turnstileToken);
  await send({ ...payload, message:'Another colour please' }, 'another-token');
  assert.notEqual(payloads[1].requestId, payloads[2].requestId);
});

test('unconfirmed and malformed responses reject instead of producing a subscription receipt', async () => {
  for (const response of [
    () => Response.json({ ok:false }), () => Response.json({ ok:true }, { status:502 }),
    () => new Response('<html>Gateway error</html>'), () => Response.json({})
  ]) {
    const send = createInquirySender('https://example.com', { uuid:() => 'test', fetcher:async () => response() });
    await assert.rejects(send({ email:'visitor@example.com' }, 'token'));
  }
});

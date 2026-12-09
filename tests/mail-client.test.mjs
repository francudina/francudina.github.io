import test from 'node:test';
import assert from 'node:assert/strict';
import { createInquirySender, createRequestId } from '../assets/mail-client.mjs';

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

test('embedded browsers can generate valid UUID v4 IDs without randomUUID', async () => {
  const { webcrypto } = await import('node:crypto');
  const legacyCrypto = { getRandomValues:bytes => webcrypto.getRandomValues(bytes) };
  const ids = new Set(Array.from({length:100}, () => createRequestId(legacyCrypto)));
  assert.equal(ids.size, 100);
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(createRequestId({randomUUID:()=> 'native-id'}), 'native-id');
});

test('provider diagnostics reach analytics as bounded categories without private error text', async () => {
  const { mailFailureLabels } = await import('../assets/mail-client.mjs');
  const send = createInquirySender('https://example.com', {
    uuid:() => 'test-id',
    fetcher:async () => Response.json({ok:false,error:'private provider text visitor@example.com',errorStage:'provider',errorCode:'provider_rate_limit'}, {status:502})
  });
  await assert.rejects(send({}, 'token'), error => {
    assert.deepEqual(mailFailureLabels(error), {error_stage:'provider',reason:'provider_rate_limit'});
    assert.equal(error.status,502);
    return true;
  });
  assert.deepEqual(mailFailureLabels({errorStage:'visitor@example.com',errorCode:'private message',failureType:'untrusted'}), {error_stage:'server',reason:'unknown'});
});

export function mailFailureLabels(error = {}) {
  const stages = ['validation','origin','request','rate_limit','configuration','verification','provider','server','network'];
  const codes = ['invalid_payload','origin_rejected','method_rejected','content_type_rejected','daily_limit','service_unavailable','provider_unconfirmed','verification_rejected','verification_unavailable','limiter_unavailable','provider_auth','provider_forbidden','provider_rate_limit','provider_unavailable','provider_rejected','provider_timeout','provider_network'];
  return { error_stage:stages.includes(error.errorStage) ? error.errorStage : (['network','timeout'].includes(error.failureType) ? 'network' : 'server'), reason:codes.includes(error.errorCode) ? error.errorCode : (['network','timeout','validation','verification','rate_limit','server','invalid_response'].includes(error.failureType) ? error.failureType : 'unknown') };
}

// UUID v4 fallback for embedded browsers without crypto.randomUUID.
export function createRequestId(cryptoApi = globalThis.crypto) {
  if (typeof cryptoApi?.randomUUID === 'function') return cryptoApi.randomUUID();
  if (typeof cryptoApi?.getRandomValues !== 'function') throw new Error('Secure sending is unavailable in this browser. Please open this page in Safari or Chrome.');
  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}

// Both contact and launch requests use the same endpoint and retry identity.
export function createInquirySender(endpoint, { fetcher = (...args) => fetch(...args), uuid = createRequestId } = {}) {
  let previous = '';
  let requestId;
  return async (payload, turnstileToken) => {
    // Verification tokens change after a retry; the visitor's request has not.
    const logical = { ...payload };
    delete logical.turnstileToken;
    delete logical.requestId;
    const fingerprint = JSON.stringify(logical);
    if (fingerprint !== previous) { requestId = uuid(); previous = fingerprint; }
    let response;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      response = await fetcher(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...logical, requestId, turnstileToken }), signal: controller.signal
      });
    } catch (error) {
      error.failureType = controller.signal.aborted || error.name === 'TimeoutError' ? 'timeout' : 'network';
      throw error;
    } finally { clearTimeout(timer); }
    let result;
    try { result = await response.json(); } catch { /* An HTML error page is not a receipt. */ }
    if (!response.ok || result?.ok !== true) {
      const error = new Error(typeof result?.error === 'string' ? result.error : 'Sending could not be confirmed. Please try again.');
      error.status = response.status;
      Object.assign(error, {errorStage:result?.errorStage, errorCode:result?.errorCode});
      error.failureType = response.ok ? 'invalid_response' : ({ 400:'validation', 403:'verification', 429:'rate_limit' }[response.status] || 'server');
      throw error;
    }
    return { response, result };
  };
}

let verificationScript;
export function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (verificationScript) return verificationScript;
  verificationScript = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => window.turnstile ? resolve(window.turnstile) : reject(new Error('Verification unavailable.'));
    script.onerror = () => { script.remove(); verificationScript = null; reject(new Error('Verification unavailable.')); };
    document.head.append(script);
  });
  return verificationScript;
}

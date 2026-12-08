// Both contact and launch requests use the same endpoint and retry identity.
export function createInquirySender(endpoint, { fetcher = (...args) => fetch(...args), uuid = () => crypto.randomUUID() } = {}) {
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
    try {
      response = await fetcher(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...logical, requestId, turnstileToken }), signal: AbortSignal.timeout(20000)
      });
    } catch (error) {
      error.failureType = error.name === 'TimeoutError' ? 'timeout' : 'network';
      throw error;
    }
    let result;
    try { result = await response.json(); } catch { /* An HTML error page is not a receipt. */ }
    if (!response.ok || result?.ok !== true) {
      const error = new Error(typeof result?.error === 'string' ? result.error : 'Sending could not be confirmed. Please try again.');
      error.status = response.status;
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

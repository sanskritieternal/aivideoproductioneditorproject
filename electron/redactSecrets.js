// A few provider calls (Gemini's Files API) put the API key in the request URL rather than a
// header; if a failed request's URL is ever logged (e.g. via console.error), it reaches the
// renderer's console-message capture in main.js and gets written to diagnostics.log, kept on
// disk indefinitely. Strip anything that looks like a key/token query parameter before that.
const redactSecrets = (text) =>
  String(text)
    .replace(/([?&](?:key|token|access_token|api_key|apikey|auth)=)[^&\s"')]+/gi, '$1[redacted]')
    .replace(/(\b(?:Bearer|Key)\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[redacted]')
    .replace(/\b(?:sk-[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{20,}|r8_[A-Za-z0-9_-]{12,}|fal_[A-Za-z0-9_-]{12,}|xai_[A-Za-z0-9_-]{12,}|WLT-[A-Za-z0-9_-]{12,})\b/g, '[redacted]');

module.exports = { redactSecrets };

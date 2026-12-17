// Stands in for the website's api file. The app gives the address of the server and the login of the writer.
let base = ''; let token = '';
export const setup = (m) => { base = m.base; token = m.token; };

const post = async (path, body, { timeout = 60000 } = {}) => {
  const isForm = body instanceof FormData; const stop = new AbortController(); const t = setTimeout(() => stop.abort(), timeout);
  try {
    const res = await fetch(`${base}/api${path}`, { method: 'POST', signal: stop.signal, headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(!isForm && { 'Content-Type': 'application/json' }) }, body: isForm ? body : JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const err = new Error(data.message || 'Failed'); err.response = { status: res.status, data }; throw err; }
    return { data };
  } finally { clearTimeout(t); }
};
export default { post };

/**
 * Vercel Serverless Function: Same-Origin Mandarin & Indonesian TTS Proxy
 * ───────────────────────────────────────────────────────────────────────
 * Route: GET /api/tts?q=<text>&tl=zh-CN
 *
 * Kenapa diperlukan:
 *  1. Google Translate TTS menolak request browser yang membawa header Referer
 *     (HTTP 404 pada deploy Vercel dengan Referrer-Policy).
 *  2. Sound of Text mengembalikan HTTP 400 untuk voice zh-CN & diblokir CSP.
 *  3. Youdao DictVoice kadang mengembalikan HTTP 500 untuk kalimat panjang.
 *
 * Dengan proxy same-origin ini, server meneruskan request tanpa Referer ke
 * Google TTS (fallback Youdao untuk Mandarin) dan mengembalikan audio/mpeg
 * dengan Cache-Control immutable agar di-cache global oleh Vercel Edge CDN.
 */

const ALLOWED_LANGS = new Set(['zh-CN', 'zh-TW', 'zh', 'id', 'en']);
const MAX_TEXT_LEN = 300;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

async function fetchAudio(url) {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('audio') && !ct.includes('mpeg') && !ct.includes('octet-stream')) {
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < 128) return null;
    return { buf, contentType: ct.includes('audio') ? ct : 'audio/mpeg' };
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const rawQ = Array.isArray(req.query?.q) ? req.query.q[0] : req.query?.q;
  const rawTl = Array.isArray(req.query?.tl) ? req.query.tl[0] : req.query?.tl;

  const text = String(rawQ || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\[sound:[^\]]+\]/gi, '')
    .trim()
    .slice(0, MAX_TEXT_LEN);

  if (!text) {
    return res.status(400).json({ error: 'Missing query parameter q' });
  }

  const tl = ALLOWED_LANGS.has(rawTl) ? rawTl : 'zh-CN';
  const encoded = encodeURIComponent(text);

  const providers = [
    {
      name: 'google-gtx',
      url: `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(tl)}&client=gtx&q=${encoded}`,
    },
    {
      name: 'google-twob',
      url: `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(tl)}&client=tw-ob&q=${encoded}`,
    },
  ];

  if (tl.startsWith('zh')) {
    providers.push({
      name: 'youdao',
      url: `https://dict.youdao.com/dictvoice?audio=${encoded}&le=zh`,
    });
  }

  for (const p of providers) {
    const result = await fetchAudio(p.url);
    if (result) {
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
      res.setHeader('X-TTS-Provider', p.name);
      if (req.method === 'HEAD') {
        res.setHeader('Content-Length', String(result.buf.byteLength));
        return res.status(200).end();
      }
      return res.status(200).send(result.buf);
    }
  }

  return res.status(502).json({ error: 'All upstream TTS providers failed' });
}

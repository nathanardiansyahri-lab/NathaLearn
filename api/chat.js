// Vercel Serverless Function — proxy ke Gemini
// API key TIDAK PERNAH sampai ke browser.

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages wajib diisi' });
  }

  const API_KEY = process.env.GEMINI_API_KEY;
  const MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';

  if (!API_KEY) {
    console.error('GEMINI_API_KEY tidak di-set di Environment Variables');
    return res.status(500).json({ error: 'Server belum dikonfigurasi' });
  }

  try {
    const contents = messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.text || '') }],
    }));

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: 'Kamu adalah tutor NathaLearn. Jawab dalam bahasa Indonesia, jelas, ramah, dan bertahap. Gunakan analogi sederhana bila perlu. Jika ditanya soal ujian, bantu pahami konsepnya, bukan hanya beri jawaban.'
            }]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048,
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      console.error('Gemini error:', response.status, errText);
      return res.status(502).json({ error: 'AI sedang sibuk. Coba lagi.' });
    }

    const data = await response.json();
    const reply = data?.candidates?.[0]?.content?.parts?.map(p => p.text).filter(Boolean).join('') || '';

    if (!reply) {
      return res.status(502).json({ error: 'Jawaban kosong dari AI' });
    }

    return res.status(200).json({ reply });
  } catch (err) {
    console.error('Handler error:', err);
    return res.status(500).json({ error: 'Terjadi kesalahan server' });
  }
          }

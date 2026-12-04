// Vercel Serverless Function — generate soal pilihan ganda via Gemini

function validateQuestion(q) {
  if (!q || typeof q !== 'object') return null;
  if (typeof q.question !== 'string' || !q.question.trim()) return null;
  if (!Array.isArray(q.options) || q.options.length !== 4) return null;
  if (!q.options.every(o => typeof o === 'string' && o.trim())) return null;
  const ans = Number(q.answer);
  if (!Number.isInteger(ans) || ans < 0 || ans > 3) return null;
  return {
    question: q.question.trim(),
    options: q.options.map(o => o.trim()),
    answer: ans,
    explanation: typeof q.explanation === 'string' ? q.explanation.trim() : '',
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { level, grade, subject, count, material } = req.body || {};
  if (!subject || !material) {
    return res.status(400).json({ error: 'subject dan material wajib diisi' });
  }

  const n = Math.min(Math.max(parseInt(count, 10) || 10, 1), 20);
  const API_KEY = process.env.GEMINI_API_KEY;
  const MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';

  if (!API_KEY) {
    return res.status(500).json({ error: 'Server belum dikonfigurasi' });
  }

  const prompt = `Buat ${n} soal pilihan ganda untuk:
- Jenjang: ${level || 'Umum'}
- Kelas: ${grade || '-'}
- Mata pelajaran: ${subject}
- Materi: ${material}

Kembalikan HANYA JSON array (tanpa teks lain) dengan format:
[
  {
    "question": "pertanyaan",
    "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
    "answer": 0,
    "explanation": "penjelasan singkat"
  }
]

"answer" adalah index (0-3) dari opsi yang benar. Semua soal harus berdasarkan materi yang diberikan.`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 4096,
            responseMimeType: 'application/json',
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
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text).filter(Boolean).join('') || '';

    if (!text) {
      return res.status(502).json({ error: 'Jawaban kosong dari AI' });
    }

    // Robust parsing: try direct JSON, then extract from markdown fences
    let parsed = null;
    try { parsed = JSON.parse(text); } catch {}
    if (!parsed) {
      const match = text.match(/\[[\s\S]*\]/);
      if (match) { try { parsed = JSON.parse(match[0]); } catch {} }
    }

    if (!Array.isArray(parsed)) {
      console.error('Invalid JSON structure:', text.slice(0, 300));
      return res.status(502).json({ error: 'Format jawaban AI tidak valid' });
    }

    const questions = parsed.map(validateQuestion).filter(Boolean);
    if (!questions.length) {
      return res.status(502).json({ error: 'Tidak ada soal valid yang dihasilkan' });
    }

    return res.status(200).json({ questions });
  } catch (err) {
    console.error('Handler error:', err);
    return res.status(500).json({ error: 'Terjadi kesalahan server' });
  }
    }

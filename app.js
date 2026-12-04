// ============================================================
// NathaLearn — app.js
// Dibuat oleh Nathan Ardiansyahri Putra
// ============================================================

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

// ---------- STATE ----------
const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem('nl_' + key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  },
  set(key, val) {
    try { localStorage.setItem('nl_' + key, JSON.stringify(val)); } catch {}
  }
};

const state = {
  profile: store.get('profile', { name: 'Pengguna', level: 'SMP' }),
  questionSets: store.get('questions', []),   
  attempts: store.get('attempts', []),         
  chatHistory: [],                             
  flashcardIdx: 0,
  flashFlipped: false,
  activeQuiz: null,                            
};

// ---------- NAVIGATION ----------
const VIEWS = {
  home:       { title: 'Ringkasan',      eyebrow: 'RUANG BELAJAR',      section: 'view-home' },
  tutor:      { title: 'Tutor AI',       eyebrow: 'PENDAMPING BELAJAR', section: 'view-tutor' },
  library:    { title: 'Bank Soal',      eyebrow: 'PRAKTIK TERARAH',    section: 'view-library' },
  flashcards: { title: 'Kartu Hafalan',  eyebrow: 'INGAT LEBIH LAMA',   section: 'view-flashcards' },
  progress:   { title: 'Progres',        eyebrow: 'HASIL BELAJAR',      section: 'view-progress' },
  profile:    { title: 'Profil',         eyebrow: 'PENGATURAN AKUN',    section: 'view-profile' },
};

function navigate(key) {
  if (!VIEWS[key]) return;
  Object.values(VIEWS).forEach(v => $('#' + v.section).classList.remove('active'));
  $('#' + VIEWS[key].section).classList.add('active');
  $('#view-title').textContent = VIEWS[key].title;
  $('#top-eyebrow').textContent = VIEWS[key].eyebrow;
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.go === key));
  closeSidebar();
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (key === 'home') renderHome();
  if (key === 'library') renderQuestionList();
  if (key === 'flashcards') renderFlashcards();
  if (key === 'progress') renderProgress();
  if (key === 'profile') renderProfile();
}

$$('[data-go]').forEach(btn => btn.addEventListener('click', () => navigate(btn.dataset.go)));

// Mobile sidebar
const sidebar = $('#sidebar');
const backdrop = $('#sidebar-backdrop');
const menuBtn = $('#mobile-menu');

function openSidebar() {
  sidebar.classList.add('open');
  backdrop.classList.add('show');
  menuBtn.setAttribute('aria-expanded', 'true');
}
function closeSidebar() {
  sidebar.classList.remove('open');
  backdrop.classList.remove('show');
  menuBtn.setAttribute('aria-expanded', 'false');
}
menuBtn.addEventListener('click', () => {
  sidebar.classList.contains('open') ? closeSidebar() : openSidebar();
});
backdrop.addEventListener('click', closeSidebar);

// ---------- TOAST ----------
function toast(msg, type = '') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show ' + type;
  clearTimeout(t._tid);
  t._tid = setTimeout(() => t.classList.remove('show'), 3200);
}

// ---------- HELPERS ----------
function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function formatMd(text) {
  let s = escapeHtml(text);
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
  s = s.replace(/`([^`\n]+)`/g, '<code style="background:#eef;padding:1px 5px;border-radius:4px">$1</code>');
  s = s.replace(/\n/g, '<br>');
  return s;
}
function fmtDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---------- HOME ----------
function renderHome() {
  const totalQ = state.questionSets.reduce((n, s) => n + s.questions.length, 0);
  $('#stat-questions').textContent = totalQ;
  $('#stat-attempts').textContent = state.attempts.length;
  const avg = state.attempts.length
    ? Math.round(state.attempts.reduce((n, a) => n + a.score, 0) / state.attempts.length)
    : null;
  $('#stat-average').textContent = avg !== null ? avg : '—';

  const recent = state.attempts.slice(-3).reverse();
  const el = $('#recent-attempts');
  if (!recent.length) {
    el.innerHTML = '<p class="muted">Belum ada aktivitas. Mulai latihan untuk melihat hasilnya.</p>';
  } else {
    el.innerHTML = recent.map(a => `
      <div class="attempt-row">
        <div><strong>${escapeHtml(a.subject || 'Latihan')}</strong><br><small class="muted">${fmtDate(a.date)}</small></div>
        <div class="attempt-score ${a.score >= 75 ? 'high' : a.score >= 50 ? 'mid' : 'low'}">${a.score}</div>
      </div>`).join('');
  }

  $('#top-user-name').textContent = state.profile.name;
  $('#top-avatar').textContent = (state.profile.name[0] || 'P').toUpperCase();
}

// ---------- CHAT ----------
const chatMessages = $('#chat-messages');
const chatForm = $('#chat-form');
const chatInput = $('#chat-input');
const chatSend = $('#chat-send');
let chatBusy = false;

function appendBubble(text, role) {
  const div = document.createElement('div');
  div.className = 'chat-bubble ' + role;
  if (role === 'assistant') div.innerHTML = formatMd(text);
  else div.textContent = text;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return div;
}

chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (chatBusy) return;
  const text = chatInput.value.trim();
  if (!text) return;

  appendBubble(text, 'user');
  state.chatHistory.push({ role: 'user', text });
  chatInput.value = '';
  chatBusy = true;
  chatSend.disabled = true;

  const typing = appendBubble('Sedang berpikir…', 'assistant typing');

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: state.chatHistory }),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (!data.reply) throw new Error('Empty reply');
    typing.remove();
    appendBubble(data.reply, 'assistant');
    state.chatHistory.push({ role: 'assistant', text: data.reply });
    if (state.chatHistory.length > 30) state.chatHistory = state.chatHistory.slice(-30);
  } catch (err) {
    typing.remove();
    appendBubble('Maaf, terjadi gangguan koneksi. Coba lagi ya.', 'assistant');
    toast('Gagal menghubungi AI. Coba lagi.', 'error');
  } finally {
    chatBusy = false;
    chatSend.disabled = false;
    chatInput.focus();
  }
});

// ---------- GENERATE QUESTIONS ----------
const genForm = $('#generate-form');
const genBtn = $('#generate-btn');
const genStatus = $('#generate-status');

genForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (genBtn.disabled) return;

  const level = $('#gen-level').value;
  const grade = $('#gen-grade').value.trim();
  const subject = $('#gen-subject').value.trim();
  const count = parseInt($('#gen-count').value, 10);
  const material = $('#gen-material').value.trim();

  if (!subject || !material) {
    genStatus.textContent = '⚠ Lengkapi mata pelajaran dan materi dulu.';
    return;
  }

  genBtn.disabled = true;
  genStatus.textContent = '⏳ Membuat soal…';

  try {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level, grade, subject, count, material }),
    });
    const data = await res.json();
    if (!res.ok || !Array.isArray(data.questions) || !data.questions.length) {
      throw new Error(data.error || 'Gagal membuat soal');
    }

    const set = {
      id: 'set_' + Date.now(),
      createdAt: new Date().toISOString(),
      subject,
      level,
      questions: data.questions,
    };
    state.questionSets.push(set);
    store.set('questions', state.questionSets);

    genStatus.textContent = `✅ ${data.questions.length} soal berhasil dibuat.`;
    genForm.reset();
    renderQuestionList();
    renderHome();
    toast('Soal berhasil dibuat!', 'success');
  } catch (err) {
    genStatus.textContent = '❌ ' + (err.message || 'Gagal membuat soal.');
    toast('Gagal membuat soal.', 'error');
  } finally {
    genBtn.disabled = false;
  }
});

// ---------- QUESTION LIST ----------
function renderQuestionList() {
  const el = $('#question-list');
  if (!state.questionSets.length) {
    el.innerHTML = '<p class="muted">Belum ada soal. Buat latihan terlebih dahulu.</p>';
    return;
  }
  el.innerHTML = state.questionSets.slice().reverse().map(s => `
    <div class="question-set">
      <div class="question-set-info">
        <h4>${escapeHtml(s.subject)} ${s.level ? '— ' + escapeHtml(s.level) : ''}</h4>
        <small>${s.questions.length} soal · ${fmtDate(s.createdAt)}</small>
      </div>
      <div class="question-set-actions">
        <button class="btn primary small" data-quiz="${s.id}">Kerjakan</button>
        <button class="btn ghost small" data-del="${s.id}" aria-label="Hapus set">Hapus</button>
      </div>
    </div>
  `).join('');

  el.querySelectorAll('[data-quiz]').forEach(btn => {
    btn.addEventListener('click', () => startQuiz(btn.dataset.quiz));
  });
  el.querySelectorAll('[data-del]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!confirm('Hapus set soal ini?')) return;
      state.questionSets = state.questionSets.filter(s => s.id !== btn.dataset.del);
      store.set('questions', state.questionSets);
      renderQuestionList();
      renderHome();
      toast('Set soal dihapus.', 'success');
    });
  });
}

// ---------- QUIZ ----------
const quizArea = $('#quiz-area');

function startQuiz(setId) {
  const set = state.questionSets.find(s => s.id === setId);
  if (!set) return;
  state.activeQuiz = {
    setId,
    subject: set.subject,
    questions: set.questions,
    idx: 0,
    answers: new Array(set.questions.length).fill(null),
  };
  quizArea.classList.remove('hidden');
  renderQuiz();
  quizArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderQuiz() {
  const q = state.activeQuiz;
  if (!q) return;
  const idx = q.idx;
  const question = q.questions[idx];
  const selected = q.answers[idx];

  quizArea.innerHTML = `
    <div class="quiz-header">
      <h3>${escapeHtml(q.subject)}</h3>
      <span class="quiz-progress">Soal ${idx + 1} dari ${q.questions.length}</span>
    </div>
    <p class="quiz-question">${escapeHtml(question.question)}</p>
    <div class="quiz-options">
      ${question.options.map((opt, i) => `
        <button class="quiz-option ${selected === i ? 'selected' : ''}" data-opt="${i}">
          ${escapeHtml(opt)}
        </button>`).join('')}
    </div>
    <div style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap">
      <button class="btn ghost" id="quiz-prev" ${idx === 0 ? 'disabled' : ''}>← Sebelumnya</button>
      <div style="display:flex;gap:8px">
        ${idx === q.questions.length - 1
          ? '<button class="btn primary" id="quiz-submit">Selesai & Nilai</button>'
          : '<button class="btn primary" id="quiz-next">Berikutnya →</button>'}
        <button class="btn ghost small" id="quiz-exit">Keluar</button>
      </div>
    </div>
  `;

  quizArea.querySelectorAll('[data-opt]').forEach(btn => {
    btn.addEventListener('click', () => {
      q.answers[q.idx] = parseInt(btn.dataset.opt, 10);
      renderQuiz();
    });
  });
  $('#quiz-prev')?.addEventListener('click', () => { q.idx--; renderQuiz(); });
  $('#quiz-next')?.addEventListener('click', () => { q.idx++; renderQuiz(); });
  $('#quiz-submit')?.addEventListener('click', submitQuiz);
  $('#quiz-exit')?.addEventListener('click', () => {
    state.activeQuiz = null;
    quizArea.classList.add('hidden');
    quizArea.innerHTML = '';
  });
}

function submitQuiz() {
  const q = state.activeQuiz;
  if (!q) return;

  let correct = 0;
  q.questions.forEach((question, i) => {
    if (q.answers[i] === question.answer) correct++;
  });
  const score = Math.round((correct / q.questions.length) * 100);

  state.attempts.push({
    id: 'att_' + Date.now(),
    date: new Date().toISOString(),
    score,
    total: q.questions.length,
    correct,
    subject: q.subject,
  });
  store.set('attempts', state.attempts);

  quizArea.innerHTML = `
    <div class="quiz-result">
      <p class="label">Nilai kamu</p>
      <div class="score">${score}</div>
      <p class="muted">${correct} dari ${q.questions.length} benar</p>
      <div style="margin-top:20px;text-align:left">
        <h4 style="margin-bottom:10px">Pembahasan</h4>
        ${q.questions.map((question, i) => {
          const userAns = q.answers[i];
          const isCorrect = userAns === question.answer;
          return `
            <div class="review-item ${isCorrect ? 'correct' : 'wrong'}">
              <p><strong>${i + 1}. ${escapeHtml(question.question)}</strong></p>
              <p>Jawabanmu: <em>${userAns === null ? 'Tidak dijawab' : escapeHtml(question.options[userAns])}</em></p>
              <p>Jawaban benar: <em>${escapeHtml(question.options[question.answer])}</em></p>
              ${question.explanation ? `<p class="muted">${escapeHtml(question.explanation)}</p>` : ''}
            </div>`;
        }).join('')}
      </div>
      <button class="btn primary" id="quiz-done" style="margin-top:16px">Selesai</button>
    </div>
  `;
  $('#quiz-done').addEventListener('click', () => {
    state.activeQuiz = null;
    quizArea.classList.add('hidden');
    quizArea.innerHTML = '';
    renderHome();
    renderProgress();
    toast('Nilai tersimpan!', 'success');
  });
}

// ---------- FLASHCARDS ----------
const DEFAULT_DECK = [
  { front: 'Fotosintesis', back: 'Proses tumbuhan mengubah cahaya matahari menjadi energi kimia.' },
  { front: 'Persamaan Linear', back: 'Persamaan yang variabelnya berpangkat satu.' },
  { front: 'Hukum Newton I', back: 'Benda tetap diam atau bergerak lurus jika resultan gaya nol.' },
  { front: 'Teks Eksposisi', back: 'Teks yang bertujuan memaparkan informasi atau gagasan secara objektif.' },
  { front: 'Pancasila', back: 'Dasar negara Republik Indonesia, terdiri dari lima sila.' },
];

function getCards() {
  if (state.questionSets.length) {
    return state.questionSets.flatMap(set =>
      set.questions.map(q => ({
        front: q.question,
        back: q.explanation || q.options[q.answer] || '(belum ada pembahasan)',
      }))
    );
  }
  return DEFAULT_DECK;
}

function renderFlashcards() {
  const cards = getCards();
  if (state.flashcardIdx >= cards.length) state.flashcardIdx = 0;
  const c = cards[state.flashcardIdx];
  const flip = state.flashFlipped;

  $('#flashcard-counter').textContent = cards.length ? `${state.flashcardIdx + 1} / ${cards.length}` : '0 / 0';
  $('#flashcard-label').textContent = flip ? 'PENJELASAN' : 'ISTILAH';
  $('#flashcard-text').textContent = c ? (flip ? c.back : c.front) : 'Belum ada kartu';

  $('#flash-prev').disabled = cards.length < 2;
  $('#flash-next').disabled = cards.length < 2;
}

$('#flashcard').addEventListener('click', () => {
  if (!getCards().length) return;
  state.flashFlipped = !state.flashFlipped;
  renderFlashcards();
});
$('#flash-prev').addEventListener('click', () => {
  const cards = getCards();
  if (!cards.length) return;
  state.flashcardIdx = (state.flashcardIdx - 1 + cards.length) % cards.length;
  state.flashFlipped = false;
  renderFlashcards();
});
$('#flash-next').addEventListener('click', () => {
  const cards = getCards();
  if (!cards.length) return;
  state.flashcardIdx = (state.flashcardIdx + 1) % cards.length;
  state.flashFlipped = false;
  renderFlashcards();
});

// ---------- PROGRESS ----------
function renderProgress() {
  $('#progress-total').textContent = state.attempts.length;
  if (!state.attempts.length) {
    $('#progress-average').textContent = '—';
    $('#progress-best').textContent = '—';
    $('#progress-list').innerHTML = '<p class="muted">Belum ada riwayat latihan.</p>';
    return;
  }
  const scores = state.attempts.map(a => a.score);
  const avg = Math.round(scores.reduce((n, s) => n + s, 0) / scores.length);
  const best = Math.max(...scores);
  $('#progress-average').textContent = avg;
  $('#progress-best').textContent = best;

  $('#progress-list').innerHTML = state.attempts.slice().reverse().map(a => `
    <div class="attempt-row">
      <div>
        <strong>${escapeHtml(a.subject || 'Latihan')}</strong><br>
        <small class="muted">${fmtDate(a.date)} · ${a.correct}/${a.total} benar</small>
      </div>
      <div class="attempt-score ${a.score >= 75 ? 'high' : a.score >= 50 ? 'mid' : 'low'}">${a.score}</div>
    </div>
  `).join('');
}

// ---------- PROFILE ----------
function renderProfile() {
  $('#profile-name').value = state.profile.name;
  $('#profile-level').value = state.profile.level || 'SMP';
}

$('#profile-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#profile-name').value.trim();
  if (!name) { toast('Nama tidak boleh kosong.', 'error'); return; }
  state.profile = { name, level: $('#profile-level').value };
  store.set('profile', state.profile);
  renderHome();
  $('#profile-status').textContent = '✅ Profil disimpan.';
  toast('Profil disimpan!', 'success');
});

// ---------- SERVICE WORKER ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// ---------- INIT ----------
renderHome();

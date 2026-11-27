import { useState, useRef, useEffect, useMemo } from 'react';
import { Send, X, Sparkles, Bot, Trash2 } from 'lucide-react';

const API_BASE = (() => {
  const envBase = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
  if (envBase) return envBase;
  if (typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) {
    return 'http://10.0.2.2:5000';
  }
  return '';
})();

const QUICK_PROMPTS = [
  'Arti kata "improve" dan contoh kalimat',
  'Bedanya "make" dan "do"',
  'Jelaskan simple present tense',
  'Koreksi kalimat: I go to school yesterday',
];

const BUILTIN_DICT = {
  improve: { id: 'meningkatkan, memperbaiki', example: 'I want to improve my English every day.', note: 'improve berarti membuat sesuatu menjadi lebih baik.' },
  make: { id: 'membuat, membuat sesuatu terjadi', example: 'She makes a cake every Sunday.', note: 'make dipakai untuk membuat atau menghasilkan sesuatu.' },
  do: { id: 'melakukan, mengerjakan', example: 'I do my homework after dinner.', note: 'do dipakai untuk aktivitas/pekerjaan, juga sebagai kata bantu pertanyaan.' },
  learn: { id: 'belajar', example: 'I learn five new words today.', note: 'learn = mendapatkan pengetahuan atau keterampilan.' },
  practice: { id: 'berlatih', example: 'You should practice speaking every day.', note: 'practice bisa kata kerja maupun kata benda.' },
  sentence: { id: 'kalimat', example: 'Write a sentence with this word.', note: 'Satu kalimat dimulai huruf kapital dan diakhiri tanda titik.' },
  word: { id: 'kata', example: 'This word has three letters.', note: 'word = satuan terkecil dalam kalimat.' },
  study: { id: 'belajar, menelaah', example: 'They study English at school.', note: 'study lebih fokus pada kegiatan belajar; learn lebih ke hasil yang didapat.' },
  speak: { id: 'berbicara', example: 'I speak English with my teacher.', note: 'speak untuk bahasa; say untuk kata atau kalimat tertentu.' },
  vocabulary: { id: 'kosa kata, perbendaharaan kata', example: 'Vocabulary helps you speak confidently.', note: 'vocabulary = kumpulan kata yang kamu kuasai.' },
  better: { id: 'lebih baik', example: 'My English is better now.', note: 'better adalah bentuk perbandingan dari good.' },
  yesterday: { id: 'kemarin', example: 'I visited my friend yesterday.', note: 'yesterday memakai past tense, bukan present tense.' },
};

const GRAMMAR_TOPICS = [
  {
    keys: ['simple present', 'present simple'],
    answer: '**Simple Present Tense**\n- **Fungsi:** kebiasaan, fakta, jadwal.\n- **Rumus:** subject + verb (-s/-es untuk he/she/it).\n- **Contoh:** She **works** in a bank. / They **play** football every Sunday.\n- **Negatif:** She **does not work** in a bank.',
  },
  {
    keys: ['simple past', 'past tense', 'past simple'],
    answer: '**Simple Past Tense**\n- **Fungsi:** kejadian yang sudah selesai di masa lalu.\n- **Rumus:** subject + verb-2. Kata bantu **did** untuk negatif/pertanyaan.\n- **Contoh:** I **went** to school yesterday. / He **did not go** to the party.\n- **Catatan:** dengan **did**, kata kerja kembali ke bentuk dasar: *Did you go?* (bukan *Did you went?*).',
  },
  {
    keys: ['present continuous', 'present progressive'],
    answer: '**Present Continuous**\n- **Fungsi:** kegiatan yang sedang berlangsung.\n- **Rumus:** subject + **am/is/are** + verb-ing.\n- **Contoh:** I **am studying** now. / She **is reading** a book.\n- **Catatan:** kata kerja seperti *know, love, believe* biasanya tidak memakai -ing.',
  },
  {
    keys: ['simple future', 'future tense', 'will'],
    answer: '**Simple Future**\n- **Fungsi:** rencana atau prediksi masa depan.\n- **Rumus:** subject + **will** + verb dasar.\n- **Contoh:** I **will call** you tomorrow. / It **will rain** tonight.\n- **Alternatif:** **be going to** untuk rencana yang sudah matang.',
  },
  {
    keys: ['article', 'a an the'],
    answer: '**Article: a, an, the**\n- **a/an** untuk benda yang belum spesifik: *a book*, *an apple*.\n- **an** dipakai sebelum bunyi vokal.\n- **the** untuk benda yang sudah jelas/spesifik: *The book on the table*.\n- **Contoh:** I bought **a** book. **The** book is interesting.',
  },
  {
    keys: ['countable', 'uncountable'],
    answer: '**Countable vs Uncountable**\n- **Countable** bisa dihitung: *a book, two books*.\n- **Uncountable** tidak bisa dihitung langsung: *water, rice, information*.\n- **Contoh:** I need **some water**, not *a water*. / She has **three books**.',
  },
];

function collectVocab(categories) {
  const map = new Map();
  Object.values(categories || {}).forEach(cat => {
    (cat?.words || []).forEach(word => {
      if (!Array.isArray(word) || !word[0]) return;
      const key = String(word[0]).toLowerCase();
      if (!map.has(key)) map.set(key, { id: String(word[1] || ''), example: `Can you use "${word[0]}" in a sentence?` });
    });
  });
  return map;
}

function lookupWord(word, vocab) {
  const key = String(word || '').toLowerCase().replace(/[^a-z'-]/g, '');
  if (!key) return null;
  return BUILTIN_DICT[key] || (vocab.has(key) ? vocab.get(key) : null);
}

function answerFromLocal(message, categories) {
  const text = String(message || '').trim();
  const lower = text.toLowerCase();
  const vocab = collectVocab(categories);

  const correction = text.match(/koreksi\s*(?:kalimat)?\s*[: ]\s*(.+)/i) || text.match(/correct\s*(?:this|the sentence)?\s*[: ]\s*(.+)/i);
  if (correction) {
    let fixed = correction[1].trim();
    const notes = [];
    if (/\byesterday\b/.test(fixed) && /\bgo\b/i.test(fixed)) {
      fixed = fixed.replace(/\bgo\b/i, 'went');
      notes.push('**yesterday** menandakan masa lalu, jadi **go** berubah jadi **went**.');
    }
    fixed = fixed.replace(/\bhe go\b/gi, 'he goes').replace(/\bshe go\b/gi, 'she goes');
    if (/\bhe go\b|\bshe go\b/i.test(correction[1])) notes.push('Subjek **he/she** pada simple present memakai kata kerja berakhiran **-s/-es**.');
    fixed = fixed.replace(/\bhe don't\b/gi, "he doesn't").replace(/\bshe don't\b/gi, "she doesn't").replace(/\bit don't\b/gi, "it doesn't");
    if (/\b(?:he|she|it) don't\b/i.test(correction[1])) notes.push('Untuk **he/she/it**, negatifnya adalah **doesn\'t** + kata kerja dasar.');
    fixed = fixed.replace(/\bmore better\b/gi, 'better').replace(/\bmore good\b/gi, 'better');
    if (/\bmore (?:better|good)\b/i.test(correction[1])) notes.push('**better** sudah bentuk perbandingan, jadi tidak perlu **more**.');
    fixed = fixed.replace(/\bdid you (?:went|saw|ate|made)\b/gi, m => m.replace(/went|saw|ate|made/, w => ({ went: 'go', saw: 'see', ate: 'eat', made: 'make' })[w.toLowerCase()]));
    if (/\bdid you (?:went|saw|ate|made)\b/i.test(correction[1])) notes.push('Setelah **did**, kata kerja memakai bentuk dasar: *Did you go?*');
    if (!notes.length) notes.push('Struktur kalimatnya sudah baik. Untuk koreksi gaya dan konteks yang lebih dalam, sertakan kalimat lain atau hubungkan server AI.');
    return `**Koreksi kalimat (mode lokal)**\n> ${fixed}\n\n${notes.map((n, i) => `${i + 1}. ${n}`).join('\n')}`;
  }

  if (/kelemahan|kekuatan|prompt|weakness|strength/.test(lower)) {
    return `**Prompt untuk mengubah kelemahan jadi kekuatan (mode lokal)**\n\n> Bertindaklah sebagai tutor bahasa Inggris yang reflektif. Untuk setiap kelemahan yang aku sebutkan, ubah menjadi: (1) nama kekuatan baru, (2) cara kerja konkret, (3) contoh kalimat/kasus, dan (4) satu latihan singkat. Gunakan Bahasa Indonesia yang ramah.\n\n**Contoh penerapan**\n- Tidak bisa membaca gambar → **Bisa membaca konteks dengan sangat teliti**: aku akan memintamu mengetik isi gambar, lalu aku bantu rangkum dan terjemahkan.\n- Tidak bisa mendengar audio → **Bisa melatih ejaan dan pelafalan lewat teks**: aku akan memberi fonetik sederhana dan contoh kalimat untuk kamu ucapkan.\n- Tidak terhubung server → **Punya kamus bawaan yang selalu aktif**: aku tetap menjawab arti kata, grammar, koreksi kalimat, dan kuis mini.\n\nSalin prompt di atas, lalu isi daftar kelemahanmu setelahnya.`;
  }

  const topic = GRAMMAR_TOPICS.find(t => t.keys.some(k => lower.includes(k)));
  if (topic) return `${topic.answer}\n\n_Mode lokal: penjelasan ini dari panduan bawaan aplikasi._`;

  if (/kuis|quiz|latihan singkat/.test(lower)) {
    const entries = [...vocab.entries()].slice(0, 5);
    if (!entries.length) return 'Belum ada kosakata di perangkat ini. Tambahkan kata dulu lewat menu Kosakata, lalu minta kuis lagi ya.';
    const questions = entries.map(([en], i) => `${i + 1}. Apa arti **${en}**?`).join('\n');
    const answers = entries.map(([en, info]) => `- **${en}** = ${info.id || 'lihat daftar kosakata'}`).join('\n');
    return `**Kuis mini kosakata (mode lokal)**\n${questions}\n\nCoba jawab dulu, lalu cocokkan dengan kunci:\n${answers}`;
  }

  const diffMatch = lower.match(/bedanya\s+([\w'-]+)\s+(?:dan|dengan|vs)\s+([\w'-]+)/i) || lower.match(/difference between\s+([\w'-]+)\s+(?:and|vs)\s+([\w'-]+)/i);
  if (diffMatch) {
    const [, a, b] = diffMatch;
    const infoA = lookupWord(a, vocab);
    const infoB = lookupWord(b, vocab);
    let special = '';
    if (/^(make|do)$/i.test(a) && /^(make|do)$/i.test(b)) {
      special = '\n- **make** = membuat/menghasilkan sesuatu: *make a cake, make a mistake*.\n- **do** = melakukan aktivitas atau kata bantu: *do homework, Do you like it?*';
    }
    return `**Bedanya "${a}" dan "${b}"**\n- **${a}**: ${infoA?.id || 'kata ini belum ada di kamus lokal; kirim contoh kalimat supaya lebih jelas.'}\n- **${b}**: ${infoB?.id || 'kata ini belum ada di kamus lokal; kirim contoh kalimat supaya lebih jelas.'}${special}\n\n_Mode lokal: untuk penjelasan yang lebih kaya, nyalakan server AI._`;
  }

  const quoted = text.match(/["']([^"']+)["']/);
  const meaningMatch = text.match(/(?:arti|terjemahkan|meaning of|what does)\s+([\w'-]+)/i);
  const candidate = quoted?.[1] || meaningMatch?.[1] || (/^[a-z'-]+(?: [a-z'-]+)?$/i.test(text) ? text : '');
  const words = candidate.split(/\s+/).filter(Boolean).slice(0, 2);
  const found = words.map(w => lookupWord(w, vocab)).filter(Boolean);
  if (found.length) {
    return found.map(info => `**Arti "${candidate}"**\n- **Arti:** ${info.id || 'lihat daftar kosakata'}\n- **Contoh:** ${info.example}\n- **Catatan:** ${info.note || 'Perhatikan konteks kalimatnya ya.'}`).join('\n\n') + '\n\n_Mode lokal: jawaban diambil dari kamus bawaan aplikasi._';
  }

  return `Saya sedang dalam **mode lokal** karena server AI belum terjangkau, tapi belajar tetap bisa jalan.\n\nCoba format ini:\n- \`arti improve\` atau \`arti kata "word"\`\n- \`bedanya make dan do\`\n- \`jelaskan simple present tense\`\n- \`koreksi: I go to school yesterday\`\n- \`kuis kosakata\`\n\nPertanyaanmu: **${text}** — belum ada di kamus lokal, jadi coba sertakan kata kuncinya ya.`;
}

function renderInline(text) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>;
    if (part.startsWith('*') && part.endsWith('*')) return <em key={i}>{part.slice(1, -1)}</em>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i} className="px-1 py-0.5 rounded bg-[#7fa393]/15 text-[0.92em] font-mono">{part.slice(1, -1)}</code>;
    return <span key={i}>{part}</span>;
  });
}

function MessageContent({ content }) {
  const lines = String(content || '').split('\n');
  return (
    <div className="space-y-1.5">
      {lines.map((line, i) => {
        const t = line.trim();
        if (!t) return <div key={i} className="h-1" />;
        if (t.startsWith('>')) {
          return (
            <blockquote key={i} className="pl-3 border-l-2 border-[#7fa393]/60 italic text-[0.95em] my-1 opacity-90">
              {renderInline(t.replace(/^>\s*/, ''))}
            </blockquote>
          );
        }
        const bullet = t.match(/^[-*]\s+(.*)/);
        const num = t.match(/^\d+\.\s+(.*)/);
        if (bullet) return <div key={i} className="flex gap-2"><span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-current/60 shrink-0" /><span>{renderInline(bullet[1])}</span></div>;
        if (num) return <div key={i} className="flex gap-2"><span className="opacity-70 shrink-0">{t.match(/^\d+\./)[0]}</span><span>{renderInline(num[1])}</span></div>;
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

export default function ChatAssistant({ isOpen, onClose, user, isDarkMode, jwt, categories }) {
  const initialGreeting = useMemo(
    () => `Halo${user ? `, ${user}` : ''}! Saya Asisten Kosakata Yuk. Tanyakan arti kata, contoh kalimat, grammar, atau minta koreksi kalimat bahasa Inggris.`,
    [user],
  );
  const [messages, setMessages] = useState([{ role: 'assistant', content: initialGreeting }]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [usingLocal, setUsingLocal] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const historyGenRef = useRef(0);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (!isOpen) return;
    scrollToBottom();
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(focusTimer);
  }, [isOpen, messages]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Muat riwayat chat dari server setiap panel dibuka (butuh login)
  useEffect(() => {
    if (!isOpen || !jwt) return;
    let cancelled = false;
    const generation = historyGenRef.current;
    const loadHistory = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/chat/history?limit=100`, {
          headers: { Authorization: 'Bearer ' + jwt },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || generation !== historyGenRef.current || !Array.isArray(data) || data.length === 0) return;
        setMessages(prev => {
          // Jangan timpa percakapan yang sudah berjalan di layar
          if (prev.length > 1) return prev;
          return [
            { role: 'assistant', content: initialGreeting },
            ...data.map(m => ({
              role: m.role === 'assistant' ? 'assistant' : 'user',
              content: String(m.content ?? ''),
            })),
          ];
        });
        setUsingLocal(false);
      } catch {
        /* server tidak terjangkau: biarkan sesi kosong, mode lokal tetap aktif */
      }
    };
    loadHistory();
    return () => { cancelled = true; };
  }, [isOpen, jwt, initialGreeting]);

  if (!isOpen) return null;

  const sendMessage = async (raw) => {
    const userMessage = String(raw || '').trim();
    if (!userMessage || loading) return;

    setInput('');
    const nextMessages = [...messages, { role: 'user', content: userMessage }];
    setMessages(nextMessages);
    setLoading(true);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let serverError = '';
    try {
      const history = messages
        .filter((m, i) => !(i === 0 && m.role === 'assistant'))
        .slice(-12)
        .map(m => ({ role: m.role, content: m.content }));

      const res = await fetch(API_BASE + '/api/asisten-kosakata', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(jwt ? { Authorization: 'Bearer ' + jwt } : {}),
        },
        body: JSON.stringify({ message: userMessage, history }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setMessages(prev => prev.slice(0, -1));
        window.dispatchEvent(new CustomEvent('kosakata:unauthorized'));
        return;
      }
      if (!res.ok) serverError = data?.error || `Server mengembalikan status ${res.status}.`;
      else if (!data?.reply) serverError = 'AI tidak memberikan jawaban.';
      if (serverError) {
        setMessages(prev => [...prev, { role: 'assistant', content: `Maaf, ${serverError}` }]);
        return;
      }
      setUsingLocal(false);
      setMessages(prev => [...prev, { role: 'assistant', content: data.reply }]);
    } catch (err) {
      if (serverError) return;
      void err;
      setUsingLocal(true);
      setMessages(prev => [...prev, { role: 'assistant', content: answerFromLocal(userMessage, categories) }]);
    } finally {
      clearTimeout(timer);
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleSend = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const clearChat = async () => {
    if (loading) return;
    historyGenRef.current += 1;
    setMessages([{ role: 'assistant', content: initialGreeting }]);
    setInput('');
    setUsingLocal(false);
    if (jwt) {
      try {
        const res = await fetch(`${API_BASE}/api/chat/history`, {
          method: 'DELETE',
          headers: { Authorization: 'Bearer ' + jwt },
        });
        if (!res.ok) alert('Gagal menghapus riwayat chat di server.');
      } catch {
        alert('Gagal menghapus riwayat chat di server.');
      }
    }
    setTimeout(() => inputRef.current?.focus(), 50);
  };



  const panel = isDarkMode
    ? 'bg-[#1b2124]/95 border-[#30393d] text-[#eef3f0]'
    : 'bg-[#fbfdfc]/95 border-[#dfe7e2] text-[#1f2b27]';
  const muted = isDarkMode ? 'text-[#91a09a]' : 'text-[#697972]';
  const soft = isDarkMode ? 'bg-[#151a1c] border-[#30393d]' : 'bg-[#f3f7f5] border-[#dfe7e2]';
  const userBubble = 'bg-gradient-to-r from-[#4f7265] to-[#3f6255] text-[#f7fbf9]';
  const botBubble = isDarkMode ? 'bg-[#232b2e] border-[#30393d] text-[#e6ece9]' : 'bg-white border-[#e3ebe6] text-[#24312d]';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/35 backdrop-blur-sm anim-fade-in" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Asisten Kosakata" className={`w-full max-w-lg h-[85vh] sm:h-[620px] flex flex-col rounded-[28px] shadow-2xl border ${panel} overflow-hidden anim-scale-in glass`}>
        <div className={`p-4 sm:p-5 border-b ${isDarkMode ? 'border-[#30393d] bg-[#1b2124]/70' : 'border-[#e3ebe6] bg-white/50'} flex items-center justify-between shrink-0`}>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-[#6d9384] to-[#4a6b5f] rounded-2xl text-white shadow-lg shadow-[#4a6b5f]/20">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                Asisten Kosakata <Sparkles className="w-3.5 h-3.5 text-[#6d9384] fill-current" />
                {usingLocal && <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${soft}`}>Offline</span>}
              </h3>
              <p className={`text-[11px] ${muted}`}>
                {usingLocal ? 'Mode lokal • kamus bawaan aktif' : 'Tutor Inggris • bisa tanya apa saja'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={clearChat} className={`p-2.5 rounded-xl border transition ${soft} ${muted} hover:opacity-80`} aria-label="Chat baru" title="Chat baru">
              <Trash2 className="w-4 h-4" />
            </button>
            <button onClick={onClose} className={`p-2.5 rounded-xl border transition ${soft} ${muted} hover:opacity-80`} aria-label="Tutup">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body Pesan Chat */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 scrollbar-soft">
          {messages.map((msg, index) => (
            <div key={index} className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'} anim-fade-up`}>
              {msg.role === 'assistant' && (
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${isDarkMode ? 'bg-[#283732] text-[#b9d6c8]' : 'bg-[#e7efeb] text-[#3f6255]'}`}>
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div className={`max-w-[86%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words ${msg.role === 'user' ? `${userBubble} rounded-tr-md shadow-md` : `${botBubble} border rounded-tl-md`}`}>
                <MessageContent content={msg.content} />
              </div>
              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#6d9384] to-[#4a6b5f] text-white flex items-center justify-center shrink-0 font-bold text-xs">
                  {(user || 'U').charAt(0).toUpperCase()}
                </div>
              )}
            </div>
          ))}

          {!loading && messages.length <= 2 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {QUICK_PROMPTS.map((p) => (
                <button key={p} type="button" onClick={() => sendMessage(p)} className={`text-xs px-3 py-2 rounded-xl border transition ${soft} ${muted} hover:opacity-90`}>
                  {p}
                </button>
              ))}
            </div>
          )}
          {loading && (
            <div className="flex gap-2.5 items-center anim-fade-up">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${isDarkMode ? 'bg-[#283732] text-[#b9d6c8]' : 'bg-[#e7efeb] text-[#3f6255]'}`}>
                <Bot className="w-4 h-4" />
              </div>
              <div className={`px-4 py-3 rounded-2xl text-sm border ${botBubble} ${muted}`}>Sedang mengetik...</div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Footer Input Chat */}
        <form onSubmit={handleSend} className={`p-3 sm:p-4 border-t ${isDarkMode ? 'border-[#30393d] bg-[#1b2124]/70' : 'border-[#e3ebe6] bg-white/50'} flex gap-2 shrink-0`}>
          <input
            ref={inputRef}
            type="text"
            placeholder="Tanya arti kata, grammar, atau minta koreksi..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(input); } }}
            className={`flex-1 px-4 py-3 border rounded-xl text-sm focus:outline-none transition ${isDarkMode ? 'bg-[#151a1c] border-[#30393d] text-[#eef3f0] placeholder:text-[#64706b] focus:border-[#7fa393]' : 'bg-[#f5f8f6] border-[#dde5e0] text-[#1f2b27] placeholder:text-[#94a19b] focus:border-[#739688]'}`}
          />
          <button type="submit" disabled={loading || !input.trim()} className="px-4 py-3 bg-gradient-to-r from-[#4f7265] to-[#3f6255] hover:from-[#45675b] hover:to-[#38574c] disabled:opacity-50 text-white font-semibold rounded-xl text-sm flex items-center justify-center transition shadow-lg shadow-[#4a6b5f]/20" aria-label="Kirim">
            <Send className="w-4 h-4" />
          </button>
        </form>

      </div>
    </div>
  );
}
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, CheckCircle2, ChevronRight, Headphones, Mic, MicOff,
  RotateCcw, Volume2, XCircle,
} from 'lucide-react';
import { focusRing, getTheme } from './theme/theme';

export default function ListeningTalk({ onBack, isDarkMode, categories }) {
  const [mode, setMode] = useState('menu');
  const [currentList, setCurrentList] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [isFinished, setIsFinished] = useState(false);

  const [userListenInput, setUserListenInput] = useState('');
  const [listenFeedback, setListenFeedback] = useState(null);

  const [isListeningMic, setIsListeningMic] = useState(false);
  const [spokenText, setSpokenText] = useState('');
  const [talkFeedback, setTalkFeedback] = useState(null);
  useEffect(() => { talkFeedbackRef.current = talkFeedback; }, [talkFeedback]);

  const recognitionRef = useRef(null);
  const timeoutRef = useRef(null);
  const sessionRef = useRef(0);
  const micErrorRef = useRef(false);
  const talkFeedbackRef = useRef(null);

  const stopRecognition = () => {
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch { /* empty */ }
      recognitionRef.current = null;
    }
    setIsListeningMic(false);
  };

  useEffect(() => () => {
    sessionRef.current += 1;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch { /* empty */ }
      recognitionRef.current = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);

  const loadWords = () => {
    const seen = new Set();
    const allWords = [];
    Object.values(categories || {}).forEach(cat => {
      (cat?.words || []).forEach(word => {
        if (!Array.isArray(word) || !word[0]) return;
        const key = String(word[0]).toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        allWords.push(word);
      });
    });
    return allWords.sort(() => Math.random() - 0.5).slice(0, 10);
  };

  const resetRound = () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    talkFeedbackRef.current = null;
    setCurrentList([]);
    setCurrentIndex(0);
    setScore(0);
    setUserListenInput('');
    setListenFeedback(null);
    setSpokenText('');
    setTalkFeedback(null);
    setIsFinished(false);
  };

  const startSession = (nextMode) => {
    const words = loadWords();
    if (words.length === 0) {
      alert('Belum ada kosakata untuk latihan. Tambahkan kata terlebih dahulu.');
      return;
    }
    sessionRef.current += 1;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    stopRecognition();
    resetRound();
    setCurrentList(words);
    setMode(nextMode);
  };

  const speakText = (text) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      window.speechSynthesis.speak(utterance);
    }
  };

  const norm = (s) => String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const handleCheckListening = (e) => {
    e.preventDefault();
    const currentWord = currentList[currentIndex];
    if (!userListenInput.trim() || !currentWord || listenFeedback !== null) return;

    const isCorrect = norm(userListenInput) === norm(currentWord[0]);
    if (isCorrect) {
      setScore(prev => prev + 1);
      setListenFeedback('correct');
    } else {
      setListenFeedback('incorrect');
    }

    const token = sessionRef.current;
    const index = currentIndex;
    const total = currentList.length;
    timeoutRef.current = setTimeout(() => {
      if (token !== sessionRef.current) return;
      setListenFeedback(null);
      setUserListenInput('');
      if (index + 1 < total) setCurrentIndex(index + 1);
      else setIsFinished(true);
    }, 1500);
  };

  const startSpeechRecognition = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Maaf, browser kamu tidak mendukung fitur pengenalan suara (Speech Recognition). Coba gunakan Google Chrome.");
      return;
    }
    const currentWord = currentList[currentIndex];
    if (!currentWord || isListeningMic || talkFeedback !== null) return;

    stopRecognition();
    micErrorRef.current = false;
    talkFeedbackRef.current = null;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setIsListeningMic(true);
      setSpokenText('Mendengarkan suara kamu...');
    };

    recognition.onresult = (event) => {
      if (talkFeedbackRef.current !== null) return;
      const transcript = String(event.results[0]?.[0]?.transcript || '').toLowerCase();
      if (!transcript) return;
      setSpokenText(transcript);
      const target = norm(currentWord[0]);
      const heard = norm(transcript);
      const words = heard.split(' ').filter(Boolean);
      const isCorrect = heard === target || words.includes(target);
      const verdict = isCorrect ? 'correct' : 'incorrect';
      talkFeedbackRef.current = verdict;
      setTalkFeedback(verdict);
      if (isCorrect) {
        setScore(prev => prev + 1);
      }
    };

    recognition.onerror = () => {
      micErrorRef.current = true;
      setSpokenText('Gagal mendengarkan suara. Coba lagi.');
      setIsListeningMic(false);
    };

    recognition.onend = () => {
      setIsListeningMic(false);
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      if (micErrorRef.current) {
        micErrorRef.current = false;
        return;
      }
      if (talkFeedbackRef.current === null) {
        setSpokenText(prev => prev && prev !== 'Mendengarkan suara kamu...' ? prev : 'Suara tidak terdeteksi. Coba lagi ya.');
        return;
      }
      const token = sessionRef.current;
      const index = currentIndex;
      const total = currentList.length;
      timeoutRef.current = setTimeout(() => {
        if (token !== sessionRef.current) return;
        setTalkFeedback(null);
        setSpokenText('');
        if (index + 1 < total) setCurrentIndex(index + 1);
        else setIsFinished(true);
      }, 1500);
    };

    try {
      recognition.start();
    } catch {
      micErrorRef.current = true;
      setSpokenText('Gagal memulai mikrofon. Coba lagi.');
      setIsListeningMic(false);
    }
  };

  const theme = getTheme(isDarkMode);
  const ring = focusRing;
  const panel = `${theme.cardStatic} border rounded-[28px]`;
  const chip = `inline-flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-full ${theme.chip}`;
  const primaryBtn = `${theme.btnPrimary} ${ring} font-bold text-xs transition disabled:opacity-50`;
  const secondaryBtn = `${theme.btnSecondary} ${ring} font-bold text-xs transition`;
  const progressPercent = mode === 'menu' || !currentList.length ? 0
    : Math.round(((currentIndex + (listenFeedback !== null || talkFeedback !== null ? 1 : 0)) / currentList.length) * 100);
  const currentWord = currentList[currentIndex] || null;

  const progressBar = (
    <div className={`h-1.5 rounded-full ${theme.track} overflow-hidden`} aria-hidden="true">
      <div className={`h-full rounded-full ${theme.bar} transition-all duration-500`} style={{ width: `${progressPercent}%` }} />
    </div>
  );

  return (
    <div className="space-y-5 max-w-4xl mx-auto anim-fade-up">
      <header className={`${panel} px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3`}>
        <button
          onClick={() => {
            sessionRef.current += 1;
            if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
            stopRecognition();
            if ('speechSynthesis' in window) window.speechSynthesis.cancel();
            if (mode === 'menu') onBack();
            else { resetRound(); setMode('menu'); }
          }}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs ${secondaryBtn}`}
        >
          <ArrowLeft className="w-4 h-4" /> Kembali
        </button>
        <div className="flex items-center gap-3 text-right">
          <div className={`hidden sm:flex w-10 h-10 rounded-2xl items-center justify-center ${theme.chip}`}>
            <Headphones className={`w-5 h-5 ${theme.accentText}`} />
          </div>
          <div>
            <p className={`text-[10px] font-bold uppercase tracking-[0.18em] ${theme.accentText}`}>Listening & Talk</p>
            <p className={`text-xs ${theme.subText}`}>Latihan mendengar dan pelafalan kosakata</p>
          </div>
        </div>
      </header>

      {mode === 'menu' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <button
            onClick={() => startSession('listening')}
            className={`${theme.card} border p-6 sm:p-7 rounded-[28px] text-left space-y-4 group`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${theme.chip}`}>
                <Volume2 className={`w-6 h-6 ${theme.accentText}`} />
              </div>
              <span className={chip}>10 kata</span>
            </div>
            <div className="space-y-2">
              <h3 className={`text-lg font-bold ${theme.titleText}`}>Mendengarkan</h3>
              <p className={`text-xs leading-relaxed ${theme.subText}`}>Dengarkan pelafalan kata bahasa Inggris, lalu ketik ejaannya dengan benar.</p>
            </div>
            <span className={`inline-flex items-center gap-1 text-xs font-bold ${theme.accentText}`}>
              Mulai latihan <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </span>
          </button>

          <button
            onClick={() => startSession('talk')}
            className={`${theme.card} border p-6 sm:p-7 rounded-[28px] text-left space-y-4 group`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${theme.chip}`}>
                <Mic className={`w-6 h-6 ${theme.accentText}`} />
              </div>
              <span className={chip}>10 kata</span>
            </div>
            <div className="space-y-2">
              <h3 className={`text-lg font-bold ${theme.titleText}`}>Berbicara</h3>
              <p className={`text-xs leading-relaxed ${theme.subText}`}>Ucapkan kosakata lewat mikrofon untuk menguji pelafalanmu secara langsung.</p>
            </div>
            <span className={`inline-flex items-center gap-1 text-xs font-bold ${theme.accentText}`}>
              Mulai latihan <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </span>
          </button>
        </div>
      )}

      {currentList.length === 0 && mode !== 'menu' && (
        <div className={`${panel} p-8 text-center text-sm ${theme.subText}`}>
          Belum ada kosakata untuk latihan. Kembali dan tambahkan kata terlebih dahulu.
        </div>
      )}

      {mode === 'listening' && !isFinished && currentWord && (
        <div className={`${panel} p-6 sm:p-8 space-y-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className={`text-[10px] font-bold uppercase tracking-[0.18em] ${theme.accentText}`}>Listening</p>
              <p className={`text-xs mt-1 ${theme.subText}`}>Soal {currentIndex + 1} dari {currentList.length}</p>
            </div>
            <span className={chip}>Skor {score}</span>
          </div>
          {progressBar}

          <div className={`${theme.soft} border ${theme.line} rounded-[24px] p-6 sm:p-8 flex flex-col items-center text-center gap-3`}>
            <button
              onClick={() => speakText(currentWord[0])}
              className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center ring-8 ring-teal-500/10 ${primaryBtn}`}
              title="Putar audio"
              aria-label="Putar audio"
            >
              <Volume2 className="w-9 h-9 sm:w-10 sm:h-10" />
            </button>
            <p className={`text-xs font-semibold ${theme.titleText}`}>Klik ikon untuk mendengarkan kata</p>
            <p className={`text-xs ${theme.subText}`}>Petunjuk arti: <strong className={theme.accentText}>{currentWord[1]}</strong></p>
          </div>

          <form onSubmit={handleCheckListening} className="space-y-3">
            <label className={`block text-xs font-semibold ${theme.subText}`} htmlFor="listening-answer">Tulis kata yang kamu dengar</label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                id="listening-answer"
                type="text"
                placeholder="Ketik ejaan kata..."
                value={userListenInput}
                onChange={(e) => setUserListenInput(e.target.value)}
                disabled={listenFeedback !== null}
                className={`flex-1 px-4 py-3.5 border rounded-xl text-sm text-center font-bold uppercase tracking-wider ${theme.inputBg} ${ring} disabled:opacity-60`}
                autoFocus
              />
              <button type="submit" disabled={listenFeedback !== null || !userListenInput.trim()} className={`sm:px-6 py-3.5 rounded-xl ${primaryBtn}`}>
                Periksa
              </button>
            </div>
          </form>

          {listenFeedback !== null && (
            <div
              role="status"
              className={`flex items-center justify-center gap-2 text-xs font-bold px-4 py-3 rounded-xl border ${
                listenFeedback === 'correct' ? theme.chip : theme.badBox
              }`}
            >
              {listenFeedback === 'correct'
                ? <><CheckCircle2 className={`w-4 h-4 ${theme.good}`} /> Benar sekali! Hebat!</>
                : <><XCircle className={`w-4 h-4 ${theme.bad}`} /> Kurang tepat. Jawabannya: {currentWord[0]}</>}
            </div>
          )}
        </div>
      )}

      {mode === 'talk' && !isFinished && currentWord && (
        <div className={`${panel} p-6 sm:p-8 space-y-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className={`text-[10px] font-bold uppercase tracking-[0.18em] ${theme.accentText}`}>Speaking</p>
              <p className={`text-xs mt-1 ${theme.subText}`}>Soal {currentIndex + 1} dari {currentList.length}</p>
            </div>
            <span className={chip}>Skor {score}</span>
          </div>
          {progressBar}

          <div className={`${theme.soft} border ${theme.line} rounded-[24px] p-6 sm:p-8 text-center space-y-2`}>
            <span className={`block text-[10px] font-bold uppercase tracking-[0.18em] ${theme.subText}`}>Ucapkan kata ini</span>
            <h2 className={`text-4xl sm:text-5xl font-black tracking-tight break-words ${theme.titleText}`}>{currentWord[0]}</h2>
            <p className={`text-xs ${theme.subText}`}>Artinya: <strong className={theme.accentText}>{currentWord[1]}</strong></p>
          </div>

          <div className="flex flex-col items-center gap-3 py-2">
            <button
              onClick={startSpeechRecognition}
              disabled={isListeningMic || talkFeedback !== null}
              className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center ring-8 transition ring-teal-500/10 disabled:opacity-60 ${
                isListeningMic ? 'bg-rose-500 text-white animate-pulse' : primaryBtn
              }`}
              aria-label={isListeningMic ? 'Hentikan perekaman' : 'Mulai perekaman'}
            >
              {isListeningMic ? <MicOff className="w-9 h-9 sm:w-10 sm:h-10" /> : <Mic className="w-9 h-9 sm:w-10 sm:h-10" />}
            </button>
            <p className={`text-xs text-center font-medium ${theme.subText}`}>
              {isListeningMic ? 'Sedang mendengarkan... silakan bicara' : 'Tekan mikrofon lalu ucapkan kata di atas'}
            </p>
          </div>

          {spokenText && (
            <div className={`p-3.5 rounded-xl border text-xs font-medium ${theme.inputBg}`} role="status">
              Deteksi suara: <span className={`font-bold ${theme.accentText}`}>"{spokenText}"</span>
            </div>
          )}

          {talkFeedback !== null && (
            <div
              role="status"
              className={`flex items-center justify-center gap-2 text-xs font-bold px-4 py-3 rounded-xl border ${
                talkFeedback === 'correct' ? theme.chip : theme.badBox
              }`}
            >
              {talkFeedback === 'correct'
                ? <><CheckCircle2 className={`w-4 h-4 ${theme.good}`} /> Pelafalan benar!</>
                : <><XCircle className={`w-4 h-4 ${theme.bad}`} /> Belum tepat, coba lebih jelas lagi ya!</>}
            </div>
          )}
        </div>
      )}

      {isFinished && currentList.length > 0 && (
        <div className={`${panel} p-6 sm:p-8 space-y-6 text-center`}>
          <div className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${theme.chip}`}>
            <CheckCircle2 className={`w-7 h-7 ${theme.accentText}`} />
          </div>
          <div className="space-y-1">
            <h2 className={`text-xl sm:text-2xl font-bold ${theme.titleText}`}>Latihan selesai!</h2>
            <p className={`text-xs ${theme.subText}`}>Kerja bagus, pertahankan konsistensimu.</p>
          </div>
          <div className={`${theme.soft} border ${theme.line} rounded-[24px] p-6 space-y-4`}>
            <div className={`text-5xl sm:text-6xl font-black ${theme.accentText}`}>
              {Math.round((score / currentList.length) * 100)}%
            </div>
            <p className={`text-xs font-medium ${theme.subText}`}>
              Skor benar: <span className={`font-bold ${theme.accentText}`}>{score}</span> dari {currentList.length} soal
            </p>
            {progressBar}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <button onClick={() => { resetRound(); setMode('menu'); }} className={`py-3.5 rounded-xl ${secondaryBtn}`}>
              Pilih Menu Lain
            </button>
            <button onClick={() => startSession(mode)} className={`py-3.5 rounded-xl flex items-center justify-center gap-2 ${primaryBtn}`}>
              <RotateCcw className="w-4 h-4" /> Ulangi Latihan
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

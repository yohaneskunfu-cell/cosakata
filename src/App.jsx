import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Volume2, ArrowLeft, GraduationCap, Play, Plus, Trash2, Sun, Moon,
  ChevronRight, LogOut, User, Menu, X, Home, MessageSquare, Shield,
  Activity, Loader2, Hash, Briefcase, Bus, BookOpen, CheckCircle2, XCircle,
  Trophy, Users, Percent, Clock, RotateCcw, Megaphone, ClipboardList, Send,
  Key, Copy, Check, Smartphone, Monitor, Eye, EyeOff, Lock, UserPlus, Info, Search,
  Mic, Bot
} from 'lucide-react';
import { categories as initialCategories } from './data';
import ChatAssistant from './ChatAssistant';
import ListeningTalk from './ListeningTalk';
import { pekerjaanData } from './data/Pekerjaan';
import { transportasiData } from "./data/transportasi";
import { rumahData } from "./data/rumah";
import { jurusanVocab } from "./data/jurusan";
import { tambahanData } from "./data/tambahan";
import { API_BASE, LS, api, clearInvalidatedJwt, isAuthFailure, isJwtExpired, isLegacyJwt, isRetryableStatus, storageKeyName, stripSecret } from './services/api';
import { focusRing as appFocusRing, getFieldClass, getTheme } from './theme/theme';
import { EmptyText as BaseEmptyText, IconTile as BaseIconTile, Logo as BaseLogo } from './components/UiPrimitives';
import BottomNav from './components/BottomNav';
import InstallApkEdgeButton from './components/InstallApkEdgeButton';
import { useFriends } from './features/friends/useFriends';
import FriendsPage from './features/friends/FriendsPage';
import { useAdminChannel } from './features/messages/useAdminChannel';
import AdminChannel from './features/messages/AdminChannel';
import { useStudyTogether } from './features/study/useStudyTogether';
import StudyTogether from './features/study/StudyTogether';
import { fmtTime, nowText } from './utils/format';

/* ------------------------------------------------------------------ */
/*  Helper                                                             */
/* ------------------------------------------------------------------ */
const ones = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function numberToWords(n) {
  if (n === 0) return "zero";
  if (n === 100) return "one hundred";
  let str = "";
  if (n >= 20) {
    str += tens[Math.floor(n / 10)];
    if (n % 10 > 0) str += "-" + ones[n % 10];
  } else {
    str += ones[n];
  }
  return str.trim();
}

const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
const uid = (p = '') => p + Date.now() + Math.random().toString(36).slice(2, 7);
const SESSION_SCHEMA = 2;
const INSTALL_BUTTON_SIDE = 'right';

// Token sekali pakai (acak kriptografis)
const genTokenCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = new Uint32Array(8);
  crypto.getRandomValues(a);
  return 'BN-' + [...a].map(n => chars[n % chars.length]).join('');
};

const deviceInfo = () => {
  const ua = navigator.userAgent;
  return { device: /Mobi|Android|iPhone|iPad/i.test(ua) ? 'HP' : 'Desktop', ua };
};

const mergeSavedCategories = (base, saved) => {
  if (!saved || typeof saved !== 'object') return base;
  const merged = { ...base };
  for (const [key, custom] of Object.entries(saved)) {
    if (!custom || typeof custom !== 'object') continue;
    const original = base[key];
    if (!original || !Array.isArray(custom.words)) {
      merged[key] = custom;
      continue;
    }
    const seen = new Set();
    const words = [];
    for (const word of [...(original.words || []), ...custom.words]) {
      const k = String(word?.[0] || '').toLowerCase();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      words.push(word);
    }
    merged[key] = { ...original, ...custom, words };
  }
  return merged;
};

const PENDING_WRITES_KEY = 'kosakata_pending_writes';
const getPendingWrites = () => LS.get(PENDING_WRITES_KEY, []);
const clearPendingWrites = (key) => {
  LS.set(PENDING_WRITES_KEY, getPendingWrites().filter(p => p.key !== key));
};
const pendingId = (item) => String(item?.id ?? item?.code ?? '');
const addPendingWrite = (path, body, key, items, method = 'POST') => {
  const list = getPendingWrites();
  const batch = Array.isArray(items) ? items : [items];
  if (!batch.length) return;
  if (list.some(p => p.key === key && (p.method || 'POST') === method && pendingId(p.items?.[0]) === pendingId(batch[0]))) return;
  LS.set(PENDING_WRITES_KEY, [...list, { path, body, key, items: batch, method }].slice(-200));
};
const flushPendingWrites = async (jwt) => {
  const list = getPendingWrites();
  if (!jwt || list.length === 0) return;
  const remaining = [];
  for (const p of list) {
    const r = await api(p.path, { method: p.method || 'POST', body: p.body, jwt });
    if (!r?.ok) remaining.push(p);
  }
  LS.set(PENDING_WRITES_KEY, remaining);
};
const mergePendingRecords = (serverItems, key) => {
  const pending = getPendingWrites().filter(p => p.key === key).flatMap(p => p.items || []);
  if (!pending.length) return serverItems;
  const serverIds = new Set(serverItems.map(item => pendingId(item)));
  const merged = [...serverItems, ...pending.filter(item => !serverIds.has(pendingId(item)))];
  return merged.sort((a, b) =>
    (Number(b.ts) || Number(b.createdAt) || 0) - (Number(a.ts) || Number(a.createdAt) || 0));
};

// Kompresi foto profil menjadi data URL kecil (maks 128x128 JPEG)
const resizeImageToDataUrl = (file, size = 128) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error('Gagal membaca file.'));
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const scale = Math.min(size / img.width, size / img.height, 1);
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      try { resolve(canvas.toDataURL('image/jpeg', 0.82)); }
      catch (e) { reject(e); }
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});
const categoryIconMap = { pekerjaan: Briefcase, transportasi: Bus, rumah: Home };

const SEED_USERS = [
  // Ganti password ini. Untuk produksi, akun disimpan & di-hash di server.
  { id: 'a1', username: 'admin', password: 'admin123', role: 'admin', name: 'Administrator' },
  { id: 'g1', username: 'guru1', password: 'guru123', role: 'guru', name: 'Bu Sari' },
  { id: 'g2', username: 'guru2', password: 'guru123', role: 'guru', name: 'Pak Budi' },
];

/* ------------------------------------------------------------------ */
/*  App                                                                */
/* ------------------------------------------------------------------ */
export default function App() {
  const [isDarkMode, setIsDarkMode] = useState(() => LS.get('kosakata_dark_mode', false));

  /* ---------------- SESI ---------------- */
  // Sesi tidak dipakai sebelum tervalidasi, sehingga tidak ada request terlindungi
  // yang terkirim sebelum pengguna benar-benar masuk.
  const [session, setSession] = useState(null); // { user, jwt }
  const [authChecking, setAuthChecking] = useState(true);
  const sessionRef = useRef(null);
  const loggingOutRef = useRef(false);
  const user = session?.user || null;
  const isAdmin = user?.role === 'admin';
  const isTeacher = user?.role === 'guru';
  const isStaff = isAdmin || isTeacher;
  const isStudent = user?.role === 'siswa';
  const isBN = isStudent && !!user.isBN;

  /* ---------------- DATA ---------------- */
  const [users, setUsers] = useState(() => {
    const saved = LS.get('kosakata_users', null);
    if (saved) {
      // Bersihkan akun yang sudah dihapus dari seed (mis. guru_inggris) agar tidak muncul lagi.
      const cleaned = (Array.isArray(saved) ? saved : []).filter(u => u?.id !== 'g3' && u?.username !== 'guru_inggris');
      if (cleaned.length !== (Array.isArray(saved) ? saved.length : 0)) LS.set('kosakata_users', cleaned);
      return cleaned;
    }
    LS.set('kosakata_users', SEED_USERS);
    return SEED_USERS;
  });
  const [tokens, setTokens] = useState(() => LS.get('kosakata_tokens', []));
  const [activityLogs, setActivityLogs] = useState(() => LS.get('kosakata_logs', []));
  const [studentReports, setStudentReports] = useState(() => LS.get('kosakata_reports', []));
  const [announcements, setAnnouncements] = useState(() => LS.get('kosakata_announcements', []));
  const [customQuizzes, setCustomQuizzes] = useState(() => LS.get('kosakata_custom_quizzes', []));

  const [categories, setCategories] = useState(() => {
    const base = { ...initialCategories, ...tambahanData };
    if (pekerjaanData) base.pekerjaan = pekerjaanData;
    if (transportasiData) base.transportasi = transportasiData;
    if (rumahData) base.rumah = rumahData;
    for (const [key, sub] of Object.entries(jurusanVocab?.categories || {})) {
      base['jurusan_' + key] = { ...sub, words: [...(sub.words || [])] };
    }
    const saved = LS.get('kosakata_categories', null);
    return mergeSavedCategories(base, saved);
  });

  /* ---------------- UI ---------------- */
  const [screen, setScreen] = useState('auth');
  const [activeCategoryKey, setActiveCategoryKey] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);

  // Auth form
  const [authMode, setAuthMode] = useState('login');
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [regForm, setRegForm] = useState({ name: '', username: '', password: '', token: '' });
  const [authErr, setAuthErr] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);

  // Kosakata
  const [newEnWord, setNewEnWord] = useState('');
  const [newIdWord, setNewIdWord] = useState('');

  // Guru: soal, token
  const [contentTarget, setContentTarget] = useState('siswa-bn');
  const [quizTitleInput, setQuizTitleInput] = useState('');
  const [draftQuestions, setDraftQuestions] = useState([]);
  const [qText, setQText] = useState('');
  const [qOpts, setQOpts] = useState(['', '', '', '']);
  const [qCorrect, setQCorrect] = useState(0);
  const [tokenCount, setTokenCount] = useState(1);
  const [generatingTokens, setGeneratingTokens] = useState(false);
  const [copiedToken, setCopiedToken] = useState(null);
  const [deletingTokenCode, setDeletingTokenCode] = useState(null);

  // Pantau login
  const [logFilter, setLogFilter] = useState('all');
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Pantau akun (admin)
  const [accountFilter, setAccountFilter] = useState('all');
  const [accountQuery, setAccountQuery] = useState('');
  const [serverUsers, setServerUsers] = useState(() => {
    const cached = LS.get('kosakata_server_users', null);
    if (!Array.isArray(cached)) return null;
    const cleaned = cached.filter(u => u?.id !== 'g3' && u?.username !== 'guru_inggris');
    if (cleaned.length !== cached.length) LS.set('kosakata_server_users', cleaned);
    return cleaned;
  });
  // Pengaturan akun sendiri
  const [profileForm, setProfileForm] = useState({ name: '', username: '', password: '', avatar: null });
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileAvatarBusy, setProfileAvatarBusy] = useState(false);
  const [profileErr, setProfileErr] = useState('');
  const [profileSaved, setProfileSaved] = useState(false);

  const [editingAccount, setEditingAccount] = useState(null); // account object being edited
  const [editAccountForm, setEditAccountForm] = useState({ name: '', username: '', password: '', avatar: null });
  const [editAccountBusy, setEditAccountBusy] = useState(false);
  const [editAccountErr, setEditAccountErr] = useState('');
  const [deletingAccountId, setDeletingAccountId] = useState(null);
  const [accountsLoading, setAccountsLoading] = useState(false);

  // Pesan pribadi
  const [contacts, setContacts] = useState(() => {
    const cached = LS.get('kosakata_contacts', null);
    return Array.isArray(cached) ? cached : [];
  });
  const [contactsLoading, setContactsLoading] = useState(false);
  const [activeContactId, setActiveContactId] = useState(null);
  const [dmMessages, setDmMessages] = useState([]);
  const [dmLoading, setDmLoading] = useState(false);
  const [dmInput, setDmInput] = useState('');
  const [dmSending, setDmSending] = useState(false);
  const [localDmMessages, setLocalDmMessages] = useState(() => LS.get('kosakata_dm', []));
  const [contactQuery, setContactQuery] = useState('');
  const [dmError, setDmError] = useState('');
  const dmEndRef = useRef(null);

  // Pertemanan siswa (server)
  const [friendUsername, setFriendUsername] = useState('');
  const [friendQuery, setFriendQuery] = useState('');
  const [studyFriend, setStudyFriend] = useState(null);
  const friendsChangedRef = useRef(() => {});
  const handleFriendsChanged = useCallback(() => friendsChangedRef.current(), []);
  const friends = useFriends({ jwt: session?.jwt, isStudent, enabled: screen === 'friends', onChanged: handleFriendsChanged });
  const channel = useAdminChannel({
    jwt: session?.jwt,
    enabled: (isStaff && screen === 'messages') || (isStudent && screen === 'channel'),
  });
  const study = useStudyTogether({ jwt: session?.jwt, friend: studyFriend });

  // Pengumuman dibaca (per siswa)
  const [annSeen, setAnnSeen] = useState(() => {
    const s = LS.get('kosakata_session', null);
    return s ? LS.get('kosakata_ann_seen_' + s.user.id, 0) : 0;
  });

  const [quizState, setQuizState] = useState({
    title: '', questions: [], allOptionsPool: [], idx: 0, score: 0,
    answered: false, selectedOption: null, currentOptions: [], results: [],
    quizId: null, returnTo: 'home'
  });
  const quizAnsweredRef = useRef(false);
  const skipPullUntilRef = useRef({});

  useEffect(() => { LS.set('kosakata_dark_mode', isDarkMode); }, [isDarkMode]);

  // Kembali ke atas setiap pindah layar agar konten baru langsung terlihat.
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [screen]);

  // Bersihkan sekali: akun lama yang hanya tersimpan di perangkat ini (bukan di
  // database) dihapus. Akun resmi sekarang hanya admin, guru1, guru2, dan
  // siswa yang terdaftar lewat server.
  useEffect(() => {
    if (LS.get('kosakata_cleanup_accounts_v1', false)) return;
    const seedIds = new Set(SEED_USERS.map(u => u.id));
    const saved = LS.get('kosakata_users', null);
    if (Array.isArray(saved)) {
      const cleaned = saved.filter(u => seedIds.has(u.id));
      LS.set('kosakata_users', cleaned);
      setUsers(cleaned);
      // Akun lokal yang sedang masuk tidak punya sesi server: keluarkan.
      const current = LS.get('kosakata_session', null);
      if (current && !current.jwt && !cleaned.some(u => u.id === current.user?.id)) {
        LS.del('kosakata_session');
        setSession(null);
        setScreen('auth');
        setAuthMode('login');
      }
    }
    LS.del('kosakata_contacts');
    LS.del('kosakata_server_users');
    setContacts([]);
    setServerUsers(null);
    LS.set('kosakata_cleanup_accounts_v1', true);
  }, []);

  // Isi form pengaturan akun dari data user yang sedang masuk
  useEffect(() => {
    if (!user) return;
    setProfileForm({ name: user.name || '', username: user.username || '', password: '', avatar: user.avatar || null });
    setProfileErr('');
    setProfileSaved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  const closeChat = useCallback(() => setIsChatOpen(false), []);

  const clearSession = useCallback((message = '') => {
    LS.del('kosakata_session');
    sessionRef.current = null;
    setSession(null);
    setScreen('auth');
    setAuthMode('login');
    setAuthErr(message);
    setContacts([]);
    setDmMessages([]);
    setDmError('');
    setDmInput('');
    setActiveContactId(null);
    setServerUsers(null);
    setFriendUsername('');
    setFriendQuery('');
    setStudyFriend(null);
    setIsChatOpen(false);
  }, []);

  const syncUsersFromServer = useCallback((items) => {
    if (!Array.isArray(items)) return;
    setUsers(prev => {
      const passwords = new Map(prev.map(u => [String(u.id), u.password]));
      const next = items.map(u => {
        const safe = stripSecret(u);
        const password = passwords.get(String(safe.id));
        return password ? { ...safe, password } : safe;
      });
      LS.set('kosakata_users', next);
      return next;
    });
  }, []);

  useEffect(() => { sessionRef.current = session; }, [session]);

  // Pulihkan sesi tersimpan dengan memvalidasi token ke server lebih dulu.
  // Token mati/tercabut dibersihkan diam-diam: tidak ada request terlindungi
  // yang dipicu dan tidak ada pesan "sesi berakhir" pada pengguna yang belum masuk.
  useEffect(() => {
    let cancelled = false;
    const stored = LS.get('kosakata_session', null);
    const finish = () => { if (!cancelled) setAuthChecking(false); };
    const restore = (value) => {
      if (cancelled) return;
      sessionRef.current = value;
      setSession(value);
      setScreen(value.user.role === 'siswa' ? 'home' : 'admin_dashboard');
      setAnnSeen(LS.get('kosakata_ann_seen_' + value.user.id, 0));
    };

    if (!stored?.user?.id || !stored.jwt || stored.authSchema !== SESSION_SCHEMA) {
      clearSession('');
      finish();
      return () => { cancelled = true; };
    }

    // Token sudah kedaluwarsa/tidak kompatibel: arahkan ke halaman masuk dengan
    // alasan yang jelas, tanpa mengirim request terlindungi yang pasti 401.
    if (isJwtExpired(stored.jwt) || isLegacyJwt(stored.jwt)) {
      clearSession('Sesi berakhir. Silakan masuk lagi.');
      finish();
      return () => { cancelled = true; };
    }

    (async () => {
      const r = await api('/api/me', { jwt: stored.jwt, suppressUnauthorized: true });
      if (cancelled) return;
      if (r?.ok && r.data?.id) {
        restore({ authSchema: SESSION_SCHEMA, user: stripSecret(r.data), jwt: stored.jwt });
      } else if (!isRetryableStatus(r?.status) && r?.status) {
        clearSession('');
      } else {
        // Jaringan putus atau server bermasalah: pertahankan data cache offline.
        restore(stored);
      }
      finish();
    })();

    return () => { cancelled = true; };
  }, [clearSession]);

  useEffect(() => {
    const onUnauthorized = async (event) => {
      if (loggingOutRef.current) return;
      const active = sessionRef.current;
      const detailJwt = event?.detail?.jwt;
      if (!active || (detailJwt && active.jwt !== detailJwt)) return;
      const verified = await api('/api/me', { jwt: detailJwt, suppressUnauthorized: true, allowInvalidated: true });
      if (sessionRef.current?.jwt !== detailJwt) return;
      if (!isAuthFailure(verified)) {
        clearInvalidatedJwt(detailJwt);
        return;
      }
      clearSession('Sesi berakhir. Silakan masuk lagi.');
    };
    window.addEventListener('kosakata:unauthorized', onUnauthorized);
    return () => window.removeEventListener('kosakata:unauthorized', onUnauthorized);
  }, [clearSession]);

  // Ambil akun dari database server untuk halaman pemantauan
  useEffect(() => {
    if (!isStaff || !session?.jwt || screen !== 'admin_accounts') return;
    let cancelled = false;
    setAccountsLoading(true);
    const load = async () => {
      const r = await api('/api/users', { jwt: session.jwt });
      if (cancelled) return;
      if (r?.ok && Array.isArray(r.data)) {
        setServerUsers(r.data);
        LS.set('kosakata_server_users', r.data);
        syncUsersFromServer(r.data);
      } else if (!r?.status) {
        const cached = LS.get('kosakata_server_users', null);
        if (Array.isArray(cached)) setServerUsers(cached);
      } else {
        setServerUsers([]);
        LS.set('kosakata_server_users', []);
      }
      setAccountsLoading(false);
    };
    load();
    const i = setInterval(load, 10000);
    return () => { cancelled = true; clearInterval(i); };
  }, [isStaff, session, screen, syncUsersFromServer]);

  /* ---------------- SINKRONISASI ---------------- */
  // Antar tab di perangkat yang sama
  useEffect(() => {
    const onStorage = (e) => {
      const key = storageKeyName(e.key);
      if (!key) return;
      if (key === 'kosakata_session' && !e.newValue) {
        clearSession('Sesi berakhir di tab lain. Silakan masuk lagi.');
        return;
      }
      if (!e.newValue) return;
      try {
        const v = JSON.parse(e.newValue);
        if (key === 'kosakata_logs') setActivityLogs(v);
        if (key === 'kosakata_reports') setStudentReports(v);
        if (key === 'kosakata_announcements') setAnnouncements(v);
        if (key === 'kosakata_custom_quizzes') setCustomQuizzes(v);
        if (key === 'kosakata_tokens') setTokens(v);
        if (key === 'kosakata_users') setUsers(v);
        if (key === 'kosakata_dm') setLocalDmMessages(v);
      } catch { /* ignore malformed storage */ }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [clearSession]);

  const localContacts = () => [];

  const localThread = (otherId) => localDmMessages
    .filter(m =>
      (m.fromUserId === user.id && m.toUserId === otherId) || (m.fromUserId === otherId && m.toUserId === user.id))
    .sort((a, b) => Number(a.createdAt) - Number(b.createdAt));

  const markLocalThreadRead = (otherId) => {
    const at = Date.now();
    setLocalDmMessages(prev => {
      const updated = prev.map(m => (m.fromUserId === otherId && m.toUserId === user.id && !m.readAt ? { ...m, readAt: at } : m));
      LS.set('kosakata_dm', updated);
      return updated;
    });
  };

  const loadContacts = async (silent = false) => {
    if (!session) return;
    if (!silent) setContactsLoading(true);
    if (!session.jwt) {
      setContacts(localContacts());
      if (!silent) setContactsLoading(false);
      return;
    }
    const r = await api('/api/messages/contacts', { jwt: session.jwt });
    if (r?.ok && Array.isArray(r.data)) {
      setContacts(r.data);
      LS.set('kosakata_contacts', r.data);
    } else if (r?.status === 0) {
      const cached = LS.get('kosakata_contacts', null);
      if (Array.isArray(cached) && cached.length) setContacts(cached);
      else setContacts(localContacts());
    } else {
      setContacts([]);
      LS.set('kosakata_contacts', []);
    }
    if (!silent) setContactsLoading(false);
  };

  const loadThread = async (otherId, silent = false) => {
    if (!session || !otherId) return;
    if (!silent) { setDmLoading(true); setDmError(''); }
    if (!session.jwt) {
      setDmMessages(localThread(otherId));
      if (!silent) setDmLoading(false);
      return;
    }
    const r = await api(`/api/messages?with=${encodeURIComponent(otherId)}`, { jwt: session.jwt });
    if (r?.ok && Array.isArray(r.data)) setDmMessages(r.data);
    else if (r?.status === 0) setDmMessages(localThread(otherId));
    else if (!silent) {
      setDmMessages([]);
      setDmError(r?.data?.error || 'Gagal memuat pesan.');
    }
    if (!silent) setDmLoading(false);
  };

  const markThreadRead = async (otherId) => {
    if (!otherId || !user) return;
    setContacts(prev => prev.map(c => c.id === otherId ? { ...c, unreadCount: 0 } : c));
    if (!session?.jwt) {
      markLocalThreadRead(otherId);
      return;
    }
    const r = await api('/api/messages/read', { method: 'POST', body: { withUserId: otherId }, jwt: session.jwt });
    if (r?.status === 0) markLocalThreadRead(otherId);
  };

  useEffect(() => {
    if (!session) return;
    loadContacts();
    if (!session.jwt) return;
    const i = setInterval(() => loadContacts(true), 7000);
    return () => clearInterval(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, localDmMessages, users]);

  useEffect(() => {
    setDmMessages([]);
    setDmError('');
  }, [activeContactId]);

  useEffect(() => {
    if (!session?.jwt || !activeContactId) return;
    if (!contacts.some(c => c?.id === activeContactId)) setActiveContactId(null);
  }, [contacts, activeContactId, session?.jwt]);

  useEffect(() => {
    if (!session || !['messages', 'staff_dm'].includes(screen) || !activeContactId) return;
    loadThread(activeContactId);
    if (!session.jwt) return;
    const i = setInterval(() => loadThread(activeContactId, true), 4000);
    return () => clearInterval(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, screen, activeContactId, localDmMessages]);

  useEffect(() => { dmEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [dmMessages, activeContactId]);

  // Antar perangkat: tarik data dari server (HP guru, HP siswa, dll)
  useEffect(() => {
    if (!session?.jwt) return;
    const jwt = session.jwt;
    let running = false;
    const pull = async (path, setter, key) => {
      if ((skipPullUntilRef.current[key] || 0) > Date.now()) return;
      const r = await api(path, { jwt });
      if (r?.ok && Array.isArray(r.data)) {
        const merged = mergePendingRecords(r.data, key);
        setter(merged);
        LS.set(key, merged);
      } else if (!r?.status) {
        const cached = LS.get(key, null);
        if (Array.isArray(cached)) setter(cached);
      }
    };
    const run = async () => {
      if (running) return;
      running = true;
      try {
        await flushPendingWrites(jwt);
        if (isStaff) {
          await pull('/api/reports', setStudentReports, 'kosakata_reports');
          await pull('/api/tokens', setTokens, 'kosakata_tokens');
          if (isAdmin && (screen !== 'staff_login' || autoRefresh)) {
            await pull('/api/logs', setActivityLogs, 'kosakata_logs');
          }
        }
        if (isStaff || isStudent) {
          await pull('/api/announcements', setAnnouncements, 'kosakata_announcements');
          await pull('/api/quizzes', setCustomQuizzes, 'kosakata_custom_quizzes');
        }
      } finally {
        running = false;
      }
    };
    run();
    const i = setInterval(run, 5000);
    return () => clearInterval(i);
  }, [session, isStaff, isAdmin, isStudent, isBN, screen, autoRefresh]);

  /* ---------------- DATA YANG BOLEH DILIHAT ---------------- */
  // Server tetap harus memfilter hal yang sama; ini hanya lapisan tampilan.
  const visibleLogs = activityLogs.filter(l => isAdmin || l.teacherId === user?.id || l.userId === user?.id);
  const visibleReports = studentReports.filter(r => isStaff || r.teacherId === user?.id || r.userId === user?.id);
  const visibleTokens = tokens.filter(t => isStaff || t.teacherId === user?.id);
  // Siswa menerima konten bertarget 'all'; siswa BN juga menerima konten gurunya.
  const studentSeesContent = (item) => {
    if (item.authorRole === 'admin') return item.targets !== 'siswa-bn' || !!isBN;
    if (item.targets === 'all') return true;
    return !!isBN && item.authorId === user.connectedTeacher;
  };
  const myAnnouncements = isStudent ? announcements.filter(studentSeesContent) : [];
  const myQuizzes = isStudent ? customQuizzes.filter(studentSeesContent) : [];
  const doneQuizKeys = new Set(
    studentReports
      .filter(r => r.userId === user?.id)
      .map(r => r.quizId ? `id:${r.quizId}` : `title:${r.title}`)
  );
  const isQuizDone = (quiz) => doneQuizKeys.has(`id:${quiz.id}`) || doneQuizKeys.has(`title:Soal Guru: ${quiz.title}`);
  const staffQuizzes = customQuizzes.filter(q => isStaff || q.authorId === user?.id);
  const unreadCount = myAnnouncements.filter(a => (a.ts || 0) > annSeen).length;
  const dmUnread = contacts.reduce((sum, c) => sum + (Number(c.unreadCount) || 0), 0);
  const contactQueryLower = contactQuery.trim().toLowerCase();
  const filteredContacts = contacts.filter(c =>
    !contactQueryLower || [c.name, c.username, c.role].some(v => String(v || '').toLowerCase().includes(contactQueryLower)));
  const canReplyToContact = (c) => {
    if (!c) return false;
    if (typeof c.canReply === 'boolean') return c.canReply;
    return !isStudent || c.role === 'siswa';
  };

  /* ---------------- LOG ---------------- */
  const logActivity = (action, actor = user, kind = 'aktivitas', post = true, jwt = session?.jwt) => {
    const { device, ua } = deviceInfo();
    const log = {
      id: uid('log_'),
      userId: actor?.id || 'guest',
      user: actor?.name || 'Tamu',
      role: actor?.role || 'tamu',
      isBN: !!actor?.isBN,
      teacherId: actor?.role === 'siswa' ? actor.connectedTeacher || null : null,
      kind, action, device, ua,
      ts: Date.now(),
      time: nowText(),
    };
    setActivityLogs(prev => {
      const updated = [log, ...prev];
      LS.set('kosakata_logs', updated);
      return updated;
    });
    if (!post) return Promise.resolve();
    const body = { type: 'log', ...log };
    return api('/api/save-data', { method: 'POST', body, jwt }).then(r => {
      if (r?.status === 0) addPendingWrite('/api/save-data', body, 'kosakata_logs', log);
      return r;
    });
  };

  const saveQuizReport = (finalScore, totalQ, resultsArr, quizTitle, quizId = null) => {
    const item = {
      id: Date.now(),
      user: user?.name || 'Siswa',
      userId: user?.id || 'guest',
      quizId,
      teacherId: user?.connectedTeacher || null,
      isBN: !!user?.isBN,
      title: quizTitle,
      score: finalScore,
      total: totalQ,
      percentage: totalQ ? Math.round((finalScore / totalQ) * 100) : 0,
      details: resultsArr,
      time: nowText(),
      ts: Date.now(),
    };
    setStudentReports(prev => {
      const updated = [item, ...prev];
      LS.set('kosakata_reports', updated);
      return updated;
    });
    const body = { type: 'report', ...item };
    api('/api/save-data', { method: 'POST', body, jwt: session?.jwt }).then(r => {
      if (r?.status === 0) addPendingWrite('/api/save-data', body, 'kosakata_reports', item);
    });
    logActivity(`Menyelesaikan ${quizTitle} dengan skor ${finalScore}/${totalQ}`);
  };

  /* ---------------- AUTH ---------------- */
  const startSession = (rawUser, jwt) => {
    const safe = stripSecret(rawUser);
    const s = { authSchema: SESSION_SCHEMA, user: safe, jwt };
    LS.set('kosakata_session', s);
    sessionRef.current = s;
    setSession(s);
    setAuthChecking(false);
    setAnnSeen(LS.get('kosakata_ann_seen_' + safe.id, 0));
    setScreen(safe.role === 'siswa' ? 'home' : 'admin_dashboard');
    return safe;
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setAuthErr('');
    const username = loginForm.username.trim();
    if (!username || !loginForm.password) return setAuthErr('Isi username dan password.');
    setBusy(true);
    const r = await api('/api/login', { method: 'POST', body: { username, password: loginForm.password }, timeoutMs: 20000 });
    setBusy(false);

    let safe;
    if (r?.status) {
      if (!r.ok) return setAuthErr(r.data?.error || 'Username atau password salah.');
      safe = startSession(r.data.user, r.data.token);
      logActivity('Login', safe, 'login', true, r.data.token);
    } else {
      const found = users.find(u => u.username === username && u.password === loginForm.password);
      if (!found) return setAuthErr('Gagal terhubung ke server atau akun tidak ditemukan. Coba lagi.');
      safe = startSession(found, null);
      const label = safe.role === 'siswa' ? (safe.isBN ? 'Login siswa BN' : 'Login siswa mandiri') : `Login ${safe.role}`;
      logActivity(label, safe, 'login', false);
    }
    setLoginForm({ username: '', password: '' });
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setAuthErr('');
    const name = regForm.name.trim();
    const username = regForm.username.trim();
    const tokenCode = regForm.token.trim().toUpperCase();
    if (!name || !username || !regForm.password) return setAuthErr('Lengkapi nama, username, dan password.');
    if (name.length > 128 || username.length > 64) return setAuthErr('Nama maksimal 128 karakter dan username maksimal 64 karakter.');
    if (!/^[A-Za-z0-9_.-]+$/.test(username)) return setAuthErr('Username hanya boleh huruf, angka, titik, underscore, dan tanda hubung (tanpa spasi).');
    if (regForm.password.length < 6) return setAuthErr('Password minimal 6 karakter.');
    if (new TextEncoder().encode(regForm.password).length > 72) return setAuthErr('Password terlalu panjang (maksimal 72 bytes).');
    if (users.some(u => String(u.username || '').toLowerCase() === username.toLowerCase())) return setAuthErr('Username sudah dipakai.');
    setBusy(true);
    const r = await api('/api/register', { method: 'POST', body: { name, username, password: regForm.password, token: tokenCode }, timeoutMs: 20000 });
    setBusy(false);

    let safe;
    if (r?.status) {
      if (!r.ok) return setAuthErr(r.data?.error || 'Pendaftaran gagal.');
      safe = startSession(r.data.user, r.data.token);
      setUsers(prev => {
        const next = [...prev.filter(u => u.id !== safe.id), { ...safe, password: regForm.password }];
        LS.set('kosakata_users', next);
        return next;
      });
      logActivity(safe.isBN ? `Daftar dengan token, terhubung ${safe.teacherName}` : 'Daftar tanpa token (mandiri)', safe, 'login', true, r.data.token);
    } else {
      if (API_BASE) return setAuthErr('Server tidak terjangkau. Coba lagi.');
      // Mode lokal: token hanya berlaku di perangkat ini. Aktifkan server agar benar-benar sekali pakai.
      let isBNLocal = false, connectedTeacher = null, teacherName = null;
      if (tokenCode) {
        const idx = tokens.findIndex(t => t.code === tokenCode && !t.used);
        if (idx === -1) return setAuthErr('Token tidak valid atau sudah dipakai.');
        isBNLocal = true;
        connectedTeacher = tokens[idx].teacherId;
        teacherName = tokens[idx].teacherName;
        const updated = tokens.map((t, i) => i === idx ? { ...t, used: true, usedBy: username, usedAt: Date.now() } : t);
        setTokens(updated);
        LS.set('kosakata_tokens', updated);
      }
      const newUser = { id: uid('u_'), username, password: regForm.password, name, role: 'siswa', isBN: isBNLocal, connectedTeacher, teacherName, createdAt: Date.now() };
      const updatedUsers = [...users, newUser];
      setUsers(updatedUsers);
      LS.set('kosakata_users', updatedUsers);
      safe = startSession(newUser, null);
      logActivity(isBNLocal ? `Daftar dengan token, terhubung ${teacherName}` : 'Daftar tanpa token (mandiri)', safe, 'login', false);
    }
    setRegForm({ name: '', username: '', password: '', token: '' });
  };

  const handleLogout = async () => {
    loggingOutRef.current = true;
    try {
      await logActivity('Keluar dari akun', user, 'logout');
      if (session?.jwt) {
        await api('/api/logout', { method: 'POST', jwt: session.jwt, suppressUnauthorized: true });
      }
    } finally {
      clearSession('');
      loggingOutRef.current = false;
    }
    setIsSidebarOpen(false);
    setContactQuery('');
    setAccountFilter('all');
    setAccountQuery('');
    setLogFilter('all');
    setCopiedToken(null);
    quizAnsweredRef.current = false;
    setQuizState({ title: '', questions: [], allOptionsPool: [], idx: 0, score: 0, answered: false, selectedOption: null, currentOptions: [], results: [], quizId: null, returnTo: 'home' });
  };

  /* ---------------- TOKEN (GURU/ADMIN) ---------------- */
  const handleGenerateTokens = async () => {
    if (generatingTokens) return;
    const count = Math.min(Math.max(Number(tokenCount) || 1, 1), 50);
    const body = { count };
    setGeneratingTokens(true);
    try {
      const r = await api('/api/tokens', { method: 'POST', body, jwt: session.jwt });
      if (r?.ok && Array.isArray(r.data)) {
        setTokens(r.data);
        LS.set('kosakata_tokens', r.data);
      } else if (r?.status) {
        return alert(r.data?.error || 'Gagal membuat token.');
      } else {
        const fresh = Array.from({ length: count }, () => ({
          code: genTokenCode(), teacherId: user.id, teacherName: user.name,
          used: false, usedBy: null, createdAt: Date.now(),
        }));
        const updated = [...fresh, ...tokens];
        setTokens(updated);
        LS.set('kosakata_tokens', updated);
        addPendingWrite('/api/tokens', { count, codes: fresh.map(t => t.code) }, 'kosakata_tokens', fresh);
      }
      logActivity(`Membuat ${count} token siswa BN`);
    } finally {
      setGeneratingTokens(false);
    }
  };

  const copyToken = async (code) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard tidak tersedia.');
      await navigator.clipboard.writeText(code);
      setCopiedToken(code);
      setTimeout(() => setCopiedToken(null), 1500);
    } catch {
      alert('Gagal menyalin otomatis. Salin manual: ' + code);
    }
  };

  const handleDeleteToken = async (t) => {
    const code = String(t?.code || '').trim().toUpperCase();
    if (!code || deletingTokenCode) return;
    const note = t.used
      ? `Token ${code} sudah dipakai oleh ${t.usedBy || 'siswa'}. Hapus dari daftar? Akun siswa tidak ikut terhapus.`
      : `Hapus token ${code}? Token tidak bisa dipakai lagi untuk mendaftar.`;
    if (!confirm(note)) return;
    setDeletingTokenCode(code);
    const path = '/api/tokens/' + encodeURIComponent(code);
    try {
      const r = session?.jwt ? await api(path, { method: 'DELETE', jwt: session.jwt }) : null;
      if (r?.status && !r.ok) return alert(r.data?.error || 'Gagal menghapus token.');
      setTokens(prev => {
        const next = prev.filter(item => item.code !== code);
        LS.set('kosakata_tokens', next);
        return next;
      });
      if (!r?.status) addPendingWrite(path, {}, 'kosakata_token_deletes', [{ code }], 'DELETE');
      logActivity(`Menghapus token ${code}`);
    } finally {
      setDeletingTokenCode(null);
    }
  };

  /* ---------------- BELAJAR ---------------- */
  const speakWord = (text) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.split('/')[0].trim());
      u.lang = 'en-US';
      window.speechSynthesis.speak(u);
    }
  };

  const generateOptionsForQuestion = (q, pool) => {
    if (q.options && q.options.length >= 2) return shuffle(q.options);
    const uniqueWrong = [...new Set((pool || []).filter(a => a && a !== q.answer))];
    let wrong = shuffle(uniqueWrong).slice(0, 3);
    if (wrong.length < 3) {
      const fallbackOptions = Object.values(categories)
        .flatMap(c => (c.words || []).map(w => w[1]))
        .filter(a => a && a !== q.answer && !wrong.includes(a));
      const needed = 3 - wrong.length;
      wrong = [...wrong, ...shuffle([...new Set(fallbackOptions)]).slice(0, needed)];
    }
    return shuffle([...wrong, q.answer]);
  };

  const getActiveWordsAndDetails = () => {
    const cat = categories[activeCategoryKey];
    return {
      name: cat?.name || '',
      emoji: cat?.emoji || '📁',
      words: cat?.words || [],
      Icon: categoryIconMap[activeCategoryKey] || null,
    };
  };

  const beginQuiz = (title, questions, pool, quizId = null, returnTo = 'home') => {
    if (!Array.isArray(questions) || questions.length === 0) {
      alert('Soal belum tersedia untuk kuis ini.');
      return;
    }
    quizAnsweredRef.current = false;
    setQuizState({
      title, questions, allOptionsPool: pool, idx: 0, score: 0, answered: false,
      selectedOption: null, currentOptions: generateOptionsForQuestion(questions[0], pool), results: [],
      quizId, returnTo
    });
    setScreen('quiz');
  };

  const startCategoryQuiz = (catKey) => {
    const wordsList = categories[catKey]?.words || [];
    const titleName = categories[catKey]?.name || 'Kategori';
    if (wordsList.length < 2) return alert('Kosakata belum cukup untuk membuat kuis (minimal 2 kata).');
    const questions = shuffle(wordsList.map(w => ({ question: w[0], answer: w[1] }))).slice(0, 10);
    beginQuiz(`Tes Kategori ${titleName}`, questions, wordsList.map(w => w[1]));
    logActivity(`Memulai kuis kategori: ${titleName}`);
  };

  const startNumberQuiz = () => {
    const questions = [];
    while (questions.length < 10) {
      const n = Math.floor(Math.random() * 100) + 1;
      if (!questions.some(q => q.question === String(n))) questions.push({ question: String(n), answer: numberToWords(n) });
    }
    beginQuiz('Tes Angka 1-100', questions, Array.from({ length: 100 }, (_, i) => numberToWords(i + 1)));
    logActivity('Memulai kuis Angka 1-100');
  };

  const startCustomQuiz = (quiz) => {
    if (!Array.isArray(quiz?.questions) || quiz.questions.length === 0) {
      alert('Kumpulan soal ini belum memiliki soal.');
      return;
    }
    const questions = shuffle(quiz.questions).map(q => ({ question: q.question, answer: q.answer, options: q.options }));
    beginQuiz(`Soal Guru: ${quiz.title}`, questions, [], quiz.id, screen === 'tasks' ? 'tasks' : 'home');
    logActivity(`Memulai soal dari guru: ${quiz.title}`);
  };

  const handleAnswer = (option) => {
    if (quizAnsweredRef.current || quizState.answered) return;
    const q = quizState.questions[quizState.idx];
    if (!q) return;
    quizAnsweredRef.current = true;
    const isCorrect = option === q.answer;
    const results = [...quizState.results, { question: q.question, chosen: option, correct: q.answer, isCorrect }];
    const newScore = isCorrect ? quizState.score + 1 : quizState.score;
    setQuizState(prev => ({ ...prev, answered: true, selectedOption: option, score: newScore, results }));
    if (quizState.idx + 1 >= quizState.questions.length) saveQuizReport(newScore, quizState.questions.length, results, quizState.title, quizState.quizId);
  };

  const nextQuestion = () => {
    const nextIdx = quizState.idx + 1;
    quizAnsweredRef.current = false;
    if (nextIdx < quizState.questions.length) {
      setQuizState(prev => ({
        ...prev, idx: nextIdx, answered: false, selectedOption: null,
        currentOptions: generateOptionsForQuestion(prev.questions[nextIdx], prev.allOptionsPool)
      }));
    } else {
      setQuizState(prev => ({ ...prev, idx: nextIdx }));
    }
  };

  const handleAddWord = (e) => {
    e.preventDefault();
    if (!newEnWord.trim() || !newIdWord.trim() || !activeCategoryKey || !categories[activeCategoryKey]) return;
    const pair = [newEnWord.trim().toLowerCase(), newIdWord.trim().toLowerCase()];
    setCategories(prev => {
      const updated = {
        ...prev,
        [activeCategoryKey]: { ...prev[activeCategoryKey], words: [...(prev[activeCategoryKey].words || []), pair] },
      };
      LS.set('kosakata_categories', updated);
      return updated;
    });
    logActivity(`Menambahkan kosakata baru: '${newEnWord}'`);
    setNewEnWord('');
    setNewIdWord('');
  };

  const handleDeleteWord = (i) => {
    if (!activeCategoryKey || !categories[activeCategoryKey]) return;
    setCategories(prev => {
      const updated = {
        ...prev,
        [activeCategoryKey]: { ...prev[activeCategoryKey], words: (prev[activeCategoryKey].words || []).filter((_, idx) => idx !== i) },
      };
      LS.set('kosakata_categories', updated);
      return updated;
    });
    logActivity('Menghapus kosakata');
  };

  /* ---------------- PENGUMUMAN ---------------- */
  const markAnnRead = () => {
    const now = Date.now();
    setAnnSeen(now);
    if (user?.id) LS.set('kosakata_ann_seen_' + user.id, now);
  };

  const openDM = async (contactId) => {
    setActiveContactId(contactId);
    setScreen(isStaff ? 'staff_dm' : 'messages');
    setIsSidebarOpen(false);
    await Promise.all([loadThread(contactId), markThreadRead(contactId)]);
  };

  const sendDM = async (e) => {
    e?.preventDefault?.();
    const text = dmInput.trim();
    if (!text || !activeContactId || dmSending) return;
    if (!canReplyToContact(contacts.find(c => c.id === activeContactId))) {
      alert('Kamu hanya bisa membaca pesan dari admin atau guru.');
      return;
    }
    if (!session?.jwt) {
      const msg = {
        id: uid('m_'), fromUserId: user.id, toUserId: activeContactId,
        text, createdAt: Date.now(), readAt: null,
      };
      setLocalDmMessages(prev => {
        const updated = [...prev, msg];
        LS.set('kosakata_dm', updated);
        return updated;
      });
      setDmInput('');
      return;
    }
    setDmSending(true);
    const r = await api('/api/messages', { method: 'POST', body: { toUserId: activeContactId, text }, jwt: session.jwt });
    setDmSending(false);
    if (r?.ok && r.data) {
      setDmInput('');
      setDmMessages(prev => [...prev, r.data]);
      setContacts(prev => prev.map(c => c.id === activeContactId ? { ...c, lastMessage: r.data } : c).sort((a, b) => (b.lastMessage?.createdAt || 0) - (a.lastMessage?.createdAt || 0)));
    } else {
      alert(r?.data?.error || 'Gagal mengirim pesan.');
    }
  };

  friendsChangedRef.current = () => loadContacts(true);

  const openFriendChat = async (u) => {
    setContacts(prev => prev.some(c => c.id === u.id)
      ? prev
      : [...prev, { ...u, canReply: true, unreadCount: 0, lastMessage: null }]);
    await openDM(u.id);
  };

  /* ---------------- BUAT SOAL (GURU/ADMIN) ---------------- */
  const handleAddDraftQuestion = (e) => {
    e.preventDefault();
    const opts = qOpts.map(o => o.trim());
    if (!qText.trim()) return alert('Tulis pertanyaannya dulu.');
    if (opts.filter(Boolean).length < 2) return alert('Isi minimal 2 pilihan jawaban.');
    if (!opts[qCorrect]) return alert('Pilih jawaban benar dari pilihan yang sudah terisi.');
    setDraftQuestions(prev => [...prev, { question: qText.trim(), options: opts.filter(Boolean), answer: opts[qCorrect] }]);
    setQText('');
    setQOpts(['', '', '', '']);
    setQCorrect(0);
  };

  const handleSaveQuiz = () => {
    if (!quizTitleInput.trim()) return alert('Beri judul untuk kumpulan soal ini.');
    if (draftQuestions.length === 0) return alert('Tambahkan minimal 1 soal.');
    const item = {
      id: Date.now(), title: quizTitleInput.trim(),
      author: user.name, authorId: user.id, authorRole: user.role,
      targets: contentTarget,
      time: nowText(), ts: Date.now(), questions: draftQuestions
    };
    setCustomQuizzes(prev => {
      const updated = [item, ...prev];
      LS.set('kosakata_custom_quizzes', updated);
      return updated;
    });
    const body = { type: 'quiz', ...item };
    api('/api/save-data', { method: 'POST', body, jwt: session.jwt }).then(r => {
      if (r?.status === 0) addPendingWrite('/api/save-data', body, 'kosakata_custom_quizzes', item);
    });
    logActivity(`Membuat soal: ${item.title} (${item.questions.length} soal)`);
    setQuizTitleInput('');
    setDraftQuestions([]);
  };

  const handleDeleteQuiz = async (id) => {
    if (session?.jwt) {
      const r = await api('/api/quizzes/' + id, { method: 'DELETE', jwt: session.jwt });
      if (r?.status && !r.ok) return alert(r.data?.error || 'Gagal menghapus soal.');
    }
    setCustomQuizzes(prev => {
      const updated = prev.filter(q => q.id !== id);
      LS.set('kosakata_custom_quizzes', updated);
      return updated;
    });
    logActivity('Menghapus kumpulan soal');
  };

  const handleResetData = () => {
    if (!confirm('Hapus semua log dan laporan di perangkat ini?')) return;
    const until = Date.now() + 30000;
    skipPullUntilRef.current['kosakata_logs'] = until;
    skipPullUntilRef.current['kosakata_reports'] = until;
    clearPendingWrites('kosakata_logs');
    clearPendingWrites('kosakata_reports');
    LS.del('kosakata_logs');
    LS.del('kosakata_reports');
    setActivityLogs([]);
    setStudentReports([]);
  };

  const handleDeleteLog = async (id) => {
    if (session?.jwt) {
      const r = await api('/api/logs/' + encodeURIComponent(id), { method: 'DELETE', jwt: session.jwt });
      if (r?.status && !r.ok) return alert(r.data?.error || 'Gagal menghapus riwayat.');
    }
    setActivityLogs(prev => {
      const updated = prev.filter(l => l.id !== id);
      LS.set('kosakata_logs', updated);
      return updated;
    });
  };

  const handleDeleteAllLogs = async () => {
    if (!confirm('Hapus semua riwayat login/aktivitas?')) return;
    if (session?.jwt) {
      const r = await api('/api/logs', { method: 'DELETE', jwt: session.jwt });
      if (r?.status && !r.ok) return alert(r.data?.error || 'Gagal menghapus riwayat.');
    }
    setActivityLogs([]);
    LS.set('kosakata_logs', []);
  };

  /* ---------------- TEMA ---------------- */
  const theme = getTheme(isDarkMode);
  const focusRing = appFocusRing;
  const fieldCls = getFieldClass(theme);
  const IconTile = (props) => <BaseIconTile {...props} theme={theme} />;
  const Logo = (props) => <BaseLogo {...props} theme={theme} />;
  const EmptyText = (props) => <BaseEmptyText {...props} theme={theme} />;

  const avgScore = visibleReports.length
    ? Math.round(visibleReports.reduce((a, r) => a + r.percentage, 0) / visibleReports.length)
    : 0;
  const uniqueStudents = new Set(visibleReports.map(r => r.userId || r.user)).size;



  /* ================================================================ */
  /*  LOGIN / DAFTAR (wajib sebelum masuk aplikasi)                     */
  /* ================================================================ */
  if (!session && authChecking) {
    return (
      <div className={`min-h-screen ${theme.shell} font-sans flex items-center justify-center`}>
        <div className={`flex items-center gap-3 text-sm ${theme.subText}`} role="status">
          <Loader2 className="w-5 h-5 animate-spin" /> Memuat sesi...
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className={`min-h-screen transition-colors duration-300 ${theme.shell} font-sans flex items-center justify-center p-4 sm:p-6 relative overflow-hidden`}>
        <div className="pointer-events-none absolute -top-24 -left-20 w-72 h-72 rounded-full bg-[#8fb3a3]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-16 w-80 h-80 rounded-full bg-[#b7cec4]/20 blur-3xl" />
        <button onClick={() => setIsDarkMode(!isDarkMode)} className={`absolute top-5 right-5 p-2.5 rounded-xl border z-10 ${theme.btnSecondary} ${focusRing}`} aria-label="Ganti tema">
          {isDarkMode ? <Sun className="w-4 h-4" strokeWidth={1.6} /> : <Moon className="w-4 h-4" strokeWidth={1.6} />}
        </button>

        <div className={`relative w-full max-w-[460px] ${theme.cardStatic} border rounded-[28px] p-6 sm:p-8 space-y-6 anim-scale-in`}>
          <div className="flex flex-col items-center text-center gap-4">
            <Logo size="lg" className="anim-float" />
            <div>
              <p className={`text-xs font-semibold tracking-[0.2em] uppercase ${theme.accentText} mb-2`}>Belajar Bahasa Inggris</p>
              <h1 className={`text-3xl font-bold tracking-tight ${theme.titleText}`}>Kosakata Yuk</h1>
              <p className={`text-sm ${theme.subText} mt-2 leading-relaxed`}>
                {authMode === 'login' ? 'Masuk untuk melanjutkan perjalanan belajarmu.' : 'Buat akun baru dan mulai belajar dengan cara yang lebih seru.'}
              </p>
            </div>
          </div>

          <div className={`grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl ${theme.soft} border ${theme.line}`}>
            {[['login', 'Masuk'], ['register', 'Daftar']].map(([m, label]) => (
              <button key={m} onClick={() => { setAuthMode(m); setAuthErr(''); }} className={`py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 ${focusRing} ${authMode === m ? `${theme.btnPrimary}` : `${theme.subText} hover:opacity-80`}`}>
                {label}
              </button>
            ))}
          </div>

          {authErr && (
            <div className={`p-3 rounded-xl border text-xs font-medium ${theme.badBox}`} role="alert">{authErr}</div>
          )}

          {authMode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-username" className={`block text-xs font-medium ${theme.subText} mb-2`}>Username</label>
                <div className="relative">
                  <span className={`absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none ${theme.subText}`}><User className="w-4 h-4" strokeWidth={1.5} /></span>
                  <input id="login-username" type="text" autoComplete="username" value={loginForm.username} onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })} className={`${fieldCls} pl-11`} placeholder="Username" />
                </div>
              </div>
              <div>
                <label htmlFor="login-password" className={`block text-xs font-medium ${theme.subText} mb-2`}>Password</label>
                <div className="relative">
                  <span className={`absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none ${theme.subText}`}><Lock className="w-4 h-4" strokeWidth={1.5} /></span>
                  <input id="login-password" type={showPass ? 'text' : 'password'} autoComplete="current-password" value={loginForm.password} onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })} className={`${fieldCls} pl-11 pr-11`} placeholder="Password" />
                  <button type="button" onClick={() => setShowPass(!showPass)} className={`absolute inset-y-0 right-0 pr-4 flex items-center ${theme.subText}`} aria-label="Tampilkan password">
                    {showPass ? <EyeOff className="w-4 h-4" strokeWidth={1.5} /> : <Eye className="w-4 h-4" strokeWidth={1.5} />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={busy} className={`w-full py-3.5 ${theme.btnPrimary} font-semibold rounded-xl text-sm flex items-center justify-center gap-2 transition-all duration-200 disabled:opacity-60 ${focusRing}`}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Masuk <ChevronRight className="w-4 h-4" strokeWidth={1.75} /></>}
              </button>
              <p className={`text-xs text-center ${theme.subText}`}>Guru dan admin juga masuk lewat sini dengan akun masing-masing.</p>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label htmlFor="register-name" className={`block text-xs font-medium ${theme.subText} mb-2`}>Nama lengkap</label>
                <input id="register-name" type="text" required maxLength={128} value={regForm.name} onChange={(e) => setRegForm({ ...regForm, name: e.target.value })} className={fieldCls} placeholder="Contoh: Budi Santoso" />
              </div>
              <div>
                <label htmlFor="register-username" className={`block text-xs font-medium ${theme.subText} mb-2`}>Username</label>
                <input id="register-username" type="text" autoComplete="username" required maxLength={64} pattern="[A-Za-z0-9_.\-]+" value={regForm.username} onChange={(e) => setRegForm({ ...regForm, username: e.target.value })} className={fieldCls} placeholder="Tanpa spasi" />
              </div>
              <div>
                <label htmlFor="register-password" className={`block text-xs font-medium ${theme.subText} mb-2`}>Password (minimal 6 karakter)</label>
                <div className="relative">
                  <input id="register-password" type={showPass ? 'text' : 'password'} autoComplete="new-password" required minLength={6} value={regForm.password} onChange={(e) => setRegForm({ ...regForm, password: e.target.value })} className={`${fieldCls} pr-11`} placeholder="Password" />
                  <button type="button" onClick={() => setShowPass(!showPass)} className={`absolute inset-y-0 right-0 pr-4 flex items-center ${theme.subText}`} aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}>
                    {showPass ? <EyeOff className="w-4 h-4" strokeWidth={1.5} /> : <Eye className="w-4 h-4" strokeWidth={1.5} />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="register-token" className={`block text-xs font-medium ${theme.subText} mb-2`}>Token dari guru (opsional)</label>
                <div className="relative">
                  <span className={`absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none ${theme.subText}`}><Key className="w-4 h-4" strokeWidth={1.5} /></span>
                  <input id="register-token" type="text" value={regForm.token} onChange={(e) => setRegForm({ ...regForm, token: e.target.value })} className={`${fieldCls} pl-11 uppercase`} placeholder="BN-XXXXXXXX" />
                </div>
              </div>
              <div className={`p-3 rounded-xl border text-xs flex gap-2.5 ${theme.warnBox}`}>
                <Info className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                <p>Siswa SMK BN wajib memakai token sekali pakai dari guru agar terhubung dengan guru dan menerima pengumuman serta soal. Tanpa token, kamu tetap bisa belajar, tetapi tidak terhubung dengan guru.</p>
              </div>
              <button type="submit" disabled={busy} className={`w-full py-3.5 ${theme.btnPrimary} font-semibold rounded-xl text-sm flex items-center justify-center gap-2 transition-all duration-200 disabled:opacity-60 ${focusRing}`}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><UserPlus className="w-4 h-4" strokeWidth={1.75} /> Buat akun</>}
              </button>
            </form>
          )}
        </div>
        <InstallApkEdgeButton side={INSTALL_BUTTON_SIDE} theme={theme} />
      </div>
    );
  }

  /* ================================================================ */
  /*  APLIKASI UTAMA                                                   */
  /* ================================================================ */
  const navBtn = (active) =>
    `w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${focusRing} ${active ? theme.navActive : theme.navIdle}`;
  const goto = (s) => {
    if (s === 'staff_login' && !isAdmin) return;
    setScreen(s);
    setIsSidebarOpen(false);
  };
  const pageMetaMap = {
    admin_dashboard: { title: isAdmin ? 'Dashboard Administrator' : 'Dashboard Guru', subtitle: 'Pantau nilai, aktivitas, dan progres siswa.' },
    admin_accounts: { title: 'Pantau Akun', subtitle: 'Daftar akun siswa yang terdaftar di server.' },
    staff_login: { title: 'Pantau Login', subtitle: 'Riwayat masuk dan aktivitas pengguna.' },
    staff_token: { title: 'Token Siswa BN', subtitle: 'Buat token sekali pakai untuk menghubungkan siswa dengan guru.' },
    staff_soal: { title: 'Buat Soal', subtitle: 'Susun kuis lalu bagikan ke siswa.' },
    staff_dm: { title: 'Pesan Pribadi', subtitle: 'Balas pesan siswa secara langsung.' },
    messages: isStaff
      ? { title: 'Channel Pengumuman', subtitle: 'Kirim pengumuman untuk siswa di sini.' }
      : { title: 'Pesan Pribadi', subtitle: 'Chat pribadi dengan guru, admin, atau teman.' },
    channel: { title: 'Channel Pengumuman', subtitle: 'Informasi terbaru dari admin dan guru.' },
    tasks: { title: 'Tugas', subtitle: 'Kerjakan soal dari guru, nilaimu tercatat otomatis.' },
    home: { title: 'Beranda', subtitle: 'Ringkasan belajar dan semua modul kosakata.' },
    friends: { title: 'Teman', subtitle: 'Cari teman, chat, lalu belajar bersama.' },
    listening: { title: 'Listen & Talk', subtitle: 'Latih kemampuan mendengar dan berbicara.' },
    features: { title: 'Fitur Belajar', subtitle: 'Semua modul dan latihan dalam satu tempat.' },
    profile: { title: 'Pengaturan Akun', subtitle: 'Ubah nama, username, password, dan foto profil.' },
    jurusan_menu: { title: 'Kosakata Jurusan SMK', subtitle: 'Pilih jurusan untuk mempelajari kosakata kejuruan.' },
    category_detail: { title: categories[activeCategoryKey]?.name || 'Daftar Kosakata', subtitle: 'Ketuk kata untuk mendengar pelafalannya.' },
    numbers: { title: 'Modul Angka', subtitle: 'Angka 1-100 dalam bahasa Inggris.' },
    quiz: { title: 'Kuis', subtitle: 'Pilih jawaban yang benar untuk setiap soal.' },
  };
  const pageMeta = pageMetaMap[screen] || { title: 'Kosakata Yuk', subtitle: 'Belajar bahasa Inggris jadi ringan.' };

  const filteredLogs = visibleLogs.filter(l => logFilter === 'all' || l.kind === logFilter);
  const loginCountToday = visibleLogs.filter(l => l.kind === 'login' && l.ts && new Date(l.ts).toDateString() === new Date().toDateString()).length;

  const accountSource = (() => {
    // Saat terhubung ke server, daftar akun mengikuti database server agar akun
    // yang sudah dihapus tidak muncul kembali dari cache perangkat.
    if (Array.isArray(serverUsers)) return serverUsers;
    return Array.isArray(users) ? users : [];
  })();
  const studentAccounts = [...accountSource]
    .filter(u => u.role === 'siswa')
    .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  const tokenAccounts = studentAccounts.filter(u => u.isBN);
  const mandiriAccounts = studentAccounts.filter(u => !u.isBN);
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const newAccounts = studentAccounts.filter(u => Number(u.createdAt) >= weekAgo);
  const tokenByUsername = new Map(tokens.filter(t => t.used && t.usedBy).map(t => [t.usedBy, t]));
  const accountQueryLower = accountQuery.trim().toLowerCase();
  const filteredAccounts = studentAccounts.filter(u => {
    if (accountFilter === 'token' && !u.isBN) return false;
    if (accountFilter === 'mandiri' && u.isBN) return false;
    if (!accountQueryLower) return true;
    const tokenCode = tokenByUsername.get(u.username)?.code || '';
    return [u.name, u.username, u.teacherName, tokenCode]
      .some(v => String(v || '').toLowerCase().includes(accountQueryLower));
  });

  const openEditAccount = (account) => {
    setEditingAccount(account);
    setEditAccountErr('');
    setEditAccountForm({
      name: account.name || account.nama || '',
      username: account.username || '',
      password: '',
      avatar: account.avatar || null,
    });
  };

  const closeEditAccount = () => {
    setEditingAccount(null);
    setEditAccountErr('');
    setEditAccountBusy(false);
  };

  const handleAvatarFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { setEditAccountErr('File harus berupa gambar.'); return; }
    if (file.size > 2 * 1024 * 1024) { setEditAccountErr('Ukuran foto maksimal 2 MB.'); return; }
    try {
      const dataUrl = await resizeImageToDataUrl(file, 128);
      setEditAccountForm(prev => ({ ...prev, avatar: dataUrl }));
      setEditAccountErr('');
    } catch (err) {
      setEditAccountErr(err?.message || 'Gagal memproses foto.');
    }
    e.target.value = '';
  };

  const saveEditAccount = async (e) => {
    e?.preventDefault?.();
    if (!editingAccount) return;
    if (!session?.jwt) {
      setEditAccountErr('Perubahan akun memerlukan koneksi ke server.');
      return;
    }
    const name = editAccountForm.name.trim();
    const username = editAccountForm.username.trim();
    if (!name) return setEditAccountErr('Nama wajib diisi.');
    if (!username) return setEditAccountErr('Username wajib diisi.');
    setEditAccountBusy(true);
    setEditAccountErr('');
    const body = { name, username };
    if (editAccountForm.password) body.password = editAccountForm.password;
    body.avatar = editAccountForm.avatar; // null allowed (remove)
    const r = await api('/api/users/' + encodeURIComponent(editingAccount.id), { method: 'PUT', body, jwt: session.jwt });
    setEditAccountBusy(false);
    if (!r?.ok) {
      setEditAccountErr(r?.data?.error || 'Gagal menyimpan perubahan.');
      return;
    }
    const updated = r.data;
    // update caches
    setServerUsers(prev => {
      const base = Array.isArray(prev) ? prev : [];
      const idx = base.findIndex(u => u.id === updated.id);
      const next = idx >= 0 ? base.map(u => u.id === updated.id ? { ...u, ...updated } : u) : [...base, updated];
      LS.set('kosakata_server_users', next);
      return next;
    });
    setUsers(prev => {
      const base = Array.isArray(prev) ? prev : [];
      const next = base.map(u => u.id === updated.id ? { ...u, ...stripSecret(updated), password: u.password } : u);
      LS.set('kosakata_users', next);
      return next;
    });
    closeEditAccount();
  };

  const removeAccountLocally = (account) => {
    setServerUsers(prev => {
      const base = Array.isArray(prev) ? prev : [];
      const next = base.filter(u => u.id !== account.id);
      LS.set('kosakata_server_users', next);
      return next;
    });
    setUsers(prev => {
      const next = prev.filter(u => u.id !== account.id);
      LS.set('kosakata_users', next);
      return next;
    });
    setContacts(prev => {
      const next = prev.filter(c => c.id !== account.id);
      LS.set('kosakata_contacts', next);
      return next;
    });
  };

  const handleDeleteAccount = async (account) => {
    if (!account) return;
    if (!confirm(`Hapus akun "${account.name || account.username}"? Tindakan ini tidak bisa dibatalkan.`)) return;
    // Tanpa sesi server, akun hanya ada di perangkat ini: hapus dari cache lokal.
    if (!session?.jwt) {
      removeAccountLocally(account);
      return;
    }
    setDeletingAccountId(account.id);
    const r = await api('/api/users/' + encodeURIComponent(account.id), { method: 'DELETE', jwt: session.jwt });
    setDeletingAccountId(null);
    if (!r?.ok) {
      // Akun lama yang hanya tersimpan di perangkat ini tidak ada di server.
      if (r?.status === 404) { removeAccountLocally(account); return; }
      alert(r?.data?.error || 'Gagal menghapus akun.');
      return;
    }
    removeAccountLocally(account);
    // Sinkronkan ulang dari server agar data konsisten.
    refreshAccounts();
  };

  // Foto profil langsung disimpan ke database saat dipasang / dihapus,
  // tidak menunggu tombol "Simpan perubahan" dan tidak hilang saat refresh.
  const persistProfileAvatar = async (avatar) => {
    if (!user || profileAvatarBusy) return;
    const previous = profileForm.avatar;
    setProfileAvatarBusy(true);
    setProfileErr('');
    setProfileSaved(false);
    setProfileForm(prev => ({ ...prev, avatar }));

    if (!session?.jwt) {
      // Mode lokal: simpan di perangkat ini
      const nextUsers = users.map(u => u.id === user.id ? { ...u, avatar } : u);
      setUsers(nextUsers);
      LS.set('kosakata_users', nextUsers);
      const nextSession = { ...session, user: { ...user, avatar } };
      LS.set('kosakata_session', nextSession);
      setSession(nextSession);
      setProfileAvatarBusy(false);
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2500);
      return;
    }

    const r = await api('/api/me', { method: 'PUT', body: { avatar }, jwt: session.jwt });
    setProfileAvatarBusy(false);
    if (!r?.ok) {
      setProfileForm(prev => ({ ...prev, avatar: previous }));
      setProfileErr(r?.data?.error || 'Gagal menyimpan foto. Coba lagi.');
      return;
    }
    const safe = stripSecret(r.data);
    const nextSession = { ...session, user: { ...user, ...safe } };
    LS.set('kosakata_session', nextSession);
    setSession(nextSession);
    setServerUsers(prev => {
      if (!Array.isArray(prev)) return prev;
      const next = prev.map(u => u.id === safe.id ? { ...u, ...safe } : u);
      LS.set('kosakata_server_users', next);
      return next;
    });
    setUsers(prev => {
      const next = prev.map(u => u.id === safe.id ? { ...u, ...safe, password: u.password } : u);
      LS.set('kosakata_users', next);
      return next;
    });
    setProfileForm(prev => ({ ...prev, avatar: safe.avatar || null }));
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  const handleProfileAvatarFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { setProfileErr('File harus berupa gambar.'); return; }
    if (file.size > 2 * 1024 * 1024) { setProfileErr('Ukuran foto maksimal 2 MB.'); return; }
    try {
      const dataUrl = await resizeImageToDataUrl(file, 128);
      setProfileErr('');
      await persistProfileAvatar(dataUrl);
    } catch (err) {
      setProfileErr(err?.message || 'Gagal memproses foto.');
    }
    e.target.value = '';
  };

  const saveProfile = async (e) => {
    e?.preventDefault?.();
    if (!user) return;
    const name = profileForm.name.trim();
    const username = profileForm.username.trim();
    if (!name) return setProfileErr('Nama wajib diisi.');
    if (!username) return setProfileErr('Username wajib diisi.');
    if (profileForm.password && profileForm.password.length < 6) return setProfileErr('Password minimal 6 karakter.');
    setProfileBusy(true);
    setProfileErr('');
    setProfileSaved(false);

    const body = { name, username, avatar: profileForm.avatar };
    if (profileForm.password) body.password = profileForm.password;

    const updated = await (async () => {
      if (session?.jwt) {
        const r = await api('/api/me', { method: 'PUT', body, jwt: session.jwt });
        if (!r?.ok) {
          setProfileBusy(false);
          setProfileErr(r?.data?.error || 'Gagal menyimpan perubahan.');
          return null;
        }
        return r.data;
      }
      // Mode lokal: simpan ke daftar pengguna di perangkat ini
      if (users.some(u => u.username === username && u.id !== user.id)) {
        setProfileBusy(false);
        setProfileErr('Username sudah dipakai.');
        return null;
      }
      const nextUsers = users.map(u => u.id === user.id
        ? { ...u, name, username, avatar: profileForm.avatar, ...(profileForm.password ? { password: profileForm.password } : {}) }
        : u);
      setUsers(nextUsers);
      LS.set('kosakata_users', nextUsers);
      return nextUsers.find(u => u.id === user.id);
    })();
    if (!updated) {
      setProfileBusy(false);
      setProfileErr('Akun tidak ditemukan di perangkat ini.');
      return;
    }

    // Perbarui sesi tersimpan agar nama/foto baru langsung dipakai.
    // Jika password berubah, server menerbitkan token pengganti: pakai token itu
    // supaya sesi di perangkat ini tetap valid dan tidak memicu 401/"sesi berakhir".
    const safe = stripSecret(updated);
    const nextSession = { ...session, jwt: updated?.token || session.jwt, user: { ...user, ...safe } };
    if (updated?.token && session?.jwt) clearInvalidatedJwt(session.jwt);
    LS.set('kosakata_session', nextSession);
    setSession(nextSession);
    setServerUsers(prev => {
      if (!Array.isArray(prev)) return prev;
      const next = prev.map(u => u.id === safe.id ? { ...u, ...safe } : u);
      LS.set('kosakata_server_users', next);
      return next;
    });
    setUsers(prev => {
      const next = prev.map(u => u.id === safe.id
        ? { ...u, ...safe, ...(profileForm.password ? { password: profileForm.password } : {}) }
        : u);
      LS.set('kosakata_users', next);
      return next;
    });
    setProfileForm(prev => ({ ...prev, password: '' }));
    setProfileBusy(false);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  const refreshAccounts = async () => {
    if (!session?.jwt) return;
    setAccountsLoading(true);
    const r = await api('/api/users', { jwt: session.jwt });
    if (r?.ok && Array.isArray(r.data)) {
      setServerUsers(r.data);
      LS.set('kosakata_server_users', r.data);
      syncUsersFromServer(r.data);
    } else if (!r?.status) {
      const cached = LS.get('kosakata_server_users', null);
      if (Array.isArray(cached)) setServerUsers(cached);
    } else {
      setServerUsers([]);
      LS.set('kosakata_server_users', []);
    }
    setAccountsLoading(false);
  };

  const DeviceTag = ({ device }) => (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md ${theme.chip}`}>
      {device === 'HP' ? <Smartphone className="w-3 h-3" strokeWidth={1.5} /> : <Monitor className="w-3 h-3" strokeWidth={1.5} />} {device}
    </span>
  );

  const mobileNavItems = isStaff ? [
    { id: 'messages', label: 'Channel', Icon: Megaphone, active: screen === 'messages' },
    { id: 'admin_dashboard', label: 'Nilai', Icon: Activity, active: screen === 'admin_dashboard' },
    { id: 'staff_soal', label: 'Soal', Icon: ClipboardList, active: screen === 'staff_soal' },
    { id: 'staff_dm', label: 'Pesan', Icon: MessageSquare, active: screen === 'staff_dm', badge: dmUnread },
    { id: 'profile', label: 'Profil', Icon: User, active: screen === 'profile' },
  ] : [
    // Empat tab utama saja. Channel, Tugas, Listen & Talk, dan Fitur tetap ada
    // dan diakses lewat kartu "Akses cepat" di Beranda + sidebar.
    {
      id: 'home',
      label: 'Beranda',
      Icon: Home,
      active: ['home', 'jurusan_menu', 'category_detail', 'numbers', 'quiz', 'listening', 'tasks', 'features'].includes(screen) || String(screen).startsWith('jurusan_'),
    },
    { id: 'messages', label: 'Pesan', Icon: MessageSquare, active: screen === 'messages' || screen === 'channel', badge: dmUnread },
    { id: 'friends', label: 'Teman', Icon: UserPlus, active: screen === 'friends' },
    { id: 'profile', label: 'Profil', Icon: User, active: screen === 'profile' },
  ];

  const handleMobileNav = (id) => {
    setIsSidebarOpen(false);
    setIsChatOpen(false);
    if (['messages', 'channel', 'friends', 'home', 'tasks', 'listening', 'features', 'profile',
      'admin_dashboard', 'admin_accounts', 'staff_soal', 'staff_dm'].includes(id)) return goto(id);
  };

  return (
    <div className={`min-h-screen transition-colors duration-300 ${theme.shell} font-sans pb-24 md:pb-12 flex relative overflow-x-hidden`}>
      {isSidebarOpen && <div onClick={() => setIsSidebarOpen(false)} className="fixed inset-0 bg-black/35 z-40 backdrop-blur-sm md:hidden anim-fade-in" />}

      {/* ---------- Sidebar ---------- */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-72 border-r ${theme.sidebarBg} transition-transform duration-300 flex flex-col justify-between ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0`}>
        <div className={`p-5 border-b ${theme.line} shrink-0`}>
          <div className="flex items-center justify-between mb-5 gap-3">
            <div className="flex items-center gap-3 cursor-pointer group min-w-0" onClick={() => goto(isStaff ? 'admin_dashboard' : 'home')}>
              <Logo className="transition-transform duration-300 group-hover:scale-105" />
              <div className="min-w-0">
                <h1 className={`text-lg font-bold tracking-tight ${theme.titleText} leading-tight truncate`}>Kosakata Yuk</h1>
                <p className={`text-[11px] ${theme.subText} leading-snug truncate`}>Belajar Inggris jadi ringan</p>
              </div>
            </div>
            <button onClick={() => setIsSidebarOpen(false)} className={`p-2 rounded-xl md:hidden shrink-0 ${theme.subText} ${theme.hoverRow}`} aria-label="Tutup menu"><X className="w-5 h-5" strokeWidth={1.5} /></button>
          </div>

          <div className={`p-3.5 rounded-2xl border ${theme.line} ${theme.soft} flex items-center gap-3`}>
            {user.avatar ? (
              <img src={user.avatar} alt={user.name} className="w-11 h-11 rounded-2xl object-cover shrink-0" />
            ) : (
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-bold text-sm shrink-0 ${theme.chip}`}>
                {isAdmin ? <Shield className="w-4 h-4" strokeWidth={1.6} /> : isTeacher ? <GraduationCap className="w-4 h-4" strokeWidth={1.6} /> : (user.name || '?').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="overflow-hidden min-w-0">
              <span className={`text-[11px] font-medium uppercase tracking-wide ${theme.subText} block`}>{isAdmin ? 'Administrator' : isTeacher ? 'Guru' : isBN ? `Siswa BN • ${user.teacherName}` : 'Siswa mandiri'}</span>
              <span className={`text-sm font-semibold ${theme.titleText} truncate block`}>{user.name}</span>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6 scrollbar-soft">
          <div className="space-y-1">
            <span className={`px-3 text-xs font-medium ${theme.subText} block mb-2`}>Menu utama</span>
            {isStaff ? (
              <>
                <button onClick={() => goto('admin_dashboard')} className={navBtn(screen === 'admin_dashboard')}><Activity className="w-4 h-4" strokeWidth={1.5} /> Pantau nilai</button>
                <button onClick={() => goto('admin_accounts')} className={navBtn(screen === 'admin_accounts')}><Users className="w-4 h-4" strokeWidth={1.5} /> Pantau akun</button>
                <button onClick={() => goto('messages')} className={navBtn(screen === 'messages')}><Megaphone className="w-4 h-4" strokeWidth={1.5} /> Channel Pengumuman</button>
                <button onClick={() => goto('staff_dm')} className={`${navBtn(screen === 'staff_dm')} justify-between`}>
                  <span className="flex items-center gap-3"><MessageSquare className="w-4 h-4" strokeWidth={1.5} /> Pesan pribadi</span>
                  {dmUnread > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#4f7265] text-white text-[10px] font-bold flex items-center justify-center">{dmUnread}</span>}
                </button>
                {isAdmin && <button onClick={() => goto('staff_login')} className={navBtn(screen === 'staff_login')}><Smartphone className="w-4 h-4" strokeWidth={1.5} /> Pantau login</button>}
                <button onClick={() => goto('staff_token')} className={navBtn(screen === 'staff_token')}><Key className="w-4 h-4" strokeWidth={1.5} /> Token siswa BN</button>
                <button onClick={() => goto('staff_soal')} className={navBtn(screen === 'staff_soal')}><ClipboardList className="w-4 h-4" strokeWidth={1.5} /> Buat soal</button>
                <button onClick={() => { setIsChatOpen(true); setIsSidebarOpen(false); }} className={navBtn(false)}><Bot className="w-4 h-4" strokeWidth={1.5} /> Asisten AI</button>
                <button onClick={() => goto('profile')} className={navBtn(screen === 'profile')}><User className="w-4 h-4" strokeWidth={1.5} /> Pengaturan akun</button>
              </>
            ) : (
              <>
                <button onClick={() => goto('home')} className={navBtn(screen === 'home')}><Home className="w-4 h-4" strokeWidth={1.5} /> Beranda</button>
                <button onClick={() => goto('messages')} className={navBtn(screen === 'messages')}><MessageSquare className="w-4 h-4" strokeWidth={1.5} /> Pesan Pribadi {dmUnread > 0 && <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-[#4f7265] text-white text-[10px] font-bold flex items-center justify-center">{dmUnread}</span>}</button>
                <button onClick={() => { markAnnRead(); goto('channel'); }} className={`${navBtn(screen === 'channel')} justify-between`}>
                  <span className="flex items-center gap-3"><Megaphone className="w-4 h-4" strokeWidth={1.5} /> Channel Pengumuman</span>
                  {unreadCount > 0 && <span className={`text-xs px-2 py-0.5 rounded-full ${theme.btnPrimary}`}>{unreadCount}</span>}
                </button>
                {isStudent && (
                  <button onClick={() => goto('friends')} className={navBtn(screen === 'friends')}><UserPlus className="w-4 h-4" strokeWidth={1.5} /> Teman</button>
                )}
                <button onClick={() => goto('tasks')} className={`${navBtn(screen === 'tasks')} justify-between`}>
                  <span className="flex items-center gap-3"><ClipboardList className="w-4 h-4" strokeWidth={1.5} /> Tugas</span>
                  {myQuizzes.length > 0 && <span className={`text-xs px-2 py-0.5 rounded-full ${theme.btnPrimary}`}>{myQuizzes.length}</span>}
                </button>
                <button onClick={() => { setIsChatOpen(true); setIsSidebarOpen(false); }} className={navBtn(false)}><MessageSquare className="w-4 h-4" strokeWidth={1.5} /> Asisten AI</button>
                <button onClick={() => goto('profile')} className={navBtn(screen === 'profile')}><User className="w-4 h-4" strokeWidth={1.5} /> Pengaturan akun</button>
              </>
            )}
          </div>

          {!isStaff && (
            <div className="space-y-1">
              <span className={`px-3 text-xs font-medium ${theme.subText} block mb-2`}>Modul belajar</span>
              <button onClick={() => { setActiveCategoryKey(null); goto('numbers'); }} className={navBtn(screen === 'numbers')}><Hash className="w-4 h-4" strokeWidth={1.5} /> Angka 1-100</button>
              <button onClick={() => goto('jurusan_menu')} className={navBtn(screen === 'jurusan_menu')}><GraduationCap className="w-4 h-4" strokeWidth={1.5} /> Kosakata jurusan SMK</button>
              <button onClick={() => goto('listening')} className={navBtn(screen === 'listening')}><Mic className="w-4 h-4" strokeWidth={1.5} /> Listening & Talk</button>
            </div>
          )}

          <div className="space-y-1">
            <span className={`px-3 text-xs font-medium ${theme.subText} block mb-2`}>Tampilan</span>
            <button onClick={() => setIsDarkMode(!isDarkMode)} aria-pressed={isDarkMode} className={`${navBtn(false)} justify-between`}>
              <div className="flex items-center gap-3">
                {isDarkMode ? <Sun className="w-4 h-4" strokeWidth={1.5} /> : <Moon className="w-4 h-4" strokeWidth={1.5} />}
                <span>Mode gelap</span>
              </div>
              <span aria-hidden="true" className={`relative w-9 h-5 rounded-full transition-colors ${isDarkMode ? 'bg-[#4f7265]' : 'bg-[#cfdcd5]'}`}>
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${isDarkMode ? 'left-[1.15rem]' : 'left-0.5'}`} />
              </span>
            </button>
          </div>
        </div>

        <div className={`p-4 border-t ${theme.line} shrink-0`}>
          <button onClick={handleLogout} className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium border transition ${theme.btnSecondary} ${focusRing}`}>
            <LogOut className="w-4 h-4" strokeWidth={1.5} /> Keluar
          </button>
        </div>
      </aside>

      {/* ---------- Konten ---------- */}
      <div className="flex-1 md:pl-72 flex flex-col min-h-screen">
        <header className={`sticky top-0 z-30 border-b ${theme.headerBg} transition-colors px-4 sm:px-8 py-3.5 mb-8 flex justify-between items-center`}>
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setIsSidebarOpen(true)} className={`p-2.5 rounded-xl border md:hidden ${theme.btnSecondary} ${focusRing}`} aria-label="Buka menu"><Menu className="w-4 h-4" strokeWidth={1.6} /></button>
            <div className="min-w-0">
              <p className={`hidden sm:block text-[10px] font-semibold uppercase tracking-[0.18em] ${theme.accentText}`}>Kosakata Yuk</p>
              <h1 className={`text-sm sm:text-base font-bold ${theme.titleText} truncate leading-tight`}>{pageMeta.title}</h1>
              <p className={`text-[10px] sm:text-[11px] ${theme.subText} truncate leading-tight`}>{pageMeta.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={() => setIsChatOpen(true)} className={`hidden sm:flex items-center gap-2 text-xs font-semibold px-4 py-2.5 rounded-xl transition ${theme.btnPrimary} ${focusRing}`}>
              <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.75} /> Asisten AI
            </button>
            <button onClick={() => setIsChatOpen(true)} className={`sm:hidden p-2.5 rounded-xl transition ${theme.btnPrimary} ${focusRing}`} aria-label="Asisten AI">
              <MessageSquare className="w-4 h-4" strokeWidth={1.75} />
            </button>
            {screen !== 'home' && !isStaff && (
              <button onClick={() => setScreen('home')} className={`flex items-center gap-2 text-xs font-medium px-3.5 py-2.5 rounded-xl border transition ${theme.btnSecondary} ${focusRing}`}>
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} /> <span className="hidden sm:inline">Beranda</span>
              </button>
            )}
          </div>
        </header>

        <main className={`max-w-4xl w-full mx-auto px-4 sm:px-6 flex-1 ${isStaff ? '' : 'pb-20 md:pb-0'}`}>

          {/* ===== STAFF: PANTAU NILAI ===== */}
          {isStaff && screen === 'admin_dashboard' && (
            <div className="space-y-6">
              <div className={`${theme.cardStatic} p-6 border rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                <div className="flex items-start gap-4">
                  <IconTile Icon={isTeacher ? GraduationCap : Shield} size="lg" />
                  <div>
                    <h2 className={`text-xl font-semibold tracking-tight ${theme.titleText}`}>Pantau nilai siswa</h2>
                    <p className={`text-sm ${theme.subText} mt-1 max-w-lg`}>Semua siswa, BN maupun mandiri.</p>
                  </div>
                </div>
                {isStaff && (
                  <button onClick={handleResetData} className={`px-4 py-2.5 border rounded-full text-xs font-medium flex items-center gap-2 transition shrink-0 ${theme.btnSecondary} ${focusRing}`}>
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} /> Reset data lokal
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  { Icon: Users, label: 'Siswa aktif', value: uniqueStudents },
                  { Icon: ClipboardList, label: 'Kuis selesai', value: visibleReports.length },
                  { Icon: Percent, label: 'Rata-rata nilai', value: `${avgScore}%` },
                ].map(({ Icon, label, value }) => (
                  <div key={label} className={`${theme.cardStatic} border rounded-2xl p-5 flex items-center gap-4`}>
                    <IconTile Icon={Icon} />
                    <div>
                      <p className={`text-xs ${theme.subText}`}>{label}</p>
                      <p className={`text-2xl font-semibold tracking-tight ${theme.titleText}`}>{value}</p>
                    </div>
                  </div>
                ))}
              </div>

              {isStaff && (
                <div className={`${theme.cardStatic} border rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                  <div className="flex items-start gap-4">
                    <IconTile Icon={MessageSquare} size="lg" />
                    <div>
                      <h3 className={`text-base font-semibold ${theme.titleText}`}>Chat dengan siswa</h3>
                      <p className={`text-sm ${theme.subText} mt-1`}>Balas pesan dari siswa yang sudah terdaftar, baik yang memakai token maupun mendaftar mandiri.</p>
                      {dmUnread > 0 && <p className={`text-xs mt-1 font-semibold ${theme.accentText}`}>{dmUnread} pesan belum dibaca</p>}
                    </div>
                  </div>
                  <button onClick={() => goto('staff_dm')} className={`px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 transition shrink-0 ${theme.btnPrimary} ${focusRing}`}>
                    <MessageSquare className="w-4 h-4" strokeWidth={1.75} /> Buka chat
                  </button>
                </div>
              )}

              <div className={`${theme.cardStatic} border rounded-2xl overflow-hidden`}>
                <div className={`p-4 border-b ${theme.line} flex justify-between items-center`}>
                  <h3 className={`font-semibold text-sm ${theme.titleText} flex items-center gap-2.5`}><Trophy className="w-4 h-4" strokeWidth={1.5} /> Hasil tes dan kuis</h3>
                  <span className={`text-xs ${theme.subText}`}>{visibleReports.length} laporan</span>
                </div>
                <div className={`divide-y ${theme.divider} max-h-[560px] overflow-y-auto`}>
                  {visibleReports.length === 0 ? <EmptyText>Belum ada siswa yang menyelesaikan kuis.</EmptyText> : visibleReports.map((report) => (
                    <div key={report.id} className={`p-4 space-y-3 transition ${theme.hoverRow}`}>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold ${theme.btnPrimary}`}>{report.user?.charAt(0).toUpperCase()}</div>
                          <div>
                            <h4 className={`text-sm font-semibold ${theme.titleText}`}>{report.user} · {report.title}</h4>
                            <span className={`text-xs ${theme.subText} flex items-center gap-1`}><Clock className="w-3 h-3" strokeWidth={1.5} /> {report.time}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${theme.chip}`}>{report.score}/{report.total}</span>
                          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${theme.btnPrimary}`}>{report.percentage}%</span>
                        </div>
                      </div>
                      <div className={`pl-3 border-l-2 ${theme.line} pt-1`}>
                        <span className={`text-xs font-medium ${theme.subText} block mb-2`}>Analisis per soal</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(report.details || []).map((item, idx) => (
                            <div key={idx} className={`p-2.5 rounded-xl text-xs border flex items-center justify-between gap-2 ${theme.line} ${theme.soft}`}>
                              <span className={`font-medium capitalize ${theme.titleText}`}>{item.question}</span>
                              <div className="text-right">
                                <span className={`flex items-center justify-end gap-1 font-medium ${item.isCorrect ? theme.good : theme.bad}`}>
                                  {item.isCorrect ? <><CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} /> Benar</> : <><XCircle className="w-3.5 h-3.5" strokeWidth={1.75} /> Salah ({item.chosen})</>}
                                </span>
                                {!item.isCorrect && <span className={`text-[11px] ${theme.subText}`}>Kunci: {item.correct}</span>}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===== ADMIN: PANTAU AKUN ===== */}
          {isStaff && screen === 'admin_accounts' && (
            <div className="space-y-6">
              <div className={`${theme.cardStatic} p-6 border rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                <div className="flex items-start gap-4">
                  <IconTile Icon={Users} size="lg" />
                  <div>
                    <h2 className={`text-xl font-semibold tracking-tight ${theme.titleText}`}>Pemantauan akun</h2>
                    <p className={`text-sm ${theme.subText} mt-1 max-w-lg`}>Lihat semua akun siswa yang sudah dibuat, termasuk yang mendaftar lewat token guru.</p>
                    <p className={`text-[11px] mt-2 ${theme.subText}`}>
                      {serverUsers ? 'Tersinkron dengan database server.' : 'Menampilkan data lokal di perangkat ini (server tidak terhubung).'}
                    </p>
                  </div>
                </div>
                <button onClick={refreshAccounts} disabled={!session?.jwt || accountsLoading} className={`px-4 py-2.5 border rounded-full text-xs font-medium flex items-center gap-2 shrink-0 transition disabled:opacity-60 ${theme.btnSecondary} ${focusRing}`}>
                  {accountsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />} Muat ulang
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {[
                  { Icon: Users, label: 'Akun siswa', value: studentAccounts.length },
                  { Icon: Key, label: 'Via token', value: tokenAccounts.length },
                  { Icon: UserPlus, label: 'Mandiri', value: mandiriAccounts.length },
                  { Icon: Clock, label: 'Baru 7 hari', value: newAccounts.length },
                ].map(({ Icon, label, value }) => (
                  <div key={label} className={`${theme.cardStatic} border rounded-2xl p-4 flex items-center gap-3`}>
                    <IconTile Icon={Icon} size="sm" />
                    <div>
                      <p className={`text-xs ${theme.subText}`}>{label}</p>
                      <p className={`text-2xl font-semibold tracking-tight ${theme.titleText}`}>{value}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className={`${theme.cardStatic} border rounded-2xl overflow-hidden`}>
                <div className={`p-4 border-b ${theme.line} space-y-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className={`font-semibold text-sm ${theme.titleText}`}>Daftar akun siswa</h3>
                      <p className={`text-xs ${theme.subText} mt-0.5`}>{filteredAccounts.length} dari {studentAccounts.length} akun · {accountSource.length - studentAccounts.length} akun admin/guru</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[['all', 'Semua'], ['token', 'Via token'], ['mandiri', 'Mandiri']].map(([k, label]) => (
                        <button key={k} onClick={() => setAccountFilter(k)} className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${focusRing} ${accountFilter === k ? theme.btnPrimary + ' border-transparent' : theme.btnSecondary}`}>{label}</button>
                      ))}
                    </div>
                  </div>
                  <div className="relative">
                    <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 ${theme.subText}`} strokeWidth={1.75} />
                    <input type="search" value={accountQuery} onChange={(e) => setAccountQuery(e.target.value)} placeholder="Cari nama, username, guru, atau token..." className={`w-full pl-9 pr-3 py-2 border rounded-full text-xs transition ${focusRing} ${theme.inputBg}`} />
                  </div>
                </div>
                <div className={`divide-y ${theme.divider} max-h-[560px] overflow-y-auto`}>
                  {filteredAccounts.length === 0 ? (
                    <EmptyText>{studentAccounts.length === 0 ? 'Belum ada akun siswa. Akun baru akan muncul di sini setelah mendaftar.' : 'Belum ada akun yang cocok dengan filter atau pencarian.'}</EmptyText>
                  ) : filteredAccounts.map((account) => {
                    const usedToken = tokenByUsername.get(account.username);
                    const isNew = Number(account.createdAt) >= weekAgo;
                    return (
                      <div key={account.id || account.username} className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${theme.hoverRow}`}>
                        <div className="flex items-center gap-3 min-w-0">
                          {account.avatar ? (
                            <img src={account.avatar} alt={account.name} className="w-10 h-10 rounded-full object-cover shrink-0 border" />
                          ) : (
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 ${theme.btnPrimary}`}>
                              {account.name?.charAt(0).toUpperCase() || '?'}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className={`text-sm font-semibold truncate ${theme.titleText}`}>{account.name}</h4>
                              {isNew && <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${theme.btnPrimary}`}>Baru</span>}
                            </div>
                            <p className={`text-xs ${theme.subText} truncate`}>
                              @{account.username} · {account.isBN ? (account.teacherName ? `Guru: ${account.teacherName}` : 'Siswa BN') : 'Siswa mandiri'}
                            </p>
                            {usedToken && <p className={`text-[11px] font-mono mt-0.5 ${theme.accentText}`}>Token {usedToken.code}</p>}
                          </div>
                        </div>
                        <div className="sm:text-right shrink-0">
                          <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full ${theme.chip}`}>
                            {account.isBN ? <><Key className="w-3 h-3" strokeWidth={1.75} /> Via token</> : <><UserPlus className="w-3 h-3" strokeWidth={1.75} /> Mandiri</>}
                          </span>
                          <p className={`text-[11px] mt-1 ${theme.subText}`}>{account.createdAt ? fmtTime(account.createdAt) : 'Tanggal tidak tersedia'}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 justify-end">
                            <button onClick={() => openEditAccount(account)} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition ${theme.btnSecondary} ${focusRing}`}>
                              <Key className="w-3 h-3" strokeWidth={1.75} /> Edit
                            </button>
                            <button onClick={() => handleDeleteAccount(account)} disabled={deletingAccountId === account.id} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition ${theme.btnSecondary} ${focusRing} disabled:opacity-60`}>
                              {deletingAccountId === account.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" strokeWidth={1.75} />} Hapus
                            </button>
                            <button onClick={() => openDM(account.id)} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition ${theme.btnSecondary} ${focusRing}`}>
                              <MessageSquare className="w-3 h-3" strokeWidth={1.75} /> Chat
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ===== STAFF: PANTAU LOGIN ===== */}
          {isAdmin && screen === 'staff_login' && (
            <div className="space-y-6">
              <div className={`${theme.cardStatic} p-6 border rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                <div className="flex items-start gap-4">
                  <IconTile Icon={Smartphone} size="lg" />
                  <div>
                    <h2 className={`text-xl font-semibold tracking-tight ${theme.titleText}`}>Pantau login</h2>
                    <p className={`text-sm ${theme.subText} mt-1 max-w-lg`}>Lihat siapa yang masuk, dari HP atau komputer, dan apa yang mereka kerjakan. Data ikut terbarui dari perangkat mana pun.</p>
                  </div>
                </div>
                <button onClick={() => setAutoRefresh(!autoRefresh)} className={`px-4 py-2.5 border rounded-full text-xs font-medium flex items-center gap-2 shrink-0 ${theme.btnSecondary} ${focusRing}`}>
                  <span className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-[#4a9b78]' : 'bg-[#9aa5a0]'}`} /> {autoRefresh ? 'Otomatis' : 'Dijeda'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  { Icon: User, label: 'Login hari ini', value: loginCountToday },
                  { Icon: Smartphone, label: 'Dari HP', value: visibleLogs.filter(l => l.kind === 'login' && l.device === 'HP').length },
                  { Icon: Monitor, label: 'Dari komputer', value: visibleLogs.filter(l => l.kind === 'login' && l.device === 'Desktop').length },
                ].map(({ Icon, label, value }) => (
                  <div key={label} className={`${theme.cardStatic} border rounded-2xl p-5 flex items-center gap-4`}>
                    <IconTile Icon={Icon} />
                    <div>
                      <p className={`text-xs ${theme.subText}`}>{label}</p>
                      <p className={`text-2xl font-semibold tracking-tight ${theme.titleText}`}>{value}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className={`${theme.cardStatic} border rounded-2xl overflow-hidden`}>
                <div className={`p-4 border-b ${theme.line} flex flex-wrap items-center justify-between gap-3`}>
                  <div className="flex gap-1.5">
                    {[['all', 'Semua'], ['login', 'Login'], ['logout', 'Keluar'], ['aktivitas', 'Aktivitas']].map(([k, label]) => (
                      <button key={k} onClick={() => setLogFilter(k)} className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${focusRing} ${logFilter === k ? theme.btnPrimary + ' border-transparent' : theme.btnSecondary}`}>{label}</button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs ${theme.subText}`}>{filteredLogs.length} catatan</span>
                    {filteredLogs.length > 0 && (
                      <button onClick={handleDeleteAllLogs} className={`px-3 py-1.5 border rounded-full text-xs font-medium flex items-center gap-1.5 transition ${theme.btnSecondary} ${focusRing}`} title="Hapus semua riwayat">
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} /> Hapus semua
                      </button>
                    )}
                  </div>
                </div>
                <div className={`divide-y ${theme.divider} max-h-[560px] overflow-y-auto`}>
                  {filteredLogs.length === 0 ? <EmptyText>Belum ada catatan untuk filter ini.</EmptyText> : filteredLogs.map((log) => (
                    <div key={log.id} className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm ${theme.hoverRow}`}>
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-md font-medium text-xs shrink-0 ${theme.chip}`}>{log.user}</span>
                        {log.role === 'siswa' && <span className={`text-[11px] ${theme.subText}`}>{log.isBN ? 'BN' : 'Mandiri'}</span>}
                        <span className={`${theme.titleText} truncate`}>{log.action}</span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <DeviceTag device={log.device} />
                        <span className={`text-xs ${theme.subText}`}>{log.ts ? fmtTime(log.ts) : log.time}</span>
                        <button onClick={() => handleDeleteLog(log.id)} className={`${theme.subText} p-1 shrink-0`} title="Hapus riwayat ini"><Trash2 className="w-4 h-4" strokeWidth={1.5} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===== STAFF: TOKEN ===== */}
          {isStaff && screen === 'staff_token' && (
            <div className="space-y-6">
              <div className={`${theme.cardStatic} p-6 border rounded-2xl flex items-start gap-4`}>
                <IconTile Icon={Key} size="lg" />
                <div>
                  <h2 className={`text-xl font-semibold tracking-tight ${theme.titleText}`}>Token siswa BN</h2>
                  <p className={`text-sm ${theme.subText} mt-1`}>Berikan satu token ke tiap siswa SMK BN. Token hanya bisa dipakai sekali saat mendaftar, dan setelah itu siswa terhubung denganmu.</p>
                </div>
              </div>

              <div className={`${theme.cardStatic} border rounded-2xl p-5 flex flex-wrap items-end gap-3`}>
                <div>
                  <label className={`block text-xs font-medium ${theme.subText} mb-2`}>Jumlah token (1-50)</label>
                  <input type="number" min={1} max={50} value={tokenCount} onChange={(e) => setTokenCount(e.target.value)} className={`${fieldCls} w-32`} />
                </div>
                <button onClick={handleGenerateTokens} disabled={generatingTokens} className={`px-6 py-3 ${theme.btnPrimary} font-medium rounded-full text-sm flex items-center gap-2 transition disabled:opacity-60 ${focusRing}`}>
                  {generatingTokens ? <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} /> : <Plus className="w-4 h-4" strokeWidth={1.75} />} Buat token
                </button>
              </div>

              <div className={`${theme.cardStatic} border rounded-2xl overflow-hidden`}>
                <div className={`p-4 border-b ${theme.line} flex justify-between items-center`}>
                  <h3 className={`font-semibold text-sm ${theme.titleText}`}>Daftar token</h3>
                  <span className={`text-xs ${theme.subText}`}>{visibleTokens.filter(t => !t.used).length} belum dipakai · {visibleTokens.filter(t => t.used).length} terpakai</span>
                </div>
                <div className={`divide-y ${theme.divider} max-h-[560px] overflow-y-auto`}>
                  {visibleTokens.length === 0 ? <EmptyText>Belum ada token. Buat token lewat formulir di atas.</EmptyText> : visibleTokens.map((t) => (
                    <div key={t.code} className={`p-3.5 flex items-center justify-between gap-3 ${theme.hoverRow}`}>
                      <div className="min-w-0">
                        <p className={`font-mono text-sm font-semibold ${t.used ? theme.subText + ' line-through' : theme.titleText}`}>{t.code}</p>
                        <p className={`text-xs ${theme.subText} mt-0.5`}>
                          {t.used ? `Dipakai oleh ${t.usedBy}` : 'Belum dipakai'}{isStaff ? ` · ${t.teacherName}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!t.used && (
                          <button onClick={() => copyToken(t.code)} className={`px-3 py-1.5 border rounded-full text-xs font-medium flex items-center gap-1.5 ${theme.btnSecondary} ${focusRing}`}>
                            {copiedToken === t.code ? <><Check className="w-3.5 h-3.5" strokeWidth={1.75} /> Tersalin</> : <><Copy className="w-3.5 h-3.5" strokeWidth={1.75} /> Salin</>}
                          </button>
                        )}
                        <button onClick={() => handleDeleteToken(t)} disabled={deletingTokenCode === t.code} title="Hapus token" aria-label={`Hapus token ${t.code}`} className={`p-2 border rounded-full ${theme.btnSecondary} ${focusRing} disabled:opacity-50`}>
                          {deletingTokenCode === t.code ? <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} /> : <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===== STAFF: BUAT SOAL ===== */}
          {isStaff && screen === 'staff_soal' && (
            <div className="space-y-6">
              <div className={`${theme.cardStatic} p-6 border rounded-2xl flex items-start gap-4`}>
                <IconTile Icon={ClipboardList} size="lg" />
                <div>
                  <h2 className={`text-xl font-semibold tracking-tight ${theme.titleText}`}>Buat soal untuk siswa</h2>
                  <p className={`text-sm ${theme.subText} mt-1`}>Pilih penerima soal. Nilainya masuk ke panel pantau.</p>
                </div>
              </div>

              <div className={`${theme.cardStatic} border rounded-2xl p-5 space-y-5`}>
                <div>
                  <label className={`block text-xs font-medium ${theme.subText} mb-2`}>Judul kumpulan soal</label>
                  <input type="text" placeholder="Contoh: Ulangan Harian Bab 1" value={quizTitleInput} onChange={(e) => setQuizTitleInput(e.target.value)} className={fieldCls} />
                </div>

                <div>
                  <label htmlFor="quiz-target" className={`block text-xs font-medium ${theme.subText} mb-2`}>Penerima soal</label>
                  <select id="quiz-target" value={contentTarget} onChange={(e) => setContentTarget(e.target.value)} className={fieldCls}>
                    <option value="siswa-bn">Siswa BN yang terhubung denganku</option>
                    <option value="all">Semua siswa</option>
                  </select>
                </div>

                <form onSubmit={handleAddDraftQuestion} className={`p-4 rounded-2xl border ${theme.line} ${theme.soft} space-y-3`}>
                  <label className={`block text-xs font-medium ${theme.subText}`}>Pertanyaan</label>
                  <textarea rows={2} placeholder="Contoh: Apa bahasa Inggris dari 'kucing'?" value={qText} onChange={(e) => setQText(e.target.value)} className={`${fieldCls} resize-none`} />
                  <label className={`block text-xs font-medium ${theme.subText} pt-1`}>Pilihan jawaban (pilih bulatan untuk jawaban benar)</label>
                  <div className="space-y-2">
                    {qOpts.map((opt, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <input type="radio" name="correct" checked={qCorrect === i} onChange={() => setQCorrect(i)} className="w-4 h-4 accent-[#4a6b5f] shrink-0" aria-label={`Jawaban benar ${i + 1}`} />
                        <input type="text" placeholder={`Pilihan ${String.fromCharCode(65 + i)}`} value={opt} onChange={(e) => setQOpts(prev => prev.map((o, idx) => idx === i ? e.target.value : o))} className={fieldCls} />
                      </div>
                    ))}
                  </div>
                  <button type="submit" className={`px-4 py-2.5 border rounded-full text-xs font-medium flex items-center gap-2 transition ${theme.btnSecondary} ${focusRing}`}>
                    <Plus className="w-4 h-4" strokeWidth={1.75} /> Tambah soal ke daftar
                  </button>
                </form>

                <div>
                  <p className={`text-xs font-medium ${theme.subText} mb-2`}>Daftar soal ({draftQuestions.length})</p>
                  {draftQuestions.length === 0 ? (
                    <p className={`text-sm ${theme.subText}`}>Belum ada soal. Tambahkan lewat formulir di atas.</p>
                  ) : (
                    <div className={`divide-y ${theme.divider} border ${theme.line} rounded-xl overflow-hidden`}>
                      {draftQuestions.map((q, i) => (
                        <div key={i} className="p-3 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className={`text-sm font-medium ${theme.titleText}`}>{i + 1}. {q.question}</p>
                            <p className={`text-xs ${theme.subText} mt-0.5`}>Jawaban: <span className={theme.good}>{q.answer}</span> · {q.options.length} pilihan</p>
                          </div>
                          <button onClick={() => setDraftQuestions(prev => prev.filter((_, idx) => idx !== i))} className={`${theme.subText} p-1 shrink-0`} title="Hapus soal"><Trash2 className="w-4 h-4" strokeWidth={1.5} /></button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button onClick={handleSaveQuiz} className={`w-full sm:w-auto px-6 py-3 ${theme.btnPrimary} font-medium rounded-full text-sm flex items-center justify-center gap-2 transition ${focusRing}`}>
                  <Send className="w-4 h-4" strokeWidth={1.75} /> Simpan dan bagikan
                </button>
              </div>

              <div className={`${theme.cardStatic} border rounded-2xl overflow-hidden`}>
                <div className={`p-4 border-b ${theme.line} flex justify-between items-center`}>
                  <h3 className={`font-semibold text-sm ${theme.titleText}`}>Soal yang sudah dibagikan</h3>
                  <span className={`text-xs ${theme.subText}`}>{staffQuizzes.length} kumpulan</span>
                </div>
                <div className={`divide-y ${theme.divider}`}>
                  {staffQuizzes.length === 0 ? <EmptyText>Belum ada soal yang dibagikan.</EmptyText> : staffQuizzes.map((quiz) => (
                    <div key={quiz.id} className={`p-4 flex items-center justify-between gap-3 ${theme.hoverRow}`}>
                      <div className="flex items-center gap-3 min-w-0">
                        <IconTile Icon={ClipboardList} size="sm" />
                        <div className="min-w-0">
                          <h4 className={`text-sm font-semibold ${theme.titleText} truncate`}>{quiz.title}</h4>
                          <span className={`text-xs ${theme.subText}`}>{quiz.questions?.length || 0} soal · {quiz.author} · {quiz.time}</span>
                        </div>
                      </div>
                      <button onClick={() => handleDeleteQuiz(quiz.id)} className={`${theme.subText} p-1.5 shrink-0`} title="Hapus"><Trash2 className="w-4 h-4" strokeWidth={1.5} /></button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===== SISWA: TUGAS ===== */}
          {isStudent && screen === 'tasks' && (
            <div className="space-y-5 anim-fade-up">
              <div className={`${theme.cardStatic} border p-6 rounded-[24px]`}>
                <p className={`text-xs font-semibold tracking-[0.16em] uppercase ${theme.accentText} mb-2`}>Tugas</p>
                <h2 className={`text-2xl font-bold tracking-tight ${theme.titleText}`}>Tugas dari guru</h2>
                <p className={`text-sm ${theme.subText} mt-2`}>Kerjakan soal yang dibuat guru atau administrator. Nilaimu otomatis tercatat.</p>
              </div>
              {myQuizzes.length === 0 ? (
                <div className={`${theme.cardStatic} border rounded-2xl`}><EmptyText>Belum ada tugas dari guru.</EmptyText></div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {myQuizzes.map((quiz) => {
                    const done = isQuizDone(quiz);
                    const last = studentReports.find(r => r.userId === user?.id && ((quiz.id && String(r.quizId) === String(quiz.id)) || (!r.quizId && r.title === `Soal Guru: ${quiz.title}`)));
                    return (
                      <div key={quiz.id} className={`${theme.card} border p-5 rounded-2xl flex flex-col gap-4`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h4 className={`font-semibold text-sm ${theme.titleText} truncate`}>{quiz.title}</h4>
                            <p className={`text-xs ${theme.subText} mt-1`}>{quiz.author || 'Guru'} · {quiz.questions?.length || 0} soal{quiz.ts ? ` · ${fmtTime(quiz.ts)}` : ''}</p>
                          </div>
                          <span className={`text-[11px] font-medium px-2.5 py-1 rounded-full shrink-0 ${theme.chip}`}>{done ? 'Selesai' : 'Belum dikerjakan'}</span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className={`text-xs ${theme.subText}`}>{done && last ? `Nilai terakhir ${last.score}/${last.total} (${last.percentage}%)` : 'Belum ada nilai'}</span>
                          <button onClick={() => startCustomQuiz(quiz)} className={`px-4 py-2 ${theme.btnPrimary} rounded-full text-xs font-medium flex items-center gap-1.5 shrink-0 ${focusRing}`}>
                            <Play className="w-3 h-3 fill-current" /> {done ? 'Ulangi' : 'Kerjakan'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {screen === 'features' && !isStaff && (
            <div className="space-y-6 anim-fade-up">
              <div className={`${theme.cardStatic} border p-6 rounded-[24px]`}>
                <p className={`text-xs font-semibold tracking-[0.16em] uppercase ${theme.accentText} mb-2`}>Fitur Belajar</p>
                <h2 className={`text-2xl font-bold tracking-tight ${theme.titleText}`}>Pilih fitur belajar</h2>
                <p className={`text-sm ${theme.subText} mt-2`}>Akses cepat ke kosakata, jurusan SMK, angka, dan latihan listening.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 stagger">
                {[
                  { id: 'jurusan_menu', Icon: GraduationCap, title: 'Kosakata Jurusan SMK', desc: 'DKV, RPL, TP, Kuliner, dan lainnya', action: () => goto('jurusan_menu') },
                  { id: 'numbers', Icon: Hash, title: 'Angka 1-100', desc: 'Latihan angka bahasa Inggris', action: () => goto('numbers') },
                  { id: 'listening', Icon: Mic, title: 'Listen & Talk', desc: 'Latihan mendengar dan berbicara', action: () => goto('listening') },
                  { id: 'home', Icon: BookOpen, title: 'Kosakata Umum', desc: 'Lihat semua kategori di beranda', action: () => goto('home') },
                ].map(({ id, Icon, title, desc, action }) => (
                  <button key={id} onClick={action} className={`${theme.card} border p-5 rounded-2xl text-left flex items-center justify-between gap-4 group`}>
                    <div className="flex items-center gap-4 min-w-0">
                      <IconTile Icon={Icon} />
                      <div className="min-w-0">
                        <h4 className={`font-semibold ${theme.titleText} text-sm`}>{title}</h4>
                        <p className={`text-xs ${theme.subText} mt-1`}>{desc}</p>
                      </div>
                    </div>
                    <ChevronRight className={`w-5 h-5 ${theme.subText} group-hover:translate-x-1 transition-transform shrink-0`} strokeWidth={1.5} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {((screen === 'messages' && isStaff) || screen === 'channel') && (
            <AdminChannel
              theme={theme}
              fieldCls={fieldCls}
              focusRing={focusRing}
              channel={channel}
              isStaff={isStaff && screen === 'messages'}
            />
          )}

          {screen === 'friends' && isStudent && (
            <FriendsPage
              theme={theme}
              fieldCls={fieldCls}
              focusRing={focusRing}
              students={friends.data.students}
              friendsList={friends.data.friends}
              incoming={friends.data.incoming}
              outgoing={friends.data.outgoing}
              totalStudents={friends.data.totalStudents}
              friends={friends}
              query={friendQuery}
              onQueryChange={setFriendQuery}
              username={friendUsername}
              onUsernameChange={setFriendUsername}
              onAdd={async (e) => {
                e.preventDefault();
                const username = friendUsername.trim();
                if (!username) return;
                const r = await friends.addFriend(username);
                if (r?.ok) setFriendUsername('');
              }}
              onAddFromCard={async (u) => {
                const username = String(u?.username || u?.nama || u?.name || '').trim();
                if (!username) return;
                const r = await friends.addFriend(username);
                if (r?.ok) setFriendUsername('');
              }}
              onAccept={(id) => friends.respond(id, 'accept')}
              onReject={(id) => friends.respond(id, 'reject')}
              onRemove={(id) => {
                if (confirm('Hapus pertemanan ini?')) friends.remove(id);
              }}
              onChat={openFriendChat}
              onStudy={setStudyFriend}
              currentUserId={user?.id}
              online={new Set()}
            />
          )}

          {studyFriend && (
            <StudyTogether
              theme={theme}
              fieldCls={fieldCls}
              focusRing={focusRing}
              friend={studyFriend}
              currentUserId={user?.id}
              study={study}
              onClose={() => setStudyFriend(null)}
            />
          )}

          {((screen === 'messages' && !isStaff) || (screen === 'staff_dm' && isStaff)) && (() => {
            const activeContact = contacts.find(c => c.id === activeContactId)
              || (Array.isArray(serverUsers) ? serverUsers.find(u => u.id === activeContactId) : null)
              || null;
            return (
            <div className="space-y-5 anim-fade-up">
              <div className={`${theme.cardStatic} border p-5 sm:p-6 rounded-[24px] flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                <div>
                  <p className={`text-xs font-semibold tracking-[0.16em] uppercase ${theme.accentText} mb-2`}>Pesan</p>
                  <h2 className={`text-2xl font-bold tracking-tight ${theme.titleText}`}>Pesan Pribadi</h2>
                  <p className={`text-sm ${theme.subText} mt-1`}>{isStaff ? 'Chat pribadi dengan siswa yang sudah terdaftar (BN maupun mandiri).' : 'Chat pribadi dengan admin atau guru. Untuk tanya kosakata, gunakan Asisten AI.'}{!session?.jwt && ' Mode lokal: pesan hanya tersimpan di perangkat ini.'}</p>
                </div>
                <button onClick={() => setIsChatOpen(true)} className={`px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 ${theme.btnSecondary} ${focusRing}`}><Bot className="w-4 h-4" strokeWidth={1.6} /> Asisten AI</button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4 min-h-[520px]">
                <div className={`${theme.cardStatic} border rounded-2xl overflow-hidden`}>
                  <div className={`px-4 py-3 border-b ${theme.line} flex items-center justify-between`}>
                    <h3 className={`text-sm font-semibold ${theme.titleText}`}>Kontak</h3>
                    <span className={`text-[11px] ${theme.subText}`}>{filteredContacts.length}</span>
                  </div>
                  <div className={`px-3 py-2 border-b ${theme.line}`}>
                    <input type="search" value={contactQuery} onChange={(e) => setContactQuery(e.target.value)} placeholder="Cari kontak..." aria-label="Cari kontak" className={`w-full px-3 py-2 border rounded-lg text-xs ${theme.inputBg} ${focusRing}`} />
                  </div>
                  <div className="max-h-[460px] overflow-y-auto scrollbar-soft divide-y divide-transparent">
                    {contactsLoading ? <div className="p-4 text-sm text-center opacity-70">Memuat...</div>
                    : filteredContacts.length === 0 ? <div className={`p-4 text-sm ${theme.subText}`}>{contacts.length === 0 ? 'Belum ada kontak. Akun yang sudah terdaftar akan muncul di sini.' : 'Tidak ada kontak yang cocok.'}</div>
                    : filteredContacts.map(c => (
                      <button key={c.id} onClick={() => openDM(c.id)} className={`w-full p-3.5 text-left flex items-center gap-3 transition ${activeContactId === c.id ? theme.navActive : theme.hoverRow}`}>
                        {c.avatar ? (
                          <img src={c.avatar} alt={c.name} className="w-10 h-10 rounded-xl object-cover shrink-0" />
                        ) : (
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${theme.chip}`}>{(c.name || '?').charAt(0).toUpperCase()}</div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className={`text-sm font-semibold truncate ${theme.titleText}`}>{c.name}</p>
                            {c.unreadCount > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#4f7265] text-white text-[10px] font-bold flex items-center justify-center">{c.unreadCount}</span>}
                          </div>
                          <p className={`text-[11px] truncate ${theme.subText}`}>{c.role === 'admin' ? 'Admin' : c.role === 'guru' ? 'Guru' : 'Siswa'}{c.lastMessage?.text ? ` • ${c.lastMessage.text}` : ''}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className={`${theme.cardStatic} border rounded-2xl overflow-hidden flex flex-col min-h-[420px]`}>
                  {!activeContact ? (
                    <div className={`flex-1 flex items-center justify-center p-8 text-center ${theme.subText}`}><div><MessageSquare className="w-10 h-10 mx-auto mb-3 opacity-40" strokeWidth={1.5} /><p className="text-sm">Pilih kontak untuk mulai chat pribadi.</p></div></div>
                  ) : (
                    <>
                      <div className={`px-4 py-3 border-b ${theme.line} flex items-center gap-3`}>
                        {activeContact.avatar ? (
                          <img src={activeContact.avatar} alt={activeContact.name} className="w-9 h-9 rounded-xl object-cover" />
                        ) : (
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm ${theme.chip}`}>{(activeContact.name || '?').charAt(0).toUpperCase()}</div>
                        )}
                        <div className="min-w-0"><p className={`text-sm font-semibold truncate ${theme.titleText}`}>{activeContact.name}</p><p className={`text-[11px] ${theme.subText}`}>{activeContact.role === 'admin' ? 'Administrator' : activeContact.role === 'guru' ? 'Guru' : 'Siswa'}</p></div>
                      </div>
                      <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-soft bg-black/[0.01]">
                        {dmLoading ? <p className={`text-sm ${theme.subText}`}>Memuat pesan...</p>
                        : dmError ? <p className={`text-sm ${theme.badBox} border rounded-xl px-3 py-2`} role="alert">{dmError}</p>
                        : dmMessages.length === 0 ? <p className={`text-sm ${theme.subText}`}>Belum ada pesan. Mulai percakapan.</p>
                        : dmMessages.map(m => {
                          const mine = m.fromUserId === user.id;
                          return (
                            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                              <div className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm whitespace-pre-wrap break-words ${mine ? 'bg-gradient-to-r from-[#4f7265] to-[#3f6255] text-white rounded-tr-md' : `${theme.soft} border ${theme.line} ${theme.titleText} rounded-tl-md`}`}>
                                <p>{m.text}</p>
                                <p className={`text-[10px] mt-1 ${mine ? 'text-white/70' : theme.subText}`}>{fmtTime(m.createdAt)}</p>
                              </div>
                            </div>
                          );
                        })}
                      <div ref={dmEndRef} />
                      </div>
                      <form onSubmit={sendDM} className={`p-3 border-t ${theme.line} flex gap-2`}>
                        <input value={dmInput} onChange={(e) => setDmInput(e.target.value)} maxLength={2000} aria-label={`Tulis pesan ke ${activeContact.name}`} placeholder={`Tulis pesan ke ${activeContact.name}...`} className={`flex-1 px-4 py-2.5 border rounded-xl text-sm ${theme.inputBg} ${focusRing}`} />
                        <button type="submit" disabled={dmSending || !dmInput.trim()} className={`px-4 py-2.5 rounded-xl font-medium text-sm disabled:opacity-50 ${theme.btnPrimary} ${focusRing}`}><Send className="w-4 h-4" strokeWidth={1.75} /></button>
                      </form>
                    </>
                  )}
                </div>
              </div>
            </div>
            );
          })()}

          {screen === 'profile' && (
            <div className="space-y-5 anim-fade-up">
              <div className={`${theme.cardStatic} border p-6 rounded-[24px] flex items-center gap-4`}>
                {user.avatar ? (
                  <img src={user.avatar} alt={user.name} className="w-14 h-14 rounded-2xl object-cover shrink-0" />
                ) : (
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center font-bold text-lg shrink-0 ${theme.chip}`}>{user.name.charAt(0).toUpperCase()}</div>
                )}
                <div className="min-w-0">
                  <h2 className={`text-xl font-bold tracking-tight ${theme.titleText} truncate`}>{user.name}</h2>
                  <p className={`text-sm ${theme.subText} truncate`}>@{user.username} • {isAdmin ? 'Administrator' : isTeacher ? 'Guru' : isBN ? `Siswa BN • ${user.teacherName}` : 'Siswa mandiri'}</p>
                </div>
              </div>

              <div className={`${theme.cardStatic} border rounded-2xl p-5 sm:p-6 space-y-4`}>
                <div>
                  <h3 className={`text-base font-semibold ${theme.titleText}`}>Pengaturan akun</h3>
                  <p className={`text-xs ${theme.subText} mt-1`}>Ubah nama, username, password, dan foto profil kamu sendiri.</p>
                </div>

                {profileErr && <div className={`p-3 rounded-xl border text-xs font-medium ${theme.badBox}`} role="alert">{profileErr}</div>}
                {profileSaved && <div className={`p-3 rounded-xl border text-xs font-medium ${theme.chip}`}>Perubahan berhasil disimpan.</div>}

                <form onSubmit={saveProfile} className="space-y-4">
                  <div>
                    <label className={`block text-xs font-medium ${theme.subText} mb-2`}>Foto profil</label>
                    <div className="flex items-center gap-3 flex-wrap">
                      {profileForm.avatar ? (
                        <img src={profileForm.avatar} alt="Foto profil" className="w-16 h-16 rounded-2xl object-cover border" />
                      ) : (
                        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center font-bold text-lg ${theme.chip}`}>{(profileForm.name || '?').charAt(0).toUpperCase()}</div>
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        <label className={`px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${theme.btnSecondary} ${focusRing}`}>
                          Pilih foto
                          <input type="file" accept="image/*" className="hidden" disabled={profileAvatarBusy} onChange={handleProfileAvatarFile} />
                        </label>
                        {profileForm.avatar && (
                          <button type="button" disabled={profileAvatarBusy} onClick={() => persistProfileAvatar(null)} className={`px-3.5 py-2 rounded-lg text-xs font-semibold border disabled:opacity-60 ${theme.btnSecondary} ${focusRing}`}>Hapus foto</button>
                        )}
                        {profileAvatarBusy && <span className={`text-xs ${theme.subText} flex items-center gap-1`}><Loader2 className="w-3.5 h-3.5 animate-spin" /> Menyimpan foto…</span>}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className={`block text-xs font-medium ${theme.subText} mb-2`}>Nama lengkap</label>
                    <input type="text" value={profileForm.name} onChange={(e) => setProfileForm(prev => ({ ...prev, name: e.target.value }))} className={fieldCls} placeholder="Nama" />
                  </div>
                  <div>
                    <label className={`block text-xs font-medium ${theme.subText} mb-2`}>Username</label>
                    <input type="text" value={profileForm.username} onChange={(e) => setProfileForm(prev => ({ ...prev, username: e.target.value }))} className={fieldCls} placeholder="Username" />
                  </div>
                  <div>
                    <label className={`block text-xs font-medium ${theme.subText} mb-2`}>Password baru (kosongkan jika tidak diubah)</label>
                    <input type="password" autoComplete="new-password" value={profileForm.password} onChange={(e) => setProfileForm(prev => ({ ...prev, password: e.target.value }))} className={fieldCls} placeholder="Password baru" />
                  </div>

                  <button type="submit" disabled={profileBusy} className={`w-full sm:w-auto px-6 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-60 ${theme.btnPrimary} ${focusRing}`}>
                    {profileBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Simpan perubahan'}
                  </button>
                </form>
              </div>

              <div className={`${theme.cardStatic} border rounded-2xl overflow-hidden divide-y ${theme.divider}`}>
                {[
                  ['Tipe akun', isAdmin ? 'Administrator' : isTeacher ? 'Guru' : isBN ? 'Siswa BN (terhubung guru)' : 'Siswa mandiri'],
                  ['Guru', isBN ? user.teacherName || '-' : '-'],
                  ['Status data', session?.jwt ? 'Tersimpan di server' : 'Hanya di perangkat ini'],
                ].map(([k, v]) => (
                  <div key={k} className="px-5 py-4 flex items-center justify-between gap-4">
                    <span className={`text-sm ${theme.subText}`}>{k}</span>
                    <span className={`text-sm font-medium ${theme.titleText} text-right`}>{v}</span>
                  </div>
                ))}
              </div>
              <button onClick={handleLogout} className={`w-full sm:w-auto px-5 py-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 ${theme.btnSecondary} ${focusRing}`}>
                <LogOut className="w-4 h-4" strokeWidth={1.6} /> Keluar akun
              </button>
            </div>
          )}

          {/* ===== HOME SISWA ===== */}
          {screen === 'home' && !isStaff && (() => {
            const hour = new Date().getHours();
            const greet = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';
            const categoryEntries = Object.entries(categories).filter(([key]) => !key.startsWith('jurusan_'));
            const jurusanEntries = Object.entries(categories).filter(([key]) => key.startsWith('jurusan_'));
            const totalWords = Object.values(categories).reduce((a, c) => a + (c.words?.length || 0), 0);
            const totalCats = categoryEntries.length;
            const visibleCats = showAllCategories ? categoryEntries : categoryEntries.slice(0, 6);
            return (
            <div className="space-y-8 anim-fade-up">
              <div className={`relative overflow-hidden ${theme.cardStatic} border p-6 sm:p-8 rounded-[28px]`}>
                <div className="pointer-events-none absolute -top-16 -right-10 w-52 h-52 rounded-full bg-[#8fb3a3]/15 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-14 left-20 w-40 h-40 rounded-full bg-[#b7cec4]/20 blur-3xl" />
                <div className="relative flex flex-col sm:flex-row sm:items-center gap-5">
                  <Logo size="lg" className="anim-float" />
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-semibold tracking-[0.18em] uppercase ${theme.accentText} mb-1.5`}>{greet}</p>
                    <h2 className={`text-2xl sm:text-3xl font-bold tracking-tight ${theme.titleText} capitalize`}>Halo, {user.name}!</h2>
                    <p className={`text-sm ${theme.subText} mt-2 max-w-xl leading-relaxed`}>
                      {isBN ? `Kamu terhubung dengan ${user.teacherName}. Nilai dan aktivitas belajarmu tercatat untuk guru.` : 'Siap memperkaya kosakata hari ini? Pilih modul, dengarkan pelafalan, dan uji kemampuanmu.'}
                    </p>
                  </div>
                </div>
                <div className="relative grid grid-cols-3 gap-3 mt-6">
                  {[
                    { label: 'Kategori', value: totalCats, Icon: BookOpen },
                    { label: 'Kosakata', value: totalWords, Icon: Hash },
                    { label: 'Soal guru', value: myQuizzes.length, Icon: ClipboardList },
                  ].map(({ label, value, Icon }) => (
                    <div key={label} className={`rounded-2xl border ${theme.line} ${theme.soft} p-3 sm:p-4`}>
                      <div className="flex items-center gap-2 mb-1">
                        <Icon className={`w-3.5 h-3.5 ${theme.accentText}`} strokeWidth={1.75} />
                        <span className={`text-[11px] font-medium ${theme.subText}`}>{label}</span>
                      </div>
                      <p className={`text-xl sm:text-2xl font-bold tracking-tight ${theme.titleText}`}>{value}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h2 className={`text-sm font-semibold ${theme.titleText} mb-4`}>Akses cepat</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { id: 'channel', Icon: Megaphone, title: 'Channel', desc: 'Pengumuman guru', badge: unreadCount, action: () => { markAnnRead(); goto('channel'); } },
                    { id: 'tasks', Icon: ClipboardList, title: 'Tugas', desc: 'Soal dari guru', badge: myQuizzes.length, action: () => goto('tasks') },
                    { id: 'listening', Icon: Mic, title: 'Listen & Talk', desc: 'Dengar & bicara', action: () => goto('listening') },
                    { id: 'features', Icon: BookOpen, title: 'Fitur', desc: 'Modul & latihan', action: () => goto('features') },
                  ].map(({ id, Icon, title, desc, badge, action }) => (
                    <button key={id} onClick={action} className={`${theme.card} border p-4 rounded-2xl text-left flex flex-col gap-3`}>
                      <div className="flex items-start justify-between gap-2">
                        <IconTile Icon={Icon} />
                        {badge > 0 && <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${theme.btnPrimary}`}>{badge}</span>}
                      </div>
                      <div>
                        <h4 className={`font-semibold text-sm ${theme.titleText}`}>{title}</h4>
                        <p className={`text-[11px] ${theme.subText} mt-0.5`}>{desc}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {!isBN && (
                <div className={`p-4 rounded-2xl border text-sm flex gap-3 ${theme.warnBox} anim-fade-up`}>
                  <Info className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.6} />
                  <p>Kamu belajar secara mandiri dan belum terhubung dengan guru. Pengumuman serta soal umum tetap bisa kamu lihat.</p>
                </div>
              )}

              {isStudent && myAnnouncements.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className={`text-sm font-semibold ${theme.titleText} flex items-center gap-2`}><Megaphone className="w-4 h-4" strokeWidth={1.5} /> Pengumuman terbaru</h2>
                    <button onClick={() => { markAnnRead(); goto('channel'); }} className={`text-xs font-medium ${theme.accentText}`}>Lihat semua{unreadCount > 0 ? ` (${unreadCount} baru)` : ''}</button>
                  </div>
                  {myAnnouncements.slice(0, 2).map((a) => (
                    <div key={a.id} className={`${theme.cardStatic} border rounded-2xl p-5`}>
                      <h4 className={`text-sm font-semibold ${theme.titleText}`}>{a.title}</h4>
                      <p className={`text-sm ${theme.subText} mt-1 whitespace-pre-line line-clamp-3`}>{a.body}</p>
                      <span className={`text-xs ${theme.subText} mt-3 block`}>{a.author} · {a.ts ? fmtTime(a.ts) : a.time}</span>
                    </div>
                  ))}
                </div>
              )}

              {isStudent && myQuizzes.length > 0 && (
                <div className="space-y-3">
                  <h2 className={`text-sm font-semibold ${theme.titleText} flex items-center gap-2`}><ClipboardList className="w-4 h-4" strokeWidth={1.5} /> Soal dari guru</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {myQuizzes.map((quiz) => (
                      <div key={quiz.id} className={`${theme.card} border p-5 rounded-2xl flex items-center justify-between gap-3 transition`}>
                        <div className="flex items-center gap-3 min-w-0">
                          <IconTile Icon={ClipboardList} />
                          <div className="min-w-0">
                            <h4 className={`text-sm font-semibold ${theme.titleText} truncate`}>{quiz.title}</h4>
                            <p className={`text-xs ${theme.subText} mt-0.5`}>{quiz.questions?.length || 0} soal</p>
                          </div>
                        </div>
                        <button onClick={() => startCustomQuiz(quiz)} className={`px-4 py-2 ${theme.btnPrimary} rounded-full text-xs font-medium flex items-center gap-1.5 shrink-0 ${focusRing}`}>
                          <Play className="w-3 h-3 fill-current" /> Kerjakan
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className={`text-sm font-semibold ${theme.titleText}`}>Modul pelajaran</h2>
                  <span className={`text-xs ${theme.subText}`}>{totalCats + 2} modul</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 stagger">
                  <div onClick={() => { setScreen('jurusan_menu'); logActivity('Membuka menu Kosakata Jurusan SMK'); }} className={`${theme.card} border p-5 rounded-2xl cursor-pointer flex flex-col justify-between gap-5 group`}>
                    <div className="flex items-start justify-between">
                      <IconTile Icon={GraduationCap} />
                      <span className={`text-[11px] font-medium px-2.5 py-1 rounded-full ${theme.chip}`}>SMK</span>
                    </div>
                    <div>
                      <h4 className={`font-semibold ${theme.titleText} text-sm`}>Kosakata Jurusan SMK</h4>
                      <p className={`text-xs ${theme.subText} mt-1 leading-relaxed`}>{jurusanEntries.length} jurusan · DKV, RPL, TP, dan lainnya</p>
                    </div>
                    <div className={`flex items-center gap-1 text-xs font-semibold ${theme.accentText}`}>
                      <span>Pilih jurusan</span> <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" strokeWidth={1.75} />
                    </div>
                  </div>

                  <div onClick={() => { setScreen('numbers'); logActivity('Membuka modul Angka 1-100'); }} className={`${theme.card} border p-5 rounded-2xl cursor-pointer flex flex-col justify-between gap-5 group`}>
                    <IconTile Icon={Hash} />
                    <div>
                      <h4 className={`font-semibold ${theme.titleText} text-sm`}>Angka 1-100</h4>
                      <p className={`text-xs ${theme.subText} mt-1 leading-relaxed`}>Latihan angka bahasa Inggris</p>
                    </div>
                    <div className={`flex items-center gap-1 text-xs font-semibold ${theme.accentText}`}>
                      <span>Buka modul</span> <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" strokeWidth={1.75} />
                    </div>
                  </div>

                  {visibleCats.map(([key, cat]) => (
                    <div key={key} onClick={() => { setActiveCategoryKey(key); setScreen('category_detail'); logActivity(`Membuka kategori ${cat.name}`); }} className={`${theme.card} border p-5 rounded-2xl cursor-pointer flex flex-col justify-between gap-5 group`}>
                      <div className="flex items-start justify-between">
                        <IconTile Icon={categoryIconMap[key]} emoji={cat.emoji} />
                        <span className={`text-[11px] font-medium px-2.5 py-1 rounded-full ${theme.soft} ${theme.subText} border ${theme.line}`}>{(cat.words || []).length}</span>
                      </div>
                      <div>
                        <h4 className={`font-semibold ${theme.titleText} text-sm`}>{cat.name}</h4>
                        <p className={`text-xs ${theme.subText} mt-1`}>{(cat.words || []).length} kosakata</p>
                      </div>
                      <div className={`flex items-center gap-1 text-xs font-semibold ${theme.accentText}`}>
                        <span>Pelajari</span> <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" strokeWidth={1.75} />
                      </div>
                    </div>
                  ))}
                </div>
                {categoryEntries.length > 6 && (
                  <div className="mt-5 flex justify-center">
                    <button onClick={() => setShowAllCategories(v => !v)} className={`px-5 py-2.5 rounded-xl border text-sm font-medium transition ${theme.btnSecondary} ${focusRing}`}>
                      {showAllCategories ? 'Tampilkan lebih sedikit' : `Lihat semua kategori (${categoryEntries.length - 6} lagi)`}
                    </button>
                  </div>
                )}
              </div>
            </div>
            );
          })()}

          {/* ===== JURUSAN MENU ===== */}
          {screen === 'jurusan_menu' && !isStaff && (
            <div className="space-y-6">
              <div className={`${theme.cardStatic} p-6 border rounded-2xl flex items-center justify-between gap-4`}>
                <div className="flex items-center gap-4">
                  <IconTile Icon={GraduationCap} size="lg" />
                  <div>
                    <h2 className={`text-xl font-semibold tracking-tight ${theme.titleText}`}>Kosakata jurusan SMK</h2>
                    <p className={`text-sm ${theme.subText} mt-1`}>Pilih jurusan untuk mulai belajar kosakata kejuruan</p>
                  </div>
                </div>
                <button onClick={() => setScreen('home')} className={`px-4 py-2.5 rounded-full text-xs font-medium border ${theme.btnSecondary} ${focusRing}`}>Kembali</button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {Object.entries(categories).filter(([key]) => key.startsWith('jurusan_')).map(([key, subData]) => (
                  <div key={key} onClick={() => { setActiveCategoryKey(key); setScreen('category_detail'); logActivity(`Membuka Jurusan: ${subData.name}`); }} className={`${theme.card} border p-5 rounded-2xl cursor-pointer transition flex items-center justify-between group`}>
                    <div className="flex items-center gap-4">
                      <IconTile emoji={subData.emoji} />
                      <div>
                        <h4 className={`font-semibold ${theme.titleText} text-sm`}>{subData.name}</h4>
                        <p className={`text-xs ${theme.subText} mt-0.5`}>{(subData.words || []).length} kosakata</p>
                      </div>
                    </div>
                    <ChevronRight className={`w-5 h-5 ${theme.subText} group-hover:translate-x-1 transition-transform`} strokeWidth={1.5} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===== CATEGORY DETAIL ===== */}
          {screen === 'category_detail' && activeCategoryKey && !isStaff && (() => {
            const activeData = getActiveWordsAndDetails();
            return (
              <div className="space-y-6">
                <div className={`${theme.cardStatic} p-6 border rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                  <div className="flex items-center gap-4">
                    <IconTile Icon={activeData.Icon} emoji={activeData.emoji} size="lg" />
                    <div>
                      <h2 className={`text-xl font-semibold tracking-tight ${theme.titleText}`}>{activeData.name}</h2>
                      <p className={`text-sm ${theme.subText} mt-0.5`}>{activeData.words.length} kosakata</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setScreen(activeCategoryKey.startsWith('jurusan_') ? 'jurusan_menu' : 'home')} className={`px-4 py-3 border rounded-full text-xs font-medium ${theme.btnSecondary} ${focusRing}`}>Kembali</button>
                    <button onClick={() => startCategoryQuiz(activeCategoryKey)} className={`px-5 py-3 ${theme.btnPrimary} font-medium rounded-full text-xs flex items-center gap-2 transition ${focusRing}`}>
                      <Play className="w-3.5 h-3.5 fill-current" /> Mulai kuis
                    </button>
                  </div>
                </div>

                <form onSubmit={handleAddWord} className={`${theme.cardStatic} p-3 border rounded-2xl flex flex-col sm:flex-row gap-2.5`}>
                  <input type="text" placeholder="Inggris (contoh: design)" value={newEnWord} onChange={(e) => setNewEnWord(e.target.value)} className={`flex-1 px-4 py-2.5 border rounded-xl text-sm ${focusRing} ${theme.inputBg}`} />
                  <input type="text" placeholder="Indonesia (contoh: desain)" value={newIdWord} onChange={(e) => setNewIdWord(e.target.value)} className={`flex-1 px-4 py-2.5 border rounded-xl text-sm ${focusRing} ${theme.inputBg}`} />
                  <button type="submit" className={`px-4 py-2.5 ${theme.btnPrimary} font-medium rounded-xl text-xs flex items-center justify-center gap-1.5 ${focusRing}`}>
                    <Plus className="w-4 h-4" strokeWidth={1.75} /> Tambah kata
                  </button>
                </form>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 stagger">
                  {activeData.words.map(([en, id], idx) => (
                    <div key={idx} onClick={() => { speakWord(en); logActivity(`Mempelajari kata: '${en}'`); }} className={`${theme.card} border p-4 rounded-2xl flex flex-col justify-between cursor-pointer group`}>
                      <div>
                        <span className={`text-base font-semibold ${theme.titleText} capitalize block transition-colors group-hover:text-[var(--accent)]`}>{en}</span>
                        <p className={`text-xs ${theme.subText} mt-1 capitalize`}>{id}</p>
                      </div>
                      <div className={`flex justify-between items-center mt-4 pt-3 border-t ${theme.line}`} onClick={(e) => e.stopPropagation()}>
                        <button onClick={() => handleDeleteWord(idx)} className={`p-1.5 rounded-lg ${theme.subText} ${theme.hoverRow} transition`} title="Hapus"><Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} /></button>
                        <button onClick={() => speakWord(en)} className={`p-1.5 rounded-lg ${theme.accentText} ${theme.hoverRow} transition`} title="Putar suara"><Volume2 className="w-4 h-4" strokeWidth={1.6} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* ===== NUMBERS ===== */}
          {screen === 'numbers' && !isStaff && (
            <div className="space-y-6">
              <div className={`${theme.cardStatic} p-6 border rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                <div className="flex items-center gap-4">
                  <IconTile Icon={Hash} size="lg" />
                  <div>
                    <h2 className={`text-xl font-semibold tracking-tight ${theme.titleText}`}>Modul angka 1-100</h2>
                    <p className={`text-sm ${theme.subText} mt-0.5`}>Dengarkan pelafalan angka dalam bahasa Inggris</p>
                  </div>
                </div>
                <button onClick={startNumberQuiz} className={`px-5 py-3 ${theme.btnPrimary} font-medium rounded-full text-xs flex items-center gap-2 transition ${focusRing}`}>
                  <Play className="w-3.5 h-3.5 fill-current" /> Tes angka
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 max-h-[560px] overflow-y-auto pr-1 scrollbar-soft stagger">
                {Array.from({ length: 100 }, (_, i) => i + 1).map((n) => {
                  const w = numberToWords(n);
                  return (
                    <div key={n} onClick={() => speakWord(w)} className={`${theme.card} border p-4 rounded-2xl flex flex-col justify-between cursor-pointer group`}>
                      <span className={`text-2xl font-bold tracking-tight ${theme.titleText}`}>{n}</span>
                      <div className="flex justify-between items-end mt-3">
                        <span className={`text-xs font-medium ${theme.subText} capitalize`}>{w}</span>
                        <Volume2 className={`w-4 h-4 ${theme.subText} transition-colors group-hover:text-[var(--accent)]`} strokeWidth={1.6} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===== LISTENING & TALK ===== */}
          {screen === 'listening' && !isStaff && (
            <ListeningTalk onBack={() => setScreen('home')} isDarkMode={isDarkMode} categories={categories} />
          )}

          {/* ===== QUIZ ===== */}
          {screen === 'quiz' && !isStaff && (quizState.questions.length === 0 ? (
            <div className={`${theme.cardStatic} border rounded-3xl p-8 text-center space-y-4 ${theme.subText}`}>
              <p className="text-sm">Soal tidak tersedia.</p>
              <button onClick={() => setScreen(quizState.returnTo)} className={`px-6 py-3 ${theme.btnPrimary} rounded-xl text-sm font-semibold`}>Kembali</button>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto">
              {quizState.idx >= quizState.questions.length ? (
                <div className={`${theme.cardStatic} border rounded-[28px] p-8 sm:p-10 text-center space-y-6 anim-scale-in`}>
                  <div className="flex justify-center"><IconTile Icon={Trophy} size="lg" className="anim-float" /></div>
                  <div>
                    <p className={`text-xs font-semibold tracking-[0.16em] uppercase ${theme.accentText} mb-2`}>Hasil Kuis</p>
                    <h2 className={`text-xl font-bold tracking-tight ${theme.titleText}`}>{quizState.title} selesai</h2>
                  </div>
                  <div className={`inline-flex flex-col items-center justify-center px-8 py-6 rounded-3xl border ${theme.line} ${theme.soft}`}>
                    <div className={`text-6xl font-bold tracking-tight ${theme.accentText}`}>{quizState.questions.length ? Math.round((quizState.score / quizState.questions.length) * 100) : 0}%</div>
                    <p className={`text-sm ${theme.subText} mt-2`}><span className={`${theme.titleText} font-semibold`}>{quizState.score}</span> dari {quizState.questions.length} jawaban benar</p>
                  </div>
                  <button onClick={() => setScreen(quizState.returnTo)} className={`px-7 py-3.5 ${theme.btnPrimary} font-semibold rounded-xl text-sm ${focusRing}`}>Kembali ke {quizState.returnTo === 'tasks' ? 'tugas' : 'beranda'}</button>
                </div>
              ) : (
                <div className={`${theme.cardStatic} border rounded-3xl p-6 sm:p-8 space-y-6`}>
                  <div className="space-y-3">
                    <div className={`flex justify-between items-center text-xs font-medium ${theme.subText}`}>
                      <span>Soal {quizState.idx + 1} dari {quizState.questions.length}</span>
                      <span>Skor {quizState.score}</span>
                    </div>
                    <div className={`h-1.5 rounded-full overflow-hidden ${theme.track}`}>
                      <div className={`h-full rounded-full transition-all duration-300 ${theme.bar}`} style={{ width: `${((quizState.idx + (quizState.answered ? 1 : 0)) / quizState.questions.length) * 100}%` }} />
                    </div>
                  </div>
                  <div className="text-center py-6">
                    <h3 className={`text-3xl font-semibold tracking-tight ${theme.titleText} capitalize`}>{quizState.questions[quizState.idx].question}</h3>
                    <p className={`text-sm ${theme.subText} mt-2`}>Pilih jawaban yang benar</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {quizState.currentOptions.map((opt, i) => {
                      const correctAnswer = quizState.questions[quizState.idx].answer;
                      let btnStyle = theme.btnSecondary;
                      let Mark = null;
                      if (quizState.answered) {
                        if (opt === correctAnswer) { btnStyle = `${theme.btnPrimary} border-transparent font-semibold`; Mark = CheckCircle2; }
                        else if (opt === quizState.selectedOption) { btnStyle = theme.badBox; Mark = XCircle; }
                        else btnStyle = `${theme.btnSecondary} opacity-45`;
                      }
                      return (
                        <button key={i} onClick={() => handleAnswer(opt)} disabled={quizState.answered} className={`p-4 border rounded-xl text-sm font-medium transition flex items-center justify-center gap-2 capitalize ${btnStyle} ${focusRing}`}>
                          {Mark && <Mark className="w-4 h-4 shrink-0" strokeWidth={1.75} />} {opt}
                        </button>
                      );
                    })}
                  </div>
                  {quizState.answered && (() => {
                    const correctAnswer = quizState.questions[quizState.idx].answer;
                    const isCorrect = quizState.selectedOption === correctAnswer;
                    return (
                      <div className="space-y-4">
                        <div role="status" className={`flex items-start gap-2.5 p-3.5 rounded-2xl border text-sm ${isCorrect ? theme.chip : theme.badBox}`}>
                          {isCorrect
                            ? <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${theme.good}`} strokeWidth={1.9} />
                            : <XCircle className={`w-4 h-4 mt-0.5 shrink-0 ${theme.bad}`} strokeWidth={1.9} />}
                          <div>
                            <p className="font-semibold">{isCorrect ? 'Jawaban benar!' : 'Belum tepat.'}</p>
                            <p className={`text-xs mt-0.5 ${isCorrect ? theme.subText : ''}`}>
                              {isCorrect ? 'Lanjut ke soal berikutnya.' : <>Jawaban yang benar: <strong>{correctAnswer}</strong></>}
                            </p>
                          </div>
                        </div>
                        <div className="flex justify-end">
                          <button onClick={nextQuestion} className={`px-6 py-3 ${theme.btnPrimary} font-medium rounded-full text-sm flex items-center gap-2 ${focusRing}`}>
                            {quizState.idx + 1 >= quizState.questions.length ? 'Lihat hasil' : 'Soal berikutnya'} <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          ))}
        </main>

        {editingAccount && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={closeEditAccount}>
            <div className={`w-full max-w-md ${theme.cardStatic} border rounded-2xl p-5 space-y-4`} onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h3 className={`text-lg font-semibold ${theme.titleText}`}>Edit akun</h3>
                <button onClick={closeEditAccount} className={`p-2 rounded-lg ${theme.btnSecondary}`} aria-label="Tutup"><X className="w-4 h-4" strokeWidth={1.75} /></button>
              </div>
              {editAccountErr && <div className={`p-3 rounded-xl border text-xs font-medium ${theme.badBox}`}>{editAccountErr}</div>}
              <form onSubmit={saveEditAccount} className="space-y-3">
                <div>
                  <label className={`block text-xs font-medium ${theme.subText} mb-1.5`}>Foto profil (opsional)</label>
                  <div className="flex items-center gap-3">
                    {editAccountForm.avatar ? (
                      <img src={editAccountForm.avatar} alt="avatar" className="w-14 h-14 rounded-full object-cover border" />
                    ) : (
                      <div className={`w-14 h-14 rounded-full flex items-center justify-center font-bold ${theme.chip}`}>{(editAccountForm.name || '?').charAt(0).toUpperCase()}</div>
                    )}
                    <div className="flex flex-col gap-1.5">
                      <label className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${theme.btnSecondary}`}>
                        Pilih foto
                        <input type="file" accept="image/*" className="hidden" onChange={handleAvatarFile} />
                      </label>
                      {editAccountForm.avatar && (
                        <button type="button" onClick={() => setEditAccountForm(prev => ({ ...prev, avatar: null }))} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${theme.btnSecondary}`}>Hapus foto</button>
                      )}
                    </div>
                  </div>
                </div>
                <div>
                  <label className={`block text-xs font-medium ${theme.subText} mb-1.5`}>Nama lengkap</label>
                  <input type="text" value={editAccountForm.name} onChange={(e) => setEditAccountForm(prev => ({ ...prev, name: e.target.value }))} className={fieldCls} placeholder="Nama" />
                </div>
                <div>
                  <label className={`block text-xs font-medium ${theme.subText} mb-1.5`}>Username</label>
                  <input type="text" value={editAccountForm.username} onChange={(e) => setEditAccountForm(prev => ({ ...prev, username: e.target.value }))} className={fieldCls} placeholder="Username" />
                </div>
                <div>
                  <label className={`block text-xs font-medium ${theme.subText} mb-1.5`}>Password baru (kosongkan jika tidak diubah)</label>
                  <input type="password" value={editAccountForm.password} onChange={(e) => setEditAccountForm(prev => ({ ...prev, password: e.target.value }))} className={fieldCls} placeholder="Password baru" />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={closeEditAccount} className={`px-4 py-2 rounded-xl text-sm font-medium border ${theme.btnSecondary}`}>Batal</button>
                  <button type="submit" disabled={editAccountBusy} className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 ${theme.btnPrimary} disabled:opacity-60`}>
                    {editAccountBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Simpan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      <InstallApkEdgeButton side={INSTALL_BUTTON_SIDE} theme={theme} />

      <ChatAssistant key={user?.id || 'anon'} isOpen={isChatOpen} onClose={closeChat} user={user?.name || 'Siswa'} isDarkMode={isDarkMode} jwt={session?.jwt} categories={categories} />

      <BottomNav items={mobileNavItems} onNavigate={handleMobileNav} theme={theme} />
    </div>
  );
}
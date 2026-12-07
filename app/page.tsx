"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Page = "home" | "dashboard" | "surveys" | "create" | "admin" | "respond" | "results" | "profile" | "settings" | "login";
type SurveyQuestion = { prompt: string; type: string };
type SurveyAnswer = string | string[];
type SurveyResponse = { id: string; submittedAt: string; answers: SurveyAnswer[] };
type Survey = { id: string; title: string; description: string; responses: number; status: "Aktif" | "Draft" | "Ditutup"; questions?: SurveyQuestion[]; submissions?: SurveyResponse[] };
type AuthMode = "login" | "signup" | "recovery";

function authErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 0;
  if (message.includes("invalid login credentials")) return "Email atau kata sandi tidak cocok. Periksa kembali lalu coba lagi.";
  if (message.includes("email not confirmed")) return "Konfirmasi emailmu terlebih dahulu sebelum masuk.";
  if (message.includes("user already registered")) return "Email ini sudah terdaftar. Coba masuk ke akunmu.";
  if (message.includes("password") && message.includes("least")) return "Kata sandi belum memenuhi panjang minimum.";
  if (message.includes("rate limit") || status === 429) return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  if (message.includes("failed to fetch") || message.includes("fetch failed") || message.includes("networkerror") || message.includes("load failed")) return "Layanan login tidak dapat dijangkau. Periksa koneksi internet dan URL Supabase di konfigurasi aplikasi.";
  if (message.includes("invalid api key") || message.includes("api key is invalid") || status === 401) return "Konfigurasi kunci Supabase tidak valid. Periksa publishable/anon key di .env.local.";
  if (status >= 500) return "Layanan login sedang bermasalah. Coba lagi beberapa saat.";
  return "Login gagal diproses. Periksa kembali data akun dan konfigurasi Supabase.";
}
const initialSurveys: Survey[] = [];
const validPages: Page[] = ["home", "dashboard", "surveys", "create", "admin", "respond", "results", "profile", "settings", "login"];
const navItems: { id: Page; label: string; icon: "home" | "dashboard" | "surveys" | "create" | "people" | "respond" }[] = [
  { id: "home", label: "Beranda", icon: "home" },
  { id: "dashboard", label: "Ringkasan", icon: "dashboard" },
  { id: "surveys", label: "Survei saya", icon: "surveys" },
  { id: "create", label: "Buat survei", icon: "create" },
  { id: "admin", label: "Akun pembuat", icon: "people" },
  { id: "respond", label: "Isi survei", icon: "respond" },
];

function AppIcon({ name, className = "" }: { name: "home" | "dashboard" | "surveys" | "create" | "people" | "respond"; className?: string }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9M9 20v-7h6v7"/></>,
    dashboard: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    surveys: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></>,
    create: <><path d="M12 5v14M5 12h14"/></>,
    people: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5.5a3 3 0 0 1 0 5.8M18 14a5 5 0 0 1 3 4.6v1"/></>,
    respond: <><path d="M4 5h16M4 12h16M4 19h16"/><circle cx="8" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="10" cy="19" r="1"/></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>{paths[name]}</svg>;
}

function Button({ children, onClick, secondary = false, type = "button" }: { children: React.ReactNode; onClick?: () => void; secondary?: boolean; type?: "button" | "submit" }) {
  return <button type={type} onClick={onClick} className={`rounded-lg px-4 py-2.5 text-xs font-bold transition ${secondary ? "border border-line bg-white text-ink hover:bg-slate-50" : "bg-blue text-white shadow-sm shadow-blue/20 hover:bg-[#3d51d4]"}`}>{children}</button>;
}
function Badge({ status }: { status: Survey["status"] }) {
  const styles = status === "Aktif" ? "bg-[#e8f7f2] text-[#21977e]" : status === "Draft" ? "bg-[#fff3df] text-[#bf7a15]" : "bg-[#eef1f5] text-[#718096]";
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${styles}`}>{status}</span>;
}
function PageHead({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return <div className="mb-6 flex items-start justify-between gap-4"><div><h1 className="text-2xl font-extrabold tracking-tight text-ink">{title}</h1><p className="mt-1 text-[13px] text-muted">{subtitle}</p></div>{action}</div>;
}
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-white p-5 shadow-[0_8px_24px_rgba(30,45,82,.045)] ${className}`}>{children}</section>;
}

export default function Home() {
  const [page, setPage] = useState<Page>("home");
  const [surveys, setSurveys] = useState(initialSurveys);
  const [respondSurveyId, setRespondSurveyId] = useState<string | null>(null);
  const [storageReady, setStorageReady] = useState(false);
  const [draftTitle, setDraftTitle] = useState("Evaluasi Perkuliahan RPL");
  const [draftDescription, setDraftDescription] = useState("Bantu kami mengevaluasi perkuliahan semester ini.");
  const [draftQuestions, setDraftQuestions] = useState<SurveyQuestion[]>([{ prompt: "Seberapa sering kamu hadir di kelas?", type: "Pilihan ganda" }, { prompt: "Nilai kejelasan penyampaian dosen", type: "Skala 1–5" }]);
  const [editingSurveyId, setEditingSurveyId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<Survey["status"] | "Semua status">("Semua status");
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [profile, setProfile] = useState({ name: "Pengguna", username: "", email: "", phone: "", institution: "", role: "Pembuat survei" });
  const [signupName, setSignupName] = useState("");
  const [signupUsername, setSignupUsername] = useState("");
  const [signupPhone, setSignupPhone] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [authChecked, setAuthChecked] = useState(!supabase);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authCheckError, setAuthCheckError] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const writePageToHistory = (nextPage: Page, replace = false) => {
    const method = replace ? "replaceState" : "pushState";
    window.history[method]({ page: nextPage }, "", window.location.pathname + window.location.search + "#" + nextPage);
    setPage(nextPage);
  };
  useEffect(() => {
    const syncPageFromHistory = () => {
      const hashPage = window.location.hash.slice(1) as Page;
      if (validPages.includes(hashPage)) setPage(hashPage);
    };
    const initialSync = window.setTimeout(() => {
      if (window.location.hash) syncPageFromHistory();
      else window.history.replaceState({ page: "home" }, "", window.location.pathname + window.location.search + "#home");
    }, 0);
    window.addEventListener("popstate", syncPageFromHistory);
    return () => { window.clearTimeout(initialSync); window.removeEventListener("popstate", syncPageFromHistory); };
  }, []);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const timeout = window.setTimeout(() => {
      if (active) { setAuthCheckError(true); setAuthChecked(true); }
    }, 10000);
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      window.clearTimeout(timeout);
      if (error) { setAuthCheckError(true); setAuthChecked(true); return; }
      setAuthCheckError(false);
      const user = data.session?.user;
      setIsAuthenticated(Boolean(user));
      setIsAdmin(user?.app_metadata?.role === "admin");
      setUserId(user?.id ?? null);
      if (user?.email) setProfile((current) => ({ ...current, email: user.email!, name: String(user.user_metadata?.full_name || user.user_metadata?.username || user.email!.split("@")[0]), username: String(user.user_metadata?.username || current.username), phone: String(user.user_metadata?.phone || current.phone) }));
      setAuthChecked(true);
    }).catch(() => { if (active) { window.clearTimeout(timeout); setAuthCheckError(true); setAuthChecked(true); } });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setAuthMode("recovery");
        setMessage("Buat kata sandi baru untuk akunmu.");
      }
      setIsAuthenticated(Boolean(session));
      setIsAdmin(session?.user.app_metadata?.role === "admin");
      setStorageReady(false);
      setUserId(session?.user.id ?? null);
      if (session?.user.email) setProfile((current) => ({ ...current, email: session.user.email!, name: String(session.user.user_metadata?.full_name || session.user.user_metadata?.username || session.user.email!.split("@")[0]), username: String(session.user.user_metadata?.username || current.username), phone: String(session.user.user_metadata?.phone || current.phone) }));
    });
    return () => { active = false; window.clearTimeout(timeout); subscription.unsubscribe(); };
  }, []);

  const retrySessionCheck = async () => {
    setAuthCheckError(false); setAuthChecked(false);
    if (!supabase) { setAuthChecked(true); return; }
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      setIsAuthenticated(Boolean(data.session));
      const user = data.session?.user;
      setIsAdmin(user?.app_metadata?.role === "admin");
      setStorageReady(false);
      setUserId(user?.id ?? null);
      if (user?.email) setProfile((current) => ({ ...current, email: user.email!, name: String(user.user_metadata?.full_name || user.user_metadata?.username || user.email!.split("@")[0]), username: String(user.user_metadata?.username || current.username), phone: String(user.user_metadata?.phone || current.phone) }));
      setAuthChecked(true);
    } catch { setAuthCheckError(true); setAuthChecked(true); }
  };

  const handlePasswordReset = async () => {
    setMessage("");
    if (!supabase) { setMessage("Konfigurasi Supabase belum terisi di .env.local."); return; }
    if (!loginEmail.trim()) { setMessage("Masukkan email akunmu terlebih dahulu."); return; }
    setAuthLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(loginEmail, { redirectTo: window.location.origin });
      setMessage(error ? "Email reset belum bisa dikirim. Periksa alamat email dan coba lagi." : "Tautan untuk mengatur ulang kata sandi sudah dikirim ke emailmu.");
    } catch { setMessage("Email reset belum bisa dikirim. Periksa koneksi lalu coba lagi."); }
    finally { setAuthLoading(false); }
  };

  const handleAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setMessage("");
    if (!supabase) { setMessage("Konfigurasi Supabase belum terisi di .env.local."); return; }
    setAuthLoading(true);
    try {
      if (authMode === "recovery") {
        const { error } = await supabase.auth.updateUser({ password: loginPassword });
        if (error) throw error;
        setLoginPassword("");
        setAuthMode("login");
        setMessage("Kata sandi berhasil diperbarui. Silakan masuk kembali.");
      } else if (authMode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password: loginPassword });
        if (error) throw error;
        writePageToHistory("home");
      } else {
        const { data, error } = await supabase.auth.signUp({ email: loginEmail, password: loginPassword, options: { emailRedirectTo: window.location.origin, data: { full_name: signupName, username: signupUsername, phone: signupPhone } } });
        if (error) throw error;
        if (data.session) writePageToHistory("home");
        else setMessage("Akun dibuat. Buka emailmu untuk konfirmasi, lalu masuk.");
      }
    } catch (error) { setMessage(authErrorMessage(error)); }
    finally { setAuthLoading(false); }
  };

  useEffect(() => {
    if (!authChecked || !isAuthenticated || !userId) return;
    const client = supabase;
    if (!client) return;
    let cancelled = false;
    const loadSurveys = async () => {
      try {
        const { data, error } = await client.from("surveys").select("id,title,description,questions,status,owner_id,created_at,updated_at").eq("owner_id", userId).order("created_at", { ascending: false });
        if (error) throw error;
        let rows = data || [];
        const importKey = "ruangSurvei:" + userId + ":supabaseImported";
        if (rows.length === 0 && localStorage.getItem(importKey) !== "1") {
          const localData = localStorage.getItem("ruangSurvei:" + userId + ":surveys");
          if (localData) {
            const oldSurveys = JSON.parse(localData) as Survey[];
            if (oldSurveys.length) {
              const { error: importError } = await client.from("surveys").upsert(oldSurveys.map((survey) => ({ id: survey.id, owner_id: userId, title: survey.title, description: survey.description || "", questions: survey.questions || [], status: survey.status, updated_at: new Date().toISOString() })), { onConflict: "id" });
              if (importError) throw importError;
              for (const survey of oldSurveys) {
                if (survey.submissions?.length) {
                  const { error: responseImportError } = await client.from("survey_responses").insert(survey.submissions.map((response) => ({ survey_id: survey.id, answers: response.answers, submitted_at: response.submittedAt })));
                  if (responseImportError) throw responseImportError;
                }
              }
              const { data: imported, error: importedError } = await client.from("surveys").select("id,title,description,questions,status,owner_id,created_at,updated_at").eq("owner_id", userId).order("created_at", { ascending: false });
              if (importedError) throw importedError;
              rows = imported || [];
            }
          }
          localStorage.setItem(importKey, "1");
        }
        const ids = rows.map((survey) => survey.id);
        let responseRows: { id: string; survey_id: string; answers: SurveyAnswer[]; submitted_at: string }[] = [];
        if (ids.length) {
          const { data: responses, error: responsesError } = await client.from("survey_responses").select("id,survey_id,answers,submitted_at").in("survey_id", ids);
          if (responsesError) throw responsesError;
          responseRows = (responses || []) as typeof responseRows;
        }
        if (cancelled) return;
        setSurveys(rows.map((row) => {
          const submissions = responseRows.filter((response) => response.survey_id === row.id).map((response) => ({ id: response.id, submittedAt: response.submitted_at, answers: response.answers }));
          return { ...row, questions: row.questions || [], submissions, responses: submissions.length } as Survey;
        }));
        const savedDraft = localStorage.getItem("ruangSurvei:" + userId + ":draft");
        if (savedDraft) {
          const draft = JSON.parse(savedDraft) as { surveyId?: string; title?: string; description?: string; questions?: SurveyQuestion[] };
          if (draft.surveyId) setEditingSurveyId(draft.surveyId);
          if (draft.title) setDraftTitle(draft.title);
          if (draft.description) setDraftDescription(draft.description);
          if (draft.questions?.length) setDraftQuestions(draft.questions);
        }
      } catch (error) {
        if (!cancelled) setMessage(error instanceof Error && error.message.includes("relation") ? "Tabel Supabase belum disiapkan. Jalankan migration supabase/migrations/20261207000100_ruang_surveys.sql terlebih dahulu." : "Data belum dapat dimuat dari Supabase. Periksa tabel dan kebijakan RLS.");
      } finally {
        if (!cancelled) setStorageReady(true);
      }
    };
    void loadSurveys();
    return () => { cancelled = true; };
  }, [authChecked, isAuthenticated, userId]);
  useEffect(() => { if (storageReady && userId && !supabase) try { localStorage.setItem(`ruangSurvei:${userId}:surveys`, JSON.stringify(surveys)); } catch {} }, [surveys, storageReady, userId]);
  useEffect(() => { if (storageReady && userId) try { localStorage.setItem(`ruangSurvei:${userId}:draft`, JSON.stringify({ surveyId: editingSurveyId, title: draftTitle, description: draftDescription, questions: draftQuestions })); } catch {} }, [draftTitle, draftDescription, draftQuestions, editingSurveyId, storageReady, userId]);

  const saveDraft = async () => {
    if (!draftTitle.trim()) { setMessage("Isi judul survei terlebih dahulu."); return; }
    const legacyDraft = !editingSurveyId ? surveys.find((survey) => survey.status === "Draft" && survey.title === draftTitle.trim()) : undefined;
    const draft: Survey = { id: editingSurveyId || legacyDraft?.id || crypto.randomUUID(), title: draftTitle.trim(), description: draftDescription.trim() || "Draft survei", responses: surveys.find((survey) => survey.id === editingSurveyId)?.responses ?? 0, status: surveys.find((survey) => survey.id === (editingSurveyId || legacyDraft?.id))?.status ?? "Draft", questions: draftQuestions };
    if (supabase && userId) { const { error } = await supabase.from("surveys").upsert({ id: draft.id, owner_id: userId, title: draft.title, description: draft.description, questions: draft.questions, status: draft.status, updated_at: new Date().toISOString() }, { onConflict: "id" }); if (error) { setMessage("Draft belum tersimpan ke Supabase. Pastikan migration database sudah dijalankan."); return; } }
    setEditingSurveyId(draft.id);
    setSurveys((current) => {
      const existing = current.findIndex((survey) => survey.id === draft.id);
      if (existing < 0) return [...current, draft];
      return current.map((survey, index) => index === existing ? draft : survey);
    });
    setMessage(supabase ? "Perubahan tersimpan di Supabase." : "Draft tersimpan di browser ini.");
  };

  const publishSurvey = async () => {
    if (!draftTitle.trim()) { setMessage("Isi judul survei terlebih dahulu."); return; }
    const questions = draftQuestions.map((question) => ({ ...question, prompt: question.prompt.trim() })).filter((question) => question.prompt);
    if (!questions.length) { setMessage("Tambahkan minimal satu pertanyaan sebelum menerbitkan."); return; }
    const id = editingSurveyId || crypto.randomUUID();
    const existing = surveys.find((survey) => survey.id === id);
    const published: Survey = { id, title: draftTitle.trim(), description: draftDescription.trim(), questions, status: "Aktif", submissions: existing?.submissions || [], responses: existing?.submissions?.length ?? existing?.responses ?? 0 };
    if (supabase && userId) { const { error } = await supabase.from("surveys").upsert({ id, owner_id: userId, title: published.title, description: published.description, questions: published.questions, status: published.status, updated_at: new Date().toISOString() }, { onConflict: "id" }); if (error) { setMessage("Survei belum dapat diterbitkan ke Supabase. Periksa migration dan kebijakan RLS."); return; } }
    setEditingSurveyId(id);
    setSurveys((current) => current.some((survey) => survey.id === id) ? current.map((survey) => survey.id === id ? published : survey) : [...current, published]);
    setRespondSurveyId(id);
    setMessage(supabase ? "Survei diterbitkan dan tersimpan di Supabase." : "Survei diterbitkan untuk demo lokal.");
    writePageToHistory("surveys");
  };

  const toggleSurveyStatus = async (survey: Survey) => {
    const status = survey.status === "Aktif" ? "Ditutup" : "Aktif";
    if (supabase && userId) { const { error } = await supabase.from("surveys").update({ status, updated_at: new Date().toISOString() }).eq("id", survey.id).eq("owner_id", userId); if (error) { setMessage("Status survei belum tersimpan ke Supabase."); return; } }
    setSurveys((current) => current.map((item) => item.id === survey.id ? { ...item, status } : item));
    setMessage(status === "Aktif" ? "Survei dibuka kembali." : "Survei ditutup.");
  };

  const filteredSurveys = useMemo(() => surveys.filter((survey) => survey.title.toLowerCase().includes(query.toLowerCase()) && (statusFilter === "Semua status" || survey.status === statusFilter)), [surveys, query, statusFilter]);
  const initials = profile.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  const go = (nextPage: Page, keepRespondentSelection = false) => { if (nextPage === "respond" && !keepRespondentSelection) setRespondSurveyId(null); writePageToHistory(nextPage); setMenuOpen(false); setMobileNavOpen(false); setMessage(""); };
  const startNewSurvey = () => { setEditingSurveyId(null); setDraftTitle(""); setDraftDescription(""); setDraftQuestions([{ prompt: "", type: "Pilihan ganda" }]); go("create"); };
  const editSurvey = (survey: Survey) => { setEditingSurveyId(survey.id); setDraftTitle(survey.title); setDraftDescription(survey.description); setDraftQuestions(survey.questions?.length ? survey.questions : [{ prompt: "", type: "Pilihan ganda" }]); go("create"); };
  const openRespondent = (survey: Survey) => { setRespondSurveyId(survey.id); go("respond", true); };
  const deleteSurvey = async (survey: Survey) => { if (!window.confirm(`Hapus survei “${survey.title}”? Tindakan ini tidak bisa dibatalkan.`)) return; if (supabase && userId) { const { error } = await supabase.from("surveys").delete().eq("id", survey.id).eq("owner_id", userId); if (error) { setMessage("Survei belum dapat dihapus dari Supabase."); return; } } setSurveys((current) => current.filter((item) => item.id !== survey.id)); setMessage(`Survei “${survey.title}” berhasil dihapus.`); };

  const copyPublicLink = async (survey: Survey, results = false) => {
    const link = window.location.origin + `/s/${survey.id}${results ? "/hasil" : ""}`;
    try { await navigator.clipboard.writeText(link); setMessage(results ? "Tautan ringkasan publik disalin." : "Tautan survei disalin."); }
    catch { window.prompt("Salin tautan ini:", link); }
  };
  function home() {
    const responseTotal = surveys.reduce((total, survey) => total + survey.responses, 0);
    const activeTotal = surveys.filter((survey) => survey.status === "Aktif").length;
    const quickLinks = [
      { icon: "✳", title: "Buat survei", description: "Rancang pertanyaan untuk kebutuhan tugas, riset, atau organisasi.", action: startNewSurvey, tone: "bg-[#eef0ff] text-blue", eyebrow: "UNTUK PEMBUAT" },
      { icon: "↗", title: "Isi survei", description: "Bantu penelitian dengan membagikan pendapatmu sebagai responden.", action: () => go("respond"), tone: "bg-[#e9f8f4] text-[#16866f]", eyebrow: "UNTUK RESPONDEN" },
      { icon: "▤", title: "Kelola survei", description: "Lanjutkan draft, ubah pertanyaan, dan pantau respons yang masuk.", action: () => go("surveys"), tone: "bg-[#fff4e7] text-[#c47a19]", eyebrow: "WORKSPACE" },
    ];
    return <div className="space-y-8 pb-8">
      <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-[#253c9c] via-[#4054cc] to-[#6979ef] px-6 py-9 text-white shadow-[0_20px_60px_rgba(45,62,157,.2)] sm:px-10 sm:py-12 lg:grid lg:min-h-[380px] lg:grid-cols-[1.1fr_.9fr] lg:items-center lg:gap-8 lg:px-14">
        <div className="pointer-events-none absolute -right-20 -top-28 -z-10 h-80 w-80 rounded-full bg-white/10 blur-2xl"/><div className="pointer-events-none absolute -bottom-40 right-[28%] -z-10 h-72 w-72 rounded-full bg-indigo-200/20 blur-3xl"/>
        <div className="relative z-10"><span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold tracking-wide text-indigo-100"><span className="h-2 w-2 rounded-full bg-emerald-300"/> RUANGSURVEI · WORKSPACE</span><h1 className="mt-5 max-w-xl text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl">Dengar lebih banyak.<br/><span className="text-indigo-200">Pahami lebih baik.</span></h1><p className="mt-4 max-w-lg text-sm leading-7 text-indigo-100 sm:text-base">Selamat datang, {profile.name.split(" ")[0]}. Buat survei yang mudah diisi dan ubah jawaban menjadi langkah nyata.</p><div className="mt-6 flex flex-wrap gap-3"><button onClick={startNewSurvey} className="rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-blue shadow-lg transition hover:-translate-y-0.5 hover:bg-indigo-50">＋ Buat survei sekarang</button><button onClick={() => go("surveys")} className="rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/20">Jelajahi survei →</button></div><div className="mt-6 flex items-center gap-2 text-xs text-indigo-100"><span className="grid h-6 w-6 place-items-center rounded-full bg-white/15 text-emerald-200">✓</span> Simpan draft, lanjutkan kapan saja</div></div>
        <div className="relative mx-auto mt-9 w-full max-w-[380px] lg:mt-0"><div className="absolute -left-5 top-10 h-24 w-24 rounded-full bg-indigo-200/40 blur-xl"/><div className="relative rounded-2xl border border-white/80 bg-white p-5 text-ink shadow-[0_24px_70px_rgba(20,30,90,.22)] sm:p-6"><div className="flex items-start justify-between"><div><span className="text-xs font-semibold text-muted">RINGKASAN SURVEI</span><h2 className="mt-1 text-lg font-extrabold text-ink">Semua respons di satu tempat</h2></div><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#eef0ff] text-xl text-blue">↗</span></div><div aria-hidden="true" className="mt-6 flex h-32 items-end gap-2 rounded-xl bg-[#f7f8ff] px-4 pb-3 pt-4">{[36,54,45,72,58,88,67,96,73,84,61,100].map((height, index) => <span key={index} className="flex-1 rounded-t-md bg-gradient-to-t from-blue to-[#8b9aff] opacity-90" style={{ height: `${height}%` }}/>)}</div><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl bg-[#f7f8fc] p-3"><span className="text-xs text-muted">Survei aktif</span><b className="mt-1 block text-2xl text-ink">{activeTotal}</b></div><div className="rounded-xl bg-[#f7f8fc] p-3"><span className="text-xs text-muted">Total respons</span><b className="mt-1 block text-2xl text-ink">{responseTotal}</b></div></div></div><div className="absolute -bottom-4 -right-3 rounded-xl border border-white bg-white px-4 py-3 shadow-lg sm:-right-6"><span className="flex items-center gap-2 text-xs font-bold text-ink"><span className="grid h-7 w-7 place-items-center rounded-lg bg-[#e9f8f4] text-green">✓</span> Mulai dengan mudah</span></div></div>
      </section>
      <section><div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><span className="text-xs font-bold uppercase tracking-[.16em] text-blue">RUANGSURVEI UNTUKMU</span><h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Kamu lagi butuh apa?</h2><p className="mt-2 text-sm text-muted">Pilih cara yang paling sesuai dengan tujuanmu.</p></div><button onClick={() => go("dashboard")} className="text-sm font-bold text-blue hover:underline">Buka ringkasan →</button></div><div className="grid gap-4 md:grid-cols-3">{quickLinks.map((item) => <button key={item.title} onClick={item.action} className="group rounded-2xl border border-line bg-white p-5 text-left shadow-[0_8px_24px_rgba(30,45,82,.04)] transition duration-200 hover:-translate-y-1 hover:border-blue/25 hover:shadow-[0_16px_36px_rgba(30,45,82,.1)] sm:p-6"><span className="flex items-center justify-between"><span className={`grid h-12 w-12 place-items-center rounded-2xl text-xl font-bold ${item.tone}`}>{item.icon}</span><span className="text-[10px] font-extrabold tracking-[.14em] text-slate-400">{item.eyebrow}</span></span><span className="mt-5 flex items-center justify-between text-base font-extrabold text-ink">{item.title}<span className="text-blue transition-transform group-hover:translate-x-1">→</span></span><span className="mt-2 block text-sm leading-6 text-muted">{item.description}</span></button>)}</div></section>
      <section className="grid gap-4 sm:grid-cols-3"><div className="rounded-2xl border border-line bg-white p-5"><span className="text-sm text-muted">Semua survei</span><strong className="mt-2 block text-3xl font-extrabold text-ink">{surveys.length}</strong><span className="mt-1 block text-xs text-muted">Draft dan survei yang sudah dibuat</span></div><div className="rounded-2xl border border-line bg-white p-5"><span className="text-sm text-muted">Survei aktif</span><strong className="mt-2 block text-3xl font-extrabold text-ink">{activeTotal}</strong><span className="mt-1 block text-xs text-muted">Siap menerima respons</span></div><div className="rounded-2xl border border-line bg-white p-5"><span className="text-sm text-muted">Total respons</span><strong className="mt-2 block text-3xl font-extrabold text-ink">{responseTotal}</strong><span className="mt-1 block text-xs text-muted">Dari seluruh surveimu</span></div></section>
      <section className="rounded-[28px] bg-white px-6 py-8 shadow-[0_8px_30px_rgba(30,45,82,.04)] sm:px-10 sm:py-10"><div className="mx-auto max-w-2xl text-center"><span className="text-xs font-bold uppercase tracking-[.18em] text-blue">SINGKAT DAN MUDAH</span><h2 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Dari ide sampai jadi insight</h2><p className="mt-3 text-sm leading-6 text-muted">Semua yang kamu perlukan untuk mulai memahami pendapat responden.</p></div><div className="mt-8 grid gap-4 md:grid-cols-3">{[{ number: "01", title: "Tentukan tujuan", copy: "Pilih topik dan susun pertanyaan yang ingin kamu jawab.", icon: "✳" }, { number: "02", title: "Bagikan survei", copy: "Ajak responden berpartisipasi melalui tautan surveimu.", icon: "↗" }, { number: "03", title: "Pelajari hasilnya", copy: "Kumpulkan masukan dan gunakan untuk langkah berikutnya.", icon: "▥" }].map((step) => <article key={step.number} className="rounded-2xl border border-line bg-[#fafbff] p-5"><div className="flex items-center justify-between"><span className="grid h-11 w-11 place-items-center rounded-xl bg-[#eef0ff] text-lg text-blue">{step.icon}</span><span className="text-sm font-extrabold tracking-widest text-[#b5bee9]">{step.number}</span></div><h3 className="mt-5 text-base font-extrabold text-ink">{step.title}</h3><p className="mt-2 text-sm leading-6 text-muted">{step.copy}</p></article>)}</div></section>
      <section className="grid items-center gap-6 overflow-hidden rounded-[28px] bg-[#eaf8f5] p-6 sm:p-9 lg:grid-cols-[.9fr_1.1fr]"><div><span className="text-xs font-bold uppercase tracking-[.16em] text-[#16866f]">DIBUAT UNTUKMU</span><h2 className="mt-2 text-2xl font-extrabold leading-tight text-ink sm:text-3xl">Pertanyaan yang tepat bisa membuka banyak cerita.</h2><p className="mt-3 text-sm leading-6 text-slate-600">Mulai dari survei sederhana, dengarkan respondenmu, lalu buat keputusan berdasarkan masukan yang terkumpul.</p><button onClick={startNewSurvey} className="mt-5 rounded-xl bg-[#16866f] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#11745f]">Mulai susun pertanyaan →</button></div><div className="grid gap-3 sm:grid-cols-2">{[{ icon: "⌁", title: "Pertanyaan fleksibel", copy: "Pilihan ganda, skala, atau jawaban singkat." }, { icon: "◷", title: "Bisa dilanjut nanti", copy: "Simpan draft dan lanjutkan kapan saja." }, { icon: "◎", title: "Tampilan nyaman", copy: "Formulir ringkas yang enak diisi." }, { icon: "▥", title: "Pantau respons", copy: "Lihat jumlah jawaban dari dashboard." }].map((feature) => <div key={feature.title} className="rounded-2xl border border-white/80 bg-white/80 p-4"><span className="text-xl font-bold text-[#16866f]">{feature.icon}</span><h3 className="mt-3 text-sm font-extrabold text-ink">{feature.title}</h3><p className="mt-1 text-xs leading-5 text-muted">{feature.copy}</p></div>)}</div></section>
      <section className="flex flex-col gap-4 rounded-2xl bg-blue-dark px-6 py-6 text-white sm:flex-row sm:items-center sm:justify-between sm:px-8"><div><h2 className="text-lg font-extrabold">Punya ide untuk survei berikutnya?</h2><p className="mt-1 text-sm text-indigo-100">Mulai dari pertanyaan sederhana. Kamu bisa menyimpan draft dan melanjutkannya nanti.</p></div><Button onClick={startNewSurvey}>Mulai membuat →</Button></section>
    </div>;
  }

  const stats = (items: { label: string; value: string; note?: string; icon: string }[]) => <div className="mb-5 grid gap-4 sm:grid-cols-3">{items.map((item) => <Card className="relative p-5" key={item.label}><span className="text-xs text-muted">{item.label}</span><span className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full bg-[#eef0ff] text-blue">{item.icon}</span><div className="mt-2 text-3xl font-extrabold tracking-tight">{item.value}<small className="ml-2 text-xs font-bold text-green">{item.note}</small></div></Card>)}</div>;

  function dashboard() {
    const totalResponses = surveys.reduce((sum, survey) => sum + survey.responses, 0);
    const averageResponses = surveys.length ? Math.round(totalResponses / surveys.length) : 0;
    const activeCount = surveys.filter((survey) => survey.status === "Aktif").length;
    const statusCounts = (["Aktif", "Draft", "Ditutup"] as const).map((status) => ({ status, count: surveys.filter((survey) => survey.status === status).length }));
    return <><PageHead title={`Selamat pagi, ${profile.name}`} subtitle="Kelola survei dan pantau respons dalam satu tempat." action={<Button onClick={startNewSurvey}>＋ Buat survei</Button>} />{stats([{ label: "Total survei", value: String(surveys.length), note: `${activeCount} aktif`, icon: "▣" }, { label: "Total respons", value: new Intl.NumberFormat("id-ID").format(totalResponses), note: "semua survei", icon: "↗" }, { label: "Rata-rata respons", value: String(averageResponses), note: "per survei", icon: "✳" }])}<div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]"><Card><div className="mb-3 flex items-center justify-between"><div><h2 className="text-sm font-bold">Survei terbaru</h2><p className="mt-1 text-sm text-muted">Lanjutkan pekerjaan terakhir kamu.</p></div><Button secondary onClick={() => go("surveys")}>Lihat semua</Button></div>{surveys.length ? surveys.slice(0, 3).map((survey) => <div key={survey.id} className="flex items-center gap-3 border-t border-line py-3"><span className="h-7 w-7 rounded-full bg-[#eef0ff]"/><div className="min-w-0 flex-1"><strong className="block text-xs">{survey.title}</strong><small className="text-xs text-muted">{survey.responses} respons</small></div><Badge status={survey.status}/><span className="text-muted">›</span></div>) : <div className="rounded-lg border border-dashed border-line px-4 py-8 text-center"><p className="text-sm font-semibold">Belum ada survei</p><p className="mt-1 text-sm text-muted">Buat survei pertama untuk mulai mengumpulkan masukan.</p><Button onClick={startNewSurvey}>＋ Buat survei</Button></div>}</Card><Card><h2 className="text-sm font-bold">Status survei</h2><p className="mb-3 mt-1 text-sm text-muted">Jumlah menurut status</p>{statusCounts.map(({ status, count }) => <div className="flex items-center justify-between border-t border-line py-3 text-sm" key={status}><Badge status={status}/><b>{count}</b></div>)}</Card></div><div className="mt-4 rounded-xl bg-[#eef0ff] p-5"><b className="text-sm">Tips membuat survei yang nyaman dijawab</b><p className="mt-1 text-sm text-muted">Gunakan pertanyaan singkat, jelaskan tujuan survei, dan tampilkan estimasi waktu.</p><button onClick={startNewSurvey} className="mt-3 rounded-lg bg-white px-3 py-2 text-sm font-bold">Buat survei pertama</button></div></>;
  }

  function surveyList() {
    const counts = { total: surveys.length, active: surveys.filter((survey) => survey.status === "Aktif").length, drafts: surveys.filter((survey) => survey.status === "Draft").length };
    return <div className="space-y-6 pb-8">
      <section className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#253c9c] via-[#4054cc] to-[#6577f0] px-6 py-7 text-white shadow-[0_18px_50px_rgba(57,75,190,.18)] sm:px-9 sm:py-9"><div className="absolute -right-12 -top-24 h-64 w-64 rounded-full border-[36px] border-white/5"/><div className="relative flex flex-wrap items-end justify-between gap-5"><div><span className="text-xs font-bold uppercase tracking-[.18em] text-indigo-200">RUANGSURVEI / WORKSPACE</span><h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Survei saya</h1><p className="mt-2 max-w-xl text-sm leading-6 text-indigo-100">Atur survei, lanjutkan draft, dan lihat perkembangannya dari satu tempat.</p></div><button onClick={startNewSurvey} className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-blue shadow-md transition hover:-translate-y-0.5 hover:bg-indigo-50"><span className="text-lg leading-none">＋</span> Buat survei</button></div><div className="relative mt-7 grid max-w-2xl grid-cols-3 gap-3"><div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur"><span className="text-xs text-indigo-100">Semua survei</span><b className="mt-1 block text-2xl">{counts.total}</b></div><div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur"><span className="text-xs text-indigo-100">Sedang aktif</span><b className="mt-1 block text-2xl">{counts.active}</b></div><div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur"><span className="text-xs text-indigo-100">Draft</span><b className="mt-1 block text-2xl">{counts.drafts}</b></div></div></section>
      <section className="rounded-2xl border border-line bg-white p-4 shadow-[0_8px_24px_rgba(30,45,82,.035)] sm:p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-center"><label className="relative min-w-0 flex-1"><span className="sr-only">Cari survei</span><svg aria-hidden="true" viewBox="0 0 24 24" className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/></svg><input className="w-full rounded-xl border border-line bg-[#f8f9fc] py-3 pl-10 pr-3 text-sm outline-none transition focus:border-blue focus:bg-white" placeholder="Cari nama survei..." value={query} onChange={(event) => setQuery(event.target.value)}/></label><div className="flex items-center justify-between gap-3"><select aria-label="Filter status survei" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as Survey["status"] | "Semua status")} className="rounded-xl border border-line bg-white px-3 py-3 text-sm text-ink outline-none focus:border-blue"><option>Semua status</option><option>Aktif</option><option>Draft</option><option>Ditutup</option></select><span className="whitespace-nowrap text-sm text-muted">{filteredSurveys.length} survei</span></div></div></section>
      {message && <p role="status" className={`rounded-xl px-4 py-3 text-sm font-semibold ${message.startsWith("Gagal menyimpan") ? "bg-red-50 text-red-700" : "bg-[#e9f8f4] text-[#16866f]"}`}>{message}</p>}
      <section className="grid gap-4 lg:grid-cols-2">{filteredSurveys.map((survey) => <article key={survey.id} className="group rounded-2xl border border-line bg-white p-5 shadow-[0_8px_24px_rgba(30,45,82,.035)] transition duration-200 hover:-translate-y-0.5 hover:border-blue/20 hover:shadow-[0_16px_36px_rgba(30,45,82,.08)]"><div className="flex items-start gap-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#eef0ff] text-blue"><AppIcon name="surveys" className="h-6 w-6"/></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="truncate text-base font-extrabold text-ink">{survey.title}</h2><Badge status={survey.status}/></div><p className="mt-1 line-clamp-2 text-sm leading-6 text-muted">{survey.description || "Belum ada deskripsi"}</p></div></div><div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"><span className="text-xs font-medium text-muted">{survey.questions?.length ?? 0} pertanyaan <span className="mx-1.5 text-slate-300">·</span> {survey.responses} respons</span><div className="flex items-center gap-1"><button className="rounded-lg px-3 py-2 text-xs font-bold text-blue transition hover:bg-[#eef0ff]" onClick={() => editSurvey(survey)}>Edit</button><button className="rounded-lg px-3 py-2 text-xs font-bold text-blue transition hover:bg-[#eef0ff]" onClick={() => openRespondent(survey)} disabled={survey.status !== "Aktif"}>Isi</button><button className="rounded-lg px-3 py-2 text-xs font-bold text-blue transition hover:bg-[#eef0ff]" onClick={() => { setRespondSurveyId(survey.id); go("results"); }}>Hasil</button><button className="rounded-lg px-3 py-2 text-xs font-bold text-blue transition hover:bg-[#eef0ff]" onClick={() => copyPublicLink(survey)} disabled={survey.status !== "Aktif"}>Bagikan</button><button className="rounded-lg px-3 py-2 text-xs font-bold text-blue transition hover:bg-[#eef0ff]" onClick={() => copyPublicLink(survey, true)} disabled={survey.status === "Draft"}>Hasil publik</button><button className="rounded-lg px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50" onClick={() => toggleSurveyStatus(survey)}>{survey.status === "Aktif" ? "Tutup" : "Terbitkan"}</button><button className="rounded-lg px-3 py-2 text-xs font-bold text-red-600 transition hover:bg-red-50" onClick={() => deleteSurvey(survey)}>Hapus</button></div></div></article>)}
        {filteredSurveys.length === 0 && <div className="rounded-2xl border border-dashed border-[#cfd5e4] bg-white px-5 py-14 text-center lg:col-span-2"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#eef0ff] text-2xl text-blue">▤</span>{surveys.length === 0 ? <><h2 className="mt-4 text-lg font-extrabold text-ink">Belum ada survei</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Mulai dengan membuat survei pertamamu. Draft yang disimpan akan muncul di sini.</p><button onClick={startNewSurvey} className="mt-5 rounded-xl bg-blue px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue/20 transition hover:bg-[#3d51d4]">＋ Buat survei pertama</button></> : <><h2 className="mt-4 text-lg font-extrabold text-ink">Survei tidak ditemukan</h2><p className="mt-2 text-sm text-muted">Coba kata kunci atau filter status yang berbeda.</p></>}</div>}
      </section>
    </div>;
  }

  function createSurvey() {
    const updateQuestion = (index: number, changes: Partial<SurveyQuestion>) => setDraftQuestions((current) => current.map((question, i) => i === index ? { ...question, ...changes } : question));
    return <><PageHead title={editingSurveyId ? "Edit survei" : "Buat survei"} subtitle={editingSurveyId ? "Perubahan akan disimpan ke survei yang dipilih." : "Susun pertanyaan, simpan draft, lalu terbitkan untuk mencoba alur demo."} action={<div className="flex flex-wrap gap-2"><Button secondary onClick={() => { const first = surveys.find((survey) => survey.id === editingSurveyId); if (first) openRespondent(first); else setMessage("Simpan draft atau terbitkan survei untuk melihat pratinjau."); }}>Pratinjau</Button><Button secondary onClick={saveDraft}>{editingSurveyId ? "Simpan perubahan" : "Simpan draft"}</Button><Button onClick={publishSurvey}>Terbitkan</Button></div>} /><Card className="mb-4"><h2 className="mb-4 text-sm font-bold">Detail survei</h2><div className="grid gap-4 md:grid-cols-2"><label className="text-sm font-bold">Judul survei<input className="mt-1.5 block w-full rounded-lg border border-line px-3 py-2.5 text-xs font-normal" value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)}/></label><label className="text-sm font-bold">Deskripsi singkat<input className="mt-1.5 block w-full rounded-lg border border-line px-3 py-2.5 text-xs font-normal" value={draftDescription} onChange={(event) => setDraftDescription(event.target.value)}/></label></div></Card><Card><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-bold">Pertanyaan <span className="font-normal text-muted">{draftQuestions.length} pertanyaan</span></h2><Button secondary onClick={() => setDraftQuestions((current) => [...current, { prompt: "", type: "Pilihan ganda" }])}>＋ Tambah pertanyaan</Button></div>{draftQuestions.map((question, index) => <div className="mt-3 rounded-lg border border-line p-4" key={index}><div className="flex flex-wrap items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-[#eef0ff] text-xs font-bold text-blue">{index + 1}</span><input className="min-w-48 flex-1 rounded-lg border border-line px-3 py-2 text-xs" value={question.prompt} onChange={(event) => updateQuestion(index, { prompt: event.target.value })} placeholder="Tulis pertanyaan kamu..."/><select className="rounded-lg border border-line px-3 py-2 text-xs" value={question.type} onChange={(event) => updateQuestion(index, { type: event.target.value })}><option>Pilihan ganda</option><option>Skala 1–5</option><option>Jawaban singkat</option></select><button type="button" aria-label={`Hapus pertanyaan ${index + 1}`} onClick={() => setDraftQuestions((current) => current.filter((_, questionIndex) => questionIndex !== index))} className="rounded-lg px-2 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">Hapus</button></div>{index === 0 && <div className="ml-8 mt-3 flex gap-2 text-sm text-muted"><span className="rounded-md border border-line px-3 py-1.5">Selalu</span><span className="rounded-md border border-line px-3 py-1.5">Sering</span><span className="rounded-md border border-line px-3 py-1.5">Jarang</span></div>}</div>)}{message && <p className="mt-4 text-xs text-green">{message}</p>}</Card></>;
  }

  function profilePage() {
    const saveProfile = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); const updated = { ...profile, name: String(form.get("name")), username: String(form.get("username")), phone: String(form.get("phone")), institution: String(form.get("institution")) }; if (supabase) { try { const { error } = await supabase.auth.updateUser({ data: { full_name: updated.name, username: updated.username, phone: updated.phone } }); if (error) throw error; setProfile(updated); setMessage("Profil berhasil diperbarui."); } catch (error) { setMessage(authErrorMessage(error)); } } else { setProfile(updated); setMessage("Profil diperbarui di sesi ini."); } };
    return <><PageHead title="Profil saya" subtitle="Kelola informasi akun dan preferensi kamu."/><div className="grid items-start gap-4 lg:grid-cols-[.75fr_2fr]"><Card className="text-center"><div className="mx-auto mb-3 grid h-[76px] w-[76px] place-items-center rounded-full bg-[#e6eaff] text-xl font-extrabold text-blue">{initials}</div><h2 className="text-base font-bold">{profile.name}</h2><p className="mb-3 mt-1 text-xs text-muted">{profile.role}</p><Badge status="Aktif"/><div className="mt-5 border-t border-line pt-4 text-left text-sm"><span className="block text-muted">Bergabung sejak</span><b>Oktober 2026</b></div></Card><Card><div className="mb-5"><h2 className="text-sm font-bold">Informasi pribadi</h2><p className="mt-1 text-sm text-muted">Perbarui data yang digunakan di akun RuangSurvei.</p></div><form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">{([["name", "Nama lengkap", profile.name], ["username", "Username", profile.username], ["email", "Email", profile.email], ["phone", "Nomor telepon", profile.phone], ["institution", "Institusi", profile.institution]] as const).map(([name, label, value]) => <label key={name} className="text-sm font-bold">{label}<input name={name} type={name === "email" ? "email" : "text"} readOnly={name === "email"} title={name === "email" ? "Perubahan email dilakukan melalui pengaturan autentikasi." : undefined} required={name === "name" || name === "email"} className="mt-1.5 block w-full rounded-lg border border-line px-3 py-2.5 text-xs font-normal outline-none focus:border-blue" defaultValue={value}/></label>)}<label className="text-sm font-bold">Peran akun<input disabled className="mt-1.5 block w-full rounded-lg border border-line bg-slate-50 px-3 py-2.5 text-xs font-normal" value={profile.role}/></label><div className="flex items-end justify-between gap-3 sm:col-span-2">{message && <span className="text-sm text-green">{message}</span>}<Button type="submit">Simpan perubahan</Button></div></form></Card><Card className="lg:col-start-2"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-bold">Keamanan akun</h2><p className="mt-1 text-sm text-muted">Ubah kata sandi secara berkala untuk menjaga akun kamu.</p></div><Button secondary onClick={() => setMessage("Fitur ubah kata sandi aktif setelah Supabase Auth disambungkan.")}>Ubah kata sandi</Button></div></Card></div></>;
  }

  function settings() { return <><PageHead title="Pengaturan" subtitle="Atur preferensi penggunaan RuangSurvei."/><Card className="max-w-3xl"><h2 className="mb-2 text-sm font-bold">Preferensi</h2>{[["Notifikasi email", "Terima kabar saat survei mendapat respons baru."], ["Pengingat survei", "Ingatkan saya untuk meninjau survei yang masih aktif."]].map(([title, desc]) => <label key={title} className="flex items-center justify-between gap-4 border-b border-line py-4"><span><b className="block text-xs">{title}</b><small className="mt-1 block text-sm text-muted">{desc}</small></span><input type="checkbox" defaultChecked={title.startsWith("Notifikasi")}/></label>)}<label className="flex items-center justify-between gap-4 py-4"><span><b className="block text-xs">Bahasa</b><small className="mt-1 block text-sm text-muted">Bahasa antarmuka.</small></span><select className="rounded-lg border border-line bg-white px-3 py-2 text-xs"><option>Bahasa Indonesia</option><option>English</option></select></label><Button onClick={() => setMessage("Pengaturan tersimpan di demo.")}>Simpan pengaturan</Button>{message && <span className="ml-3 text-sm text-green">{message}</span>}</Card></>; }

  function admin() { return <><PageHead title="Dashboard admin" subtitle="Area admin untuk pengelolaan pengguna."/><Card className="max-w-3xl"><h2 className="text-base font-bold">Pengelolaan pengguna belum tersambung</h2><p className="mt-2 text-sm leading-6 text-muted">Menu ini hanya tampil untuk akun dengan peran admin di metadata Supabase. Daftar pengguna memerlukan tabel dan kebijakan akses server sebelum bisa ditampilkan dengan aman.</p></Card></>; }

  function results() {
    const survey = surveys.find((item) => item.id === respondSurveyId) || surveys.find((item) => item.status === "Aktif");
    const submissions = survey?.submissions || [];
    return <><PageHead title="Hasil survei" subtitle={survey ? `Ringkasan respons Supabase untuk ${survey.title}.` : "Pilih survei yang sudah diterbitkan untuk melihat hasil."} action={survey ? <Button secondary onClick={() => openRespondent(survey)}>Isi survei</Button> : undefined}/>{!survey ? <Card className="max-w-3xl text-center"><h2 className="text-base font-bold">Belum ada survei aktif</h2><p className="mt-2 text-sm text-muted">Buat lalu terbitkan survei untuk mencoba alur demo.</p><Button onClick={startNewSurvey}>Buat survei</Button></Card> : <div className="space-y-4"><Card><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-extrabold">{survey.title}</h2><p className="mt-1 text-sm text-muted">{survey.description || "Tanpa deskripsi"}</p></div><div className="rounded-xl bg-[#eef0ff] px-4 py-3 text-center"><b className="block text-2xl text-blue">{submissions.length}</b><span className="text-xs text-muted">respons tersimpan</span></div></div></Card>{submissions.length === 0 ? <Card className="text-center"><h3 className="font-bold">Belum ada respons</h3><p className="mt-1 text-sm text-muted">Isi survei dari tombol di atas agar hasil muncul di sini.</p></Card> : (survey.questions || []).map((question, index) => { const values = submissions.map((entry) => entry.answers[index]).filter((answer) => answer !== undefined && answer !== "").flatMap((answer) => Array.isArray(answer) ? answer : [answer]); const counts = values.reduce<Record<string, number>>((all, answer) => ({ ...all, [String(answer)]: (all[String(answer)] || 0) + 1 }), {}); return <Card key={`${survey.id}-${index}`}><h3 className="font-bold">{index + 1}. {question.prompt}</h3><p className="mt-1 text-xs text-muted">{question.type} · {values.length} jawaban</p>{values.length ? <div className="mt-4 space-y-2">{Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([answer, count]) => <div key={answer}><div className="flex justify-between gap-3 text-sm"><span className="break-words">{answer}</span><b>{count} ({Math.round(count / values.length * 100)}%)</b></div><div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue" style={{ width: `${count / values.length * 100}%` }}/></div></div>)}</div> : <p className="mt-3 text-sm text-muted">Belum ada jawaban untuk pertanyaan ini.</p>}</Card>; })}<p className="text-xs text-muted">Jawaban disimpan di Supabase. Jawaban teks bebas hanya dapat dilihat pemilik survei.</p></div>}</>; }

  function respondent() {
    const activeSurveys = surveys.filter((item) => item.status === "Aktif");
    const survey = surveys.find((item) => item.id === respondSurveyId);
    const answerOption = "flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm text-slate-600 transition hover:border-blue/40 hover:bg-[#f8f9ff] has-[:checked]:border-blue has-[:checked]:bg-[#f1f3ff] has-[:checked]:text-ink";
    const submitResponse = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!survey) return;
      if (survey.status !== "Aktif") { setMessage("Survei ini tidak sedang menerima respons."); return; }
      const form = new FormData(event.currentTarget);
      const answers = (survey.questions || []).map((question, index) => {
        if (question.type === "Pilihan ganda" || question.type === "Skala 1–5") return form.get("question-" + index)?.toString() || "";
        return form.get("question-" + index)?.toString().trim() || "";
      });
      const response: SurveyResponse = { id: crypto.randomUUID(), submittedAt: new Date().toISOString(), answers };
      if (supabase) { const { error } = await supabase.from("survey_responses").insert({ survey_id: survey.id, answers }); if (error) { console.error("Gagal menyimpan jawaban ke Supabase", error); setMessage(`Gagal menyimpan [${error.code || "UNKNOWN"}]: ${error.message}`); return; } }
      setSurveys((current) => current.map((item) => item.id === survey.id ? { ...item, submissions: [...(item.submissions || []), response], responses: (item.submissions || []).length + 1 } : item));
      setMessage(supabase ? "Terima kasih! Jawabanmu sudah tersimpan di Supabase. Buka Hasil untuk melihat ringkasannya." : "Terima kasih! Jawaban tersimpan di browser ini.");
      event.currentTarget.reset();
    };

    if (!survey) return <div className="mx-auto max-w-[1120px] pb-10">
      <PageHead title="Pilih survei" subtitle="Pilih satu survei aktif untuk mulai mengisi."/>
      {activeSurveys.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{activeSurveys.map((item) => <button key={item.id} type="button" onClick={() => { setRespondSurveyId(item.id); setMessage(""); }} className="group rounded-2xl border border-line bg-white p-5 text-left shadow-[0_8px_24px_rgba(30,45,82,.035)] transition hover:-translate-y-0.5 hover:border-blue/40 hover:shadow-lg"><span className="flex items-start justify-between gap-3"><span className="text-base font-extrabold text-ink">{item.title}</span><span className="shrink-0 rounded-full bg-[#e8f7f2] px-2.5 py-1 text-[11px] font-bold text-[#21977e]">Aktif</span></span><span className="mt-2 block line-clamp-2 min-h-10 text-sm leading-5 text-muted">{item.description || "Tanpa deskripsi"}</span><span className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs font-semibold text-muted"><span>{item.questions?.length || 0} pertanyaan · {item.responses} respons</span><span className="text-blue group-hover:translate-x-1">Isi survei →</span></span></button>)}</div> : <Card className="max-w-xl text-center"><h2 className="text-lg font-bold">Belum ada survei aktif</h2><p className="my-3 text-sm text-muted">Terbitkan survei terlebih dahulu agar responden dapat mengisinya.</p><Button onClick={startNewSurvey}>Buat survei</Button></Card>}
    </div>;

    return <div className="mx-auto max-w-[1120px] pb-10">
      <button type="button" onClick={() => { setRespondSurveyId(null); setMessage(""); }} className="mb-4 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-blue hover:bg-[#eef0ff]">← Semua survei</button>
      <section className="relative mb-6 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#253c9c] via-[#4054cc] to-[#6979ef] px-6 py-7 text-white sm:px-9 sm:py-9"><div className="relative flex flex-wrap items-end justify-between gap-5"><div><span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold tracking-wide text-indigo-100"><span className="h-2 w-2 rounded-full bg-emerald-300"/> SURVEI DEMO</span><h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">{survey.title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-indigo-100 sm:text-base">{survey.description}</p></div><div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-sm"><span className="block text-xs text-indigo-100">Pertanyaan</span><b className="mt-1 block">{survey.questions?.length || 0} butir</b></div></div></section>
      {survey.status !== "Aktif" ? <Card className="mx-auto max-w-3xl text-center"><h2 className="text-lg font-bold">Survei ini tidak sedang menerima respons</h2><p className="mt-2 text-sm text-muted">Pilih survei lain atau minta pembuat survei untuk menerbitkannya kembali.</p></Card> : survey.questions?.length ? <div className="mx-auto max-w-3xl"><form className="space-y-4" onSubmit={submitResponse}>
        {(survey.questions || []).map((question, index) => <section key={survey.id + "-" + index} role="group" aria-labelledby={"question-title-" + index} className="rounded-2xl border border-line bg-white p-5 shadow-[0_8px_24px_rgba(30,45,82,.035)] sm:p-6"><h2 id={"question-title-" + index} className="text-base font-extrabold text-ink">{index + 1}. {question.prompt}</h2>{question.type === "Pilihan ganda" ? <div className="mt-3 grid gap-2 sm:grid-cols-3">{["Sangat setuju", "Setuju", "Netral", "Tidak setuju", "Sangat tidak setuju"].map((option) => <label key={option} className={answerOption}><input required type="radio" name={"question-" + index} value={option} className="accent-[#4b5fe8]"/>{option}</label>)}</div> : question.type === "Skala 1–5" ? <><p className="mb-3 mt-1 text-xs text-muted">Pilih nilai 1 sampai 5</p><div className="grid grid-cols-5 gap-2">{[1, 2, 3, 4, 5].map((score) => <label key={score} className="cursor-pointer"><input required type="radio" name={"question-" + index} value={score} className="peer sr-only"/><span className="grid h-12 place-items-center rounded-xl border border-line bg-white text-sm font-bold peer-checked:border-blue peer-checked:bg-blue peer-checked:text-white">{score}</span></label>)}</div></> : <textarea required name={"question-" + index} rows={3} className="mt-3 w-full rounded-xl border border-line bg-[#fafbff] px-4 py-3 text-sm outline-none focus:border-blue" placeholder="Tulis jawabanmu..."/>}</section>)}
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted">Jawaban dikirim ke Supabase secara anonim.</p><button type="submit" className="rounded-xl bg-blue px-6 py-3 text-sm font-extrabold text-white shadow-md shadow-blue/20">Kirim jawaban →</button></div>{message && <p role="status" className="rounded-xl bg-[#e9f8f4] px-4 py-3 text-sm font-semibold text-[#16866f]">{message}</p>}
      </form></div> : <Card className="mx-auto max-w-3xl text-center"><h2 className="text-lg font-bold">Survei ini belum memiliki pertanyaan</h2><p className="mt-2 text-sm text-muted">Minta pembuat survei menambahkan pertanyaan sebelum mengisinya.</p></Card>}
    </div>;
  }

  function login() { return <div className="auth-enter grid min-h-screen bg-bg md:grid-cols-2"><div className="relative hidden flex-col justify-center overflow-hidden bg-blue-dark px-[10%] text-white md:flex"><div className="absolute -right-24 -top-24 h-80 w-80 rounded-full border border-white/10"/><div className="absolute -bottom-36 -left-24 h-96 w-96 rounded-full border border-white/10"/><div className="relative font-extrabold"><span className="mr-2 rounded-lg bg-white px-2 py-1 text-blue">S</span>RuangSurvei</div><h1 className="relative mt-16 text-4xl font-extrabold">Dengar lebih banyak.</h1><p className="relative mt-3 max-w-sm text-base text-indigo-100">Ubah jawaban menjadi keputusan yang lebih baik.</p><div className="auth-panel relative mt-10 max-w-md rounded-2xl border border-white/15 bg-white/10 p-6 shadow-xl backdrop-blur-sm"><div className="mb-5 flex items-center justify-between"><div><span className="block text-sm font-bold">Suara responden</span><span className="mt-1 block text-sm text-indigo-100">Membantu keputusan yang lebih tepat</span></div><span className="grid h-11 w-11 place-items-center rounded-xl bg-white/15 text-xl">↗</span></div><div className="flex h-20 items-end gap-3" aria-hidden="true">{[32,52,45,75,59,91,63].map((height, i) => <span key={i} className="flex-1 rounded-t-md bg-indigo-200/90" style={{ height: height + "%" }}/>)}</div><div className="mt-4 flex items-center gap-2 text-sm text-indigo-100"><span className="h-2 w-2 rounded-full bg-emerald-300"/>Sederhanakan pengumpulan dan pemahaman masukan</div></div></div><div className="grid place-items-center p-5 sm:p-8"><Card className="w-full max-w-md p-7 sm:p-9"><h2 className="text-2xl font-bold">{authMode === "recovery" ? "Atur ulang kata sandi" : authMode === "login" ? "Selamat datang kembali" : "Buat akun RuangSurvei"}</h2><p className="mb-6 mt-2 text-sm text-muted">{authMode === "recovery" ? "Gunakan kata sandi baru yang kuat dan mudah kamu ingat." : authMode === "login" ? "Masuk dengan email dan kata sandi kamu." : "Daftar menggunakan email yang aktif."}</p><form onSubmit={handleAuth}>{authMode === "signup" && <><label className="mb-4 block text-sm font-bold">Nama lengkap<input required className="mt-2 block w-full rounded-lg border border-line px-3 py-3 text-sm font-normal" placeholder="Nama lengkap" value={signupName} onChange={(event) => setSignupName(event.target.value)}/></label><label className="mb-4 block text-sm font-bold">Username<input required minLength={3} className="mt-2 block w-full rounded-lg border border-line px-3 py-3 text-sm font-normal" placeholder="username" value={signupUsername} onChange={(event) => setSignupUsername(event.target.value)}/></label><label className="mb-4 block text-sm font-bold">Nomor HP<input className="mt-2 block w-full rounded-lg border border-line px-3 py-3 text-sm font-normal" placeholder="08xxxxxxxxxx" type="tel" value={signupPhone} onChange={(event) => setSignupPhone(event.target.value)}/></label></>}{authMode !== "recovery" && <label className="mb-4 block text-sm font-bold">Email<input required className="mt-2 block w-full rounded-lg border border-line px-3 py-3 text-sm font-normal" placeholder="nama@email.com" type="email" autoComplete="email" value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)}/></label>}<label className="mb-2 block text-sm font-bold">{authMode === "recovery" ? "Kata sandi baru" : "Kata sandi"}<div className="relative mt-2"><input required minLength={6} className="block w-full rounded-lg border border-line px-3 py-3 pr-20 text-sm font-normal" placeholder="Minimal 6 karakter" type={showPassword ? "text" : "password"} autoComplete={authMode === "login" ? "current-password" : "new-password"} value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)}/><button type="button" aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)} className="absolute inset-y-0 right-2 rounded-md px-2 text-sm font-semibold text-blue hover:bg-[#eef0ff]">{showPassword ? "Sembunyikan" : "Lihat"}</button></div></label>{authMode === "login" && <div className="mb-3 mt-2 text-right"><button type="button" onClick={handlePasswordReset} disabled={authLoading} className="text-sm font-semibold text-blue hover:underline">Lupa kata sandi?</button></div>}<button disabled={authLoading} type="submit" className="mt-2 w-full rounded-lg bg-blue px-4 py-3 text-sm font-bold text-white transition hover:bg-[#3d51d4] disabled:opacity-60">{authLoading ? "Memproses..." : authMode === "recovery" ? "Simpan kata sandi baru" : authMode === "login" ? "Masuk ke akun" : "Daftar"}</button></form>{message && <p role="status" className="mt-4 rounded-lg bg-[#fff6e9] px-3 py-2.5 text-sm text-amber-800">{message}</p>}{authMode !== "recovery" && <p className="mt-5 text-center text-sm text-muted">{authMode === "login" ? "Belum punya akun?" : "Sudah punya akun?"} <button className="font-bold text-blue hover:underline" onClick={() => { setAuthMode(authMode === "login" ? "signup" : "login"); setMessage(""); setShowPassword(false); }}>{authMode === "login" ? "Daftar" : "Masuk"}</button></p>}</Card></div></div>; }

  const content: Record<Page, React.ReactNode> = { home: home(), dashboard: dashboard(), surveys: surveyList(), create: createSurvey(), admin: admin(), respond: respondent(), results: results(), profile: profilePage(), settings: settings(), login: login() };
  if (!authChecked) return <div role="status" aria-live="polite" className="grid min-h-screen place-items-center bg-bg px-5 text-base text-muted"><div className="text-center"><span className="mx-auto mb-4 block h-8 w-8 animate-spin rounded-full border-2 border-blue/20 border-t-blue"/><p>Memeriksa sesi login...</p></div></div>;
  if (authCheckError) return <div className="grid min-h-screen place-items-center bg-bg px-5"><Card className="w-full max-w-md text-center"><div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-[#fff3df] text-xl text-[#bf7a15]">!</div><h1 className="text-xl font-bold">Sesi belum bisa diperiksa</h1><p className="my-3 text-sm leading-6 text-muted">Koneksi ke layanan akun terputus atau memerlukan waktu lebih lama. Periksa koneksi internet, lalu coba lagi.</p><Button onClick={retrySessionCheck}>Coba lagi</Button></Card></div>;
  if (authMode === "recovery") return login();
  if (!isAuthenticated) return login();
  const visibleNavItems = navItems.filter((item) => item.id !== "admin" || isAdmin);
  const navButtons = (mobile = false) => visibleNavItems.filter((item) => mobile || item.id !== "create").map((item) => <button key={item.id} onClick={() => go(item.id)} aria-label={item.label} title={item.label} aria-current={page === item.id ? "page" : undefined} className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${page === item.id ? "bg-[#eef0ff] text-blue" : "text-slate-600 hover:bg-slate-50 hover:text-ink"} ${mobile ? "w-full justify-start" : "shrink-0"}`}><AppIcon name={item.icon} className="h-[18px] w-[18px] shrink-0"/><span>{item.label}</span></button>);
  return <div className="min-h-screen">
    <header className="sticky top-0 z-30 border-b border-line bg-white/95 shadow-[0_3px_16px_rgba(28,42,82,.04)] backdrop-blur">
      <div className="mx-auto flex min-h-[76px] max-w-[1600px] items-center justify-between gap-5 px-5 sm:px-8">
        <div className="flex shrink-0 items-center gap-3"><button type="button" onClick={() => setMobileNavOpen((open) => !open)} aria-label={mobileNavOpen ? "Tutup menu" : "Buka menu"} aria-expanded={mobileNavOpen} className="grid h-10 w-10 place-items-center rounded-xl text-ink hover:bg-bg min-[1100px]:hidden"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button><span className="grid h-9 w-9 place-items-center rounded-xl bg-blue text-lg font-extrabold text-white shadow-sm">S</span><span className="text-base font-extrabold tracking-tight text-ink sm:text-lg">RuangSurvei</span></div>
        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 min-[1100px]:flex">{navButtons()}</nav>
        <div className="relative flex shrink-0 items-center gap-2 sm:gap-3"><span className="hidden text-xs text-muted xl:inline">Workspace / {profile.name}</span><button onClick={startNewSurvey} className="inline-flex items-center gap-1.5 rounded-xl bg-blue px-3 py-2.5 text-xs font-extrabold text-white shadow-sm shadow-blue/20 transition hover:-translate-y-0.5 hover:bg-[#3d51d4] sm:px-4 sm:text-sm"><span className="text-base leading-none">＋</span><span className="hidden sm:inline">Buat survei</span><span className="sm:hidden">Buat</span></button><button onClick={() => setMenuOpen((open) => !open)} aria-label="Buka menu akun" aria-expanded={menuOpen} className="flex items-center gap-2 rounded-xl px-1.5 py-1.5 text-left transition hover:bg-bg"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#e6eaff] text-xs font-extrabold text-blue">{initials}</span><span className="hidden max-w-[150px] sm:block"><b className="block truncate text-xs text-ink">{profile.name}</b><small className="block text-[11px] text-muted">{profile.role}</small></span><span className="hidden text-xs text-muted sm:inline">⌄</span></button>{menuOpen && <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-56 rounded-2xl border border-line bg-white p-2 shadow-xl"><div className="border-b border-line px-3 py-2"><b className="block truncate text-xs">{profile.name}</b><small className="block truncate text-xs text-muted">{profile.email}</small></div><button onClick={() => go("profile")} className="w-full rounded-xl px-3 py-2.5 text-left text-sm text-slate-600 hover:bg-bg">♙ &nbsp; Profil</button><button onClick={() => go("settings")} className="w-full rounded-xl px-3 py-2.5 text-left text-sm text-slate-600 hover:bg-bg">⚙ &nbsp; Pengaturan</button><button onClick={async () => { if (supabase) await supabase.auth.signOut(); go("login"); }} className="w-full rounded-xl px-3 py-2.5 text-left text-sm text-slate-600 hover:bg-bg">↪ &nbsp; Keluar</button></div>}</div>
      </div>
      {mobileNavOpen && <><button type="button" aria-label="Tutup menu" onClick={() => setMobileNavOpen(false)} className="fixed inset-0 top-[76px] z-30 bg-slate-950/30 min-[1100px]:hidden"/><nav aria-label="Navigasi utama" className="absolute left-0 right-0 top-full z-40 grid gap-1 border-t border-line bg-white p-4 shadow-xl min-[1100px]:hidden">{navButtons(true)}</nav></>}
    </header>
    <main className="min-h-[calc(100vh-76px)]"><section key={page} className="page-transition mx-auto max-w-[1600px] p-5 sm:p-8 lg:px-10">{content[page]}</section></main>
  </div>;
}





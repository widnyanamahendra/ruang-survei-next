"use client";

import { FormEvent, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { supabasePublic } from "@/lib/supabase/public";

type Question = { prompt: string; type: string };
type Survey = { id: string; title: string; description: string; questions: Question[] };

export default function PublicSurveyPage() {
  const { id } = useParams<{ id: string }>();
  const [survey, setSurvey] = useState<Survey | null>(null);
  const [loading, setLoading] = useState(Boolean(supabasePublic));
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    if (!supabasePublic) return;
    supabasePublic.from("surveys").select("id,title,description,questions,status").eq("id", id).eq("status", "Aktif").maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setMessage("Survei belum dapat dimuat. Pastikan migrasi Supabase sudah dijalankan.");
        else if (data) setSurvey(data as Survey);
        setLoading(false);
      });
    return () => { active = false; };
  }, [id]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabasePublic || !survey) return;
    setSending(true); setMessage("");
    const form = new FormData(event.currentTarget);
    const answers = survey.questions.map((question, index) => form.get("question-" + index)?.toString().trim() || "");
    const { error } = await supabasePublic.from("survey_responses").insert({ survey_id: survey.id, answers });
    if (error) setMessage("Jawaban belum tersimpan. Coba lagi, atau hubungi pembuat survei.");
    else { setMessage("Terima kasih! Jawabanmu sudah terkirim."); event.currentTarget.reset(); }
    setSending(false);
  };

  const shell = "mx-auto min-h-screen max-w-3xl bg-[#f4f6fb] px-5 py-10 text-[#202b43] sm:px-8";
  if (loading) return <main className={shell}><p role="status" className="mt-20 text-center text-slate-500">Memuat survei…</p></main>;
  if (!supabasePublic) return <main className={shell}><section className="mt-16 rounded-2xl border bg-white p-8 text-center"><h1 className="text-xl font-bold">Survei belum dikonfigurasi</h1><p className="mt-2 text-sm text-slate-500">Hubungi pembuat survei.</p></section></main>;
  if (!survey) return <main className={shell}><section className="mt-16 rounded-2xl border bg-white p-8 text-center"><h1 className="text-xl font-bold">Survei tidak ditemukan atau sudah ditutup</h1><p className="mt-2 text-sm text-slate-500">Minta tautan terbaru kepada pembuat survei.</p>{message && <p role="status" className="mt-4 text-sm text-amber-700">{message}</p>}</section></main>;

  return <main className={shell}>
    <header className="mb-6 rounded-[26px] bg-gradient-to-br from-[#253c9c] to-[#6979ef] p-7 text-white sm:p-9"><span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold">RUANGSURVEI · SURVEI PUBLIK</span><h1 className="mt-5 text-3xl font-extrabold sm:text-4xl">{survey.title}</h1><p className="mt-2 text-indigo-100">{survey.description}</p><p className="mt-4 text-xs text-indigo-100">{survey.questions.length} pertanyaan · jawaban disimpan dengan aman di Supabase</p></header>
    {survey.questions.length === 0 ? <section className="rounded-2xl border bg-white p-6 text-center"><p>Survei ini belum memiliki pertanyaan.</p></section> : <form onSubmit={submit} className="space-y-4">
      {survey.questions.map((question, index) => <section key={index} role="group" aria-labelledby={"public-question-" + index} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><h2 id={"public-question-" + index} className="font-extrabold">{index + 1}. {question.prompt}</h2>{question.type === "Pilihan ganda" ? <div className="mt-4 grid gap-2 sm:grid-cols-2">{["Sangat setuju", "Setuju", "Netral", "Tidak setuju", "Sangat tidak setuju"].map((option) => <label key={option} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm has-[:checked]:border-indigo-500 has-[:checked]:bg-indigo-50"><input required type="radio" name={"question-" + index} value={option}/>{option}</label>)}</div> : question.type === "Skala 1–5" ? <div className="mt-4 grid grid-cols-5 gap-2">{[1, 2, 3, 4, 5].map((score) => <label key={score} className="cursor-pointer"><input required type="radio" name={"question-" + index} value={score} className="peer sr-only"/><span className="grid h-12 place-items-center rounded-xl border border-slate-200 font-bold peer-checked:border-indigo-600 peer-checked:bg-indigo-600 peer-checked:text-white">{score}</span></label>)}</div> : <textarea required name={"question-" + index} rows={3} className="mt-4 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-indigo-500" placeholder="Tulis jawabanmu…"/>}</section>)}
      <div className="flex flex-wrap items-center justify-between gap-4"><p className="text-xs text-slate-500">Identitas responden tidak ikut disimpan.</p><button disabled={sending} className="rounded-xl bg-indigo-600 px-6 py-3 font-bold text-white disabled:opacity-60">{sending ? "Mengirim…" : "Kirim jawaban →"}</button></div>
      {message && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{message}</p>}
    </form>}
  </main>;
}

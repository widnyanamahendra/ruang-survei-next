"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { supabasePublic } from "@/lib/supabase/public";

type Question = { prompt: string; type: string };
type Survey = { id: string; title: string; description: string; questions: Question[] };
type Result = { question_index: number; answer: string; answer_count: number };

export default function PublicSurveyResultsPage() {
  const { id } = useParams<{ id: string }>();
  const [survey, setSurvey] = useState<Survey | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(Boolean(supabasePublic));
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;
    if (!supabasePublic) return;
    Promise.all([
      supabasePublic.from("surveys").select("id,title,description,questions,share_results").eq("id", id).maybeSingle(),
      supabasePublic.rpc("get_public_survey_results", { p_survey_id: id }),
    ]).then(([surveyResult, resultData]) => {
      if (!active) return;
      if (surveyResult.error || resultData.error || !surveyResult.data || !surveyResult.data.share_results) {
        setErrorMessage("Ringkasan ini tidak tersedia. Periksa apakah tautan hasil valid dan migrasi Supabase sudah diterapkan.");
      } else {
        setSurvey(surveyResult.data as Survey);
        setResults((resultData.data || []) as Result[]);
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, [id]);

  const shell = "mx-auto min-h-screen max-w-3xl bg-[#f4f6fb] px-5 py-10 text-[#202b43] sm:px-8";
  if (loading) return <main className={shell}><p className="mt-20 text-center text-slate-500">Memuat hasil…</p></main>;
  if (!survey) return <main className={shell}><section className="mt-16 rounded-2xl border bg-white p-8 text-center"><h1 className="text-xl font-bold">Hasil belum tersedia</h1><p className="mt-2 text-sm text-slate-500">{errorMessage || "Supabase belum dikonfigurasi."}</p></section></main>;

  return <main className={shell}>
    <header className="mb-6 rounded-[26px] bg-gradient-to-br from-[#253c9c] to-[#6979ef] p-7 text-white sm:p-9"><span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold">RINGKASAN PUBLIK · ANONIM</span><h1 className="mt-5 text-3xl font-extrabold sm:text-4xl">{survey.title}</h1><p className="mt-2 text-indigo-100">{survey.description}</p></header>
    <div className="space-y-4">{survey.questions.map((question, index) => {
      if (question.type === "Jawaban singkat") return <section key={index} className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold">{index + 1}. {question.prompt}</h2><p className="mt-2 text-sm text-slate-500">Jawaban teks tidak ditampilkan pada ringkasan publik.</p></section>;
      const rows = results.filter((row) => row.question_index === index);
      const total = rows.reduce((sum, row) => sum + Number(row.answer_count), 0);
      return <section key={index} className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold">{index + 1}. {question.prompt}</h2><p className="mt-1 text-xs text-slate-500">{total} jawaban</p>{rows.length ? <div className="mt-4 space-y-3">{rows.map((row) => <div key={row.answer}><div className="flex justify-between gap-3 text-sm"><span>{row.answer}</span><b>{row.answer_count} ({total ? Math.round(Number(row.answer_count) / total * 100) : 0}%)</b></div><div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-600" style={{ width: `${total ? Number(row.answer_count) / total * 100 : 0}%` }}/></div></div>)}</div> : <p className="mt-3 text-sm text-slate-500">Belum ada jawaban.</p>}</section>;
    })}</div>
    <p className="my-5 text-xs text-slate-500">Hasil pilihan ditampilkan dalam bentuk ringkasan anonim. Jawaban teks bebas hanya dapat dilihat pemilik survei.</p>
    <Link href={`/s/${id}`} className="inline-flex rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white">Isi survei ini →</Link>
  </main>;
}

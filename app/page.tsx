"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { COMPANIES, type RankedCompany, type RankResponse } from "@/lib/rank";

const ARCHETYPE_LABELS: Record<string, string> = {
  quant_trading: "Quant trading / HFT",
  ai_research: "AI research engineering",
  ml_engineering: "Applied ML engineering",
  backend_infra: "Backend & infrastructure",
  frontend_product: "Frontend & product",
  security: "Security engineering",
  hardware_systems: "Hardware / systems",
  generalist: "Generalist SWE",
};

function verdict(percent: number): string {
  if (percent >= 85) return "Exceptional fit";
  if (percent >= 65) return "Strong fit";
  if (percent >= 45) return "Plausible fit";
  if (percent >= 25) return "Weak fit";
  return "Mismatch";
}

function TierBadge({ tier }: { tier: string }) {
  const styles =
    tier === "S"
      ? "border-amber-300/40 bg-amber-300/10 text-amber-200"
      : tier === "A"
        ? "border-emerald-300/35 bg-emerald-300/10 text-emerald-200"
        : "border-zinc-400/30 bg-zinc-400/10 text-zinc-300";
  return (
    <span
      className={`inline-flex h-5 w-5 items-center justify-center rounded-md border font-mono text-[11px] font-semibold ${styles}`}
    >
      {tier}
    </span>
  );
}

function FitBar({ percent, tall = false }: { percent: number; tall?: boolean }) {
  const color =
    percent >= 65 ? "bg-lime-300" : percent >= 45 ? "bg-emerald-300" : percent >= 25 ? "bg-amber-300" : "bg-zinc-600";
  return (
    <div className={`w-full overflow-hidden rounded-full bg-white/10 ${tall ? "h-2.5" : "h-1.5"}`}>
      <div
        className={`bar-grow h-full rounded-full ${color}`}
        style={{ width: `${Math.max(2, percent)}%` }}
      />
    </div>
  );
}

function CompanyLogo({ c, size = "h-10 w-10" }: { c: RankedCompany | (typeof COMPANIES)[number]; size?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={c.logo}
      alt=""
      loading="lazy"
      className={`${size} shrink-0 rounded-lg bg-white object-contain p-1`}
      onError={(e) => {
        (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
      }}
    />
  );
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadLogo(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

declare global {
  interface Window {
    goatcounter?: {
      count: (vars?: Record<string, string | boolean>) => void;
    };
  }
}

function trackEvent(path: string) {
  try {
    window.goatcounter?.count({ path, event: true });
  } catch {
    /* analytics unavailable */
  }
}

function barColorFor(p: number): string {
  return p >= 65 ? "#BEF264" : p >= 45 ? "#6EE7B7" : p >= 25 ? "#FCD34D" : "#71717A";
}

function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  let t = text;
  while (t.length > 4 && ctx.measureText(t).width > maxW) t = t.slice(0, -1);
  return t === text ? t : `${t}…`;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  maxLines: number,
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(trial).width > maxW) {
      lines.push(cur);
      if (lines.length >= maxLines) {
        lines[lines.length - 1] += "…";
        return lines;
      }
      cur = w;
    } else {
      cur = trial;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

function drawLogoTile(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  name: string,
  x: number,
  y: number,
  size: number,
) {
  const r = Math.round(size * 0.22);
  rr(ctx, x, y, size, size, r);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  if (img) {
    ctx.save();
    rr(ctx, x, y, size, size, r);
    ctx.clip();
    const inner = size * 0.78;
    const scale = Math.min(inner / img.width, inner / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, x + (size - dw) / 2, y + (size - dh) / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.fillStyle = "#27272A";
    ctx.font = `700 ${Math.round(size * 0.48)}px 'Space Grotesk', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(name.trim().charAt(0).toUpperCase() || "?", x + size / 2, y + size / 2 + 1);
    ctx.textAlign = "left";
  }
}

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result ?? "");
      resolve(s.includes(",") ? s.slice(s.indexOf(",") + 1) : s);
    };
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}

type Status = "idle" | "reading" | "scoring" | "done" | "error";

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [result, setResult] = useState<RankResponse | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [copied, setCopied] = useState(false);
  const [imgBusy, setImgBusy] = useState(false);
  const [imgMsg, setImgMsg] = useState<"" | "copiedTop10" | "copiedFull" | "downloaded">("");

  const [query, setQuery] = useState("");
  const [sector, setSector] = useState("All sectors");
  const [tier, setTier] = useState("All tiers");
  const [sortMode, setSortMode] = useState<"fit" | "swe">("fit");
  const [limit, setLimit] = useState(50);

  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const scoringStartedAt = useRef(0);

  const busy = status === "reading" || status === "scoring";

  useEffect(() => {
    if (status !== "scoring") return;
    const id = setInterval(
      () => setElapsed((Date.now() - scoringStartedAt.current) / 1000),
      100,
    );
    return () => clearInterval(id);
  }, [status]);

  const sectors = useMemo(
    () => ["All sectors", ...Array.from(new Set(COMPANIES.map((c) => c.sector))).sort()],
    [],
  );

  function pickFile(f: File | undefined) {
    if (!f) return;
    if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
      setError("Please upload a PDF resume.");
      setStatus("error");
      return;
    }
    if (f.size > 12 * 1024 * 1024) {
      setError("That PDF is over 12 MB — please upload a smaller one.");
      setStatus("error");
      return;
    }
    setFile(f);
    setError("");
    if (status === "error") setStatus("idle");
  }

  async function run(sample: boolean) {
    if (busy) return;
    if (!sample && !file) {
      setError("Upload your resume PDF first — or tap “Try the sample resume”.");
      setStatus("error");
      return;
    }
    setError("");
    setResult(null);
    scoringStartedAt.current = Date.now();
    setElapsed(0);
    try {
      let payload: Record<string, unknown> = { note: note.trim() || undefined };
      if (sample) {
        payload = { ...payload, sample: true };
        setStatus("scoring");
      } else {
        setStatus("reading");
        const pdfBase64 = await readBase64(file as File);
        payload = { ...payload, pdfBase64 };
        setStatus("scoring");
      }
      const res = await fetch("/api/rank", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({ error: "Unexpected response from server." }));
      if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status}).`);
      setResult(data as RankResponse);
      trackEvent("rank-completed");
      setStatus("done");
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      setStatus("error");
    }
  }

  function downloadCsv() {
    if (!result) return;
    const head = "fit_rank,company,swe_rank,tier,sector,fit_percent,score_0_4,confidence";
    const lines = result.results.map((c) =>
      [c.fitRank, `"${c.name}"`, c.rank, c.tier, `"${c.sector}"`, c.percent, c.score.toFixed(2), c.confidence.toFixed(3)].join(","),
    );
    const blob = new Blob([[head, ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "swe-tier-rank-my-resume.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copyTop10() {
    if (!result) return;
    const text = result.results
      .slice(0, 10)
      .map((c, i) => `${i + 1}. ${c.name} — ${c.percent}% fit (SWE #${c.rank}, Tier ${c.tier})`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  }

  function drawTop10Row(
    ctx: CanvasRenderingContext2D,
    c: RankedCompany,
    i: number,
    y: number,
    img: HTMLImageElement | null,
    W: number,
    PAD: number,
  ) {
    const rowH = 86;
    ctx.textBaseline = "middle";
    ctx.fillStyle = i === 0 ? "#161B10" : "#121216";
    rr(ctx, PAD, y, W - PAD * 2, rowH, 18);
    ctx.fill();
    ctx.strokeStyle = i === 0 ? "#33401F" : "#232328";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = i === 0 ? "#BEF264" : "#71717A";
    ctx.font = "700 36px 'Space Grotesk', sans-serif";
    ctx.fillText(String(i + 1), PAD + 26, y + rowH / 2 + 2);
    drawLogoTile(ctx, img, c.name, PAD + 84, y + 16, 54);
    const tx = PAD + 84 + 54 + 20;
    ctx.font = "600 28px Inter, sans-serif";
    ctx.fillStyle = "#FAFAFA";
    ctx.fillText(truncateToWidth(ctx, c.name, 520), tx, y + 34);
    ctx.fillStyle = "#8E8E96";
    ctx.font = "400 20px Inter, sans-serif";
    ctx.fillText(`SWE #${c.rank} · Tier ${c.tier} · ${c.sector} · ${c.based}`, tx, y + 62);
    const bx = W - PAD - 330;
    const bw = 196;
    const by = y + rowH / 2 - 5;
    ctx.fillStyle = "#26262B";
    rr(ctx, bx, by, bw, 10, 5);
    ctx.fill();
    ctx.fillStyle = barColorFor(c.percent);
    rr(ctx, bx, by, Math.max(10, (bw * c.percent) / 100), 10, 5);
    ctx.fill();
    ctx.fillStyle = i === 0 ? "#D9F99D" : "#FAFAFA";
    ctx.font = "700 30px 'Space Grotesk', sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`${c.percent.toFixed(1)}%`, W - PAD - 24, y + rowH / 2 + 2);
    ctx.textAlign = "left";
  }

  async function renderTop10Canvas(): Promise<HTMLCanvasElement> {
    const rows = result?.results.slice(0, 10) ?? [];
    const logos = await Promise.all(rows.map((c) => loadLogo(c.logo)));
    const W = 1240;
    const PAD = 56;
    const rowH = 86;
    const rowGap = 10;
    const headerH = 158;
    const footerH = 58;
    const H = PAD + headerH + rows.length * (rowH + rowGap) + footerH + PAD;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable in this browser.");

    ctx.fillStyle = "#0B0B0E";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#26262B";
    ctx.lineWidth = 2;
    rr(ctx, 2, 2, W - 4, H - 4, 28);
    ctx.stroke();

    // Header badge + wordmark
    ctx.fillStyle = "#BEF264";
    rr(ctx, PAD, PAD, 46, 46, 12);
    ctx.fill();
    ctx.fillStyle = "#09090B";
    ctx.font = "700 25px 'Space Grotesk', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("S↗", PAD + 23, PAD + 25);
    ctx.textAlign = "left";
    ctx.fillStyle = "#F4F4F5";
    ctx.font = "600 26px 'Space Grotesk', sans-serif";
    ctx.fillText("SWE TIER RANK", PAD + 64, PAD + 24);

    // Title + subtitle
    const titleY = PAD + 104;
    ctx.fillStyle = "#FAFAFA";
    ctx.font = "700 56px 'Space Grotesk', sans-serif";
    ctx.fillText("My Top 10 fits", PAD, titleY);
    ctx.fillStyle = "#A1A1AA";
    ctx.font = "400 25px Inter, sans-serif";
    ctx.fillText("Ranked against the Top 250 companies on SWE Tier List · Gemini Decision 1", PAD, titleY + 46);

    rows.forEach((c, i) => drawTop10Row(ctx, c, i, PAD + headerH + i * (rowH + rowGap), logos[i], W, PAD));

    // Footer
    ctx.fillStyle = "#63636B";
    ctx.font = "400 19px 'JetBrains Mono', monospace";
    ctx.fillText(
      "Scored by Gemini Decision 1 in one pass · 254 questions · Data: swetierlist.com Top 250",
      PAD,
      H - PAD + 6,
    );
    return canvas;
  }

  function downloadBlob(blob: Blob, name = "my-top-10-fit.png") {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  function flashImgMsg(msg: "copiedTop10" | "copiedFull" | "downloaded") {
    setImgMsg(msg);
    setTimeout(() => setImgMsg(""), 2600);
  }

  async function copyTop10AsImage() {
    if (!result || imgBusy) return;
    setImgBusy(true);
    try {
      const canvas = await renderTop10Canvas();
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      if (!blob) throw new Error("Could not render the image.");
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        flashImgMsg("copiedTop10");
        trackEvent("top10-image-copied");
      } catch {
        downloadBlob(blob);
        flashImgMsg("downloaded");
      }
    } catch {
      setError("Could not create the Top 10 image in this browser.");
      setStatus("error");
    } finally {
      setImgBusy(false);
    }
  }

  async function renderFullCardCanvas(): Promise<HTMLCanvasElement> {
    const r = result;
    if (!r) throw new Error("No ranking to render.");
    const rows = r.results;
    const top10 = rows.slice(0, 10);
    const logos = await Promise.all(top10.map((c) => loadLogo(c.logo)));
    const archEntriesFull = Object.entries(r.archetype.probabilities).sort((a, b) => b[1] - a[1]);

    const W = 1240;
    const PAD = 56;
    const headerH = 158;
    const tileH = 184;
    const tileGap = 16;
    const tileW = (W - PAD * 2 - tileGap * 3) / 4;
    const archRowH = 36;
    const topRowH = 86;
    const topRowGap = 10;
    const H =
      PAD +
      headerH +
      tileH +
      44 +
      30 +
      archEntriesFull.length * archRowH +
      36 +
      34 +
      10 * (topRowH + topRowGap) +
      20 +
      58 +
      PAD;

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable in this browser.");

    ctx.fillStyle = "#0B0B0E";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#26262B";
    ctx.lineWidth = 2;
    rr(ctx, 2, 2, W - 4, H - 4, 28);
    ctx.stroke();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    // Header
    ctx.fillStyle = "#BEF264";
    rr(ctx, PAD, PAD, 46, 46, 12);
    ctx.fill();
    ctx.fillStyle = "#09090B";
    ctx.font = "700 25px 'Space Grotesk', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("S↗", PAD + 23, PAD + 25);
    ctx.textAlign = "left";
    ctx.fillStyle = "#F4F4F5";
    ctx.font = "600 26px 'Space Grotesk', sans-serif";
    ctx.fillText("SWE TIER RANK", PAD + 64, PAD + 24);
    const titleY = PAD + 104;
    ctx.fillStyle = "#FAFAFA";
    ctx.font = "700 56px 'Space Grotesk', sans-serif";
    ctx.fillText("My full fit ranking", PAD, titleY);
    ctx.fillStyle = "#A1A1AA";
    ctx.font = "400 25px Inter, sans-serif";
    ctx.fillText(
      `${r.source === "sample" ? "Sample resume" : "My resume"} · scored against the Top 250 on SWE Tier List · Gemini Decision 1`,
      PAD,
      titleY + 46,
    );

    const sectionTitle = (text: string, yy: number) => {
      ctx.font = "600 30px 'Space Grotesk', sans-serif";
      ctx.fillStyle = "#FAFAFA";
      ctx.fillText(text, PAD, yy);
    };
    const tile = (x: number, title: string, first: boolean, tilesY: number) => {
      ctx.fillStyle = first ? "#161B10" : "#121216";
      rr(ctx, x, tilesY, tileW, tileH, 18);
      ctx.fill();
      ctx.strokeStyle = first ? "#33401F" : "#232328";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.font = "600 17px 'JetBrains Mono', monospace";
      ctx.fillStyle = first ? "#D9F99D" : "#71717A";
      ctx.fillText(title, x + 20, tilesY + 28);
    };
    const bar = (x: number, y: number, w: number, h: number, pct: number) => {
      ctx.fillStyle = "#26262B";
      rr(ctx, x, y, w, h, h / 2);
      ctx.fill();
      ctx.fillStyle = barColorFor(pct);
      rr(ctx, x, y, Math.max(h, (w * pct) / 100), h, h / 2);
      ctx.fill();
    };

    let y = PAD + headerH;
    const top = rows[0];

    // Summary tiles
    tile(PAD, "TOP MATCH", true, y);
    drawLogoTile(ctx, logos[0], top.name, PAD + 20, y + 52, 54);
    ctx.font = "600 25px Inter, sans-serif";
    ctx.fillStyle = "#FAFAFA";
    wrapLines(ctx, truncateToWidth(ctx, top.name, 10000), tileW - 106, 2).forEach((line, li) => {
      ctx.fillText(truncateToWidth(ctx, line, tileW - 106), PAD + 88, y + 66 + li * 28);
    });
    ctx.font = "700 38px 'Space Grotesk', sans-serif";
    ctx.fillStyle = "#D9F99D";
    ctx.fillText(`${top.percent.toFixed(1)}%`, PAD + 20, y + 150);
    ctx.font = "400 18px Inter, sans-serif";
    ctx.fillStyle = "#8E8E96";
    ctx.fillText(`SWE #${top.rank} · Tier ${top.tier}`, PAD + 20, y + 172);

    tile(PAD + (tileW + tileGap) * 1, "OVERALL STRENGTH", false, y);
    {
      const x = PAD + (tileW + tileGap) * 1;
      ctx.font = "700 46px 'Space Grotesk', sans-serif";
      ctx.fillStyle = "#FAFAFA";
      ctx.fillText(`${r.overall.percent.toFixed(1)}%`, x + 20, y + 88);
      bar(x + 20, y + 120, tileW - 40, 10, r.overall.percent);
      ctx.font = "400 17px Inter, sans-serif";
      ctx.fillStyle = "#8E8E96";
      ctx.fillText(`${r.overall.score.toFixed(2)} / 4 expected score`, x + 20, y + 152);
    }

    tile(PAD + (tileW + tileGap) * 2, "BEST ARCHETYPE", false, y);
    {
      const x = PAD + (tileW + tileGap) * 2;
      ctx.font = "600 27px Inter, sans-serif";
      ctx.fillStyle = "#FAFAFA";
      const label = ARCHETYPE_LABELS[r.archetype.choice] ?? r.archetype.choice;
      wrapLines(ctx, label, tileW - 40, 2).forEach((line, li) => {
        ctx.fillText(line, x + 20, y + 66 + li * 32);
      });
      ctx.font = "400 17px Inter, sans-serif";
      ctx.fillStyle = "#8E8E96";
      ctx.fillText(`${(r.archetype.confidence * 100).toFixed(0)}% confidence`, x + 20, y + 152);
    }

    tile(PAD + (tileW + tileGap) * 3, "SCREEN SIGNALS", false, y);
    {
      const x = PAD + (tileW + tileGap) * 3;
      const signal = (label: string, val: number, gy: number) => {
        ctx.font = "500 19px Inter, sans-serif";
        ctx.fillStyle = "#E4E4E7";
        ctx.fillText(label, x + 20, gy);
        ctx.font = "600 19px 'JetBrains Mono', monospace";
        ctx.textAlign = "right";
        ctx.fillText(`${(val * 100).toFixed(0)}%`, x + tileW - 20, gy);
        ctx.textAlign = "left";
        bar(x + 20, gy + 14, tileW - 40, 9, val * 100);
      };
      signal("Passes screens", r.signals.interviewReady, y + 62);
      signal("Elite signal", r.signals.eliteSignal, y + 124);
    }
    y += tileH + 44;

    // Archetype probabilities
    sectionTitle("Archetype probabilities", y + 15);
    y += 30;
    archEntriesFull.forEach(([key, p], i) => {
      const ry = y + i * archRowH;
      const chosen = key === r.archetype.choice;
      ctx.font = chosen ? "600 22px Inter, sans-serif" : "400 22px Inter, sans-serif";
      ctx.fillStyle = chosen ? "#FAFAFA" : "#A1A1AA";
      ctx.fillText(truncateToWidth(ctx, ARCHETYPE_LABELS[key] ?? key, 360), PAD, ry + archRowH / 2);
      bar(PAD + 392, ry + archRowH / 2 - 6, 504, 12, p * 100);
      ctx.font = "600 22px Inter, sans-serif";
      ctx.fillStyle = "#E4E4E7";
      ctx.textAlign = "right";
      ctx.fillText(`${(p * 100).toFixed(1)}%`, W - PAD - 24, ry + archRowH / 2);
      ctx.textAlign = "left";
    });
    y += archEntriesFull.length * archRowH + 36;

    // Top 10
    sectionTitle("Top 10 fits", y + 17);
    y += 34;
    top10.forEach((c, i) => {
      drawTop10Row(ctx, c, i, y + i * (topRowH + topRowGap), logos[i], W, PAD);
    });
    y += 10 * (topRowH + topRowGap) + 36;

    // Footer
    ctx.fillStyle = "#63636B";
    ctx.font = "400 19px 'JetBrains Mono', monospace";
    ctx.fillText(
      "Scored by Gemini Decision 1 in one pass · 254 questions · Data: swetierlist.com Top 250",
      PAD,
      H - PAD + 6,
    );
    return canvas;
  }

  async function copyFullCardAsImage() {
    if (!result || imgBusy) return;
    setImgBusy(true);
    try {
      const canvas = await renderFullCardCanvas();
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
      if (!blob) throw new Error("Could not render the image.");
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        flashImgMsg("copiedFull");
        trackEvent("full-card-image-copied");
      } catch {
        downloadBlob(blob, "my-full-fit-ranking.png");
        flashImgMsg("downloaded");
      }
    } catch {
      setError("Could not create the full ranking image in this browser.");
      setStatus("error");
    } finally {
      setImgBusy(false);
    }
  }

  async function downloadFullCardAsImage() {
    if (!result || imgBusy) return;
    setImgBusy(true);
    try {
      const canvas = await renderFullCardCanvas();
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
      if (!blob) throw new Error("Could not render the image.");
      downloadBlob(blob, "my-full-fit-ranking.png");
      flashImgMsg("downloaded");
    } catch {
      setError("Could not create the full ranking image in this browser.");
      setStatus("error");
    } finally {
      setImgBusy(false);
    }
  }

  const filtered = useMemo(() => {
    if (!result) return [];
    let rows = result.results.filter(
      (c) =>
        (tier === "All tiers" || c.tier === tier) &&
        (sector === "All sectors" || c.sector === sector) &&
        (c.name.toLowerCase().includes(query.toLowerCase()) || c.sector.toLowerCase().includes(query.toLowerCase())),
    );
    if (sortMode === "swe") rows = [...rows].sort((a, b) => a.rank - b.rank);
    return rows.slice(0, limit);
  }, [result, query, sector, tier, sortMode, limit]);

  const top = result?.results[0];
  const overallPct = result?.overall.percent ?? 0;
  const archEntries = result
    ? Object.entries(result.archetype.probabilities).sort((a, b) => b[1] - a[1])
    : [];

  const steps = [
    { label: "Reading your PDF natively (no OCR step)", done: status === "scoring" || status === "done", active: status === "reading" },
    { label: "Scoring fit against all 250 companies in one pass", done: status === "done", active: status === "scoring" },
    { label: "Ranking, archetype + screen signals", done: status === "done", active: false },
  ];

  return (
    <div className="flex min-h-full flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#09090b]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime-300 font-display text-lg font-bold text-zinc-950">
              S↗
            </div>
            <div className="leading-tight">
              <p className="font-display text-[15px] font-semibold tracking-tight">SWE TIER RANK</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">Top 250 · fit checker</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="https://swetierlist.com"
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] font-medium text-zinc-200 transition hover:bg-white/10"
            >
              swetierlist.com ↗
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6">
        {/* Hero */}
        <section className="animate-rise pb-10 pt-14 text-center sm:pt-20">
          <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-lime-300">
            Gemini Decisions API · one pass · calibrated probabilities
          </p>
          <h1 className="mx-auto mt-5 max-w-3xl font-display text-5xl font-semibold leading-[1.02] tracking-tight sm:text-7xl">
            Where does your <span className="text-lime-300">resume</span> rank?
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            Drop in your PDF. Gemini Decision 1 scores how strongly you fit each of the{" "}
            <span className="font-semibold text-zinc-100">Top 250 companies on SWE Tier List</span> — 250
            independent score questions, answered together in a single request.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] text-zinc-400">
            {["250 companies", "254 questions / request", "PDF-native input", "0 output tokens billed"].map((s) => (
              <span key={s} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5">
                {s}
              </span>
            ))}
          </div>
        </section>

        {/* Upload */}
        <section className="mx-auto max-w-3xl pb-6">
          <div className="rounded-3xl border border-white/10 bg-[#101013] p-5 shadow-2xl shadow-black/50 sm:p-7">
            <div
              role="button"
              tabIndex={0}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                pickFile(e.dataTransfer.files?.[0]);
              }}
              className={`cursor-pointer rounded-2xl border-2 border-dashed px-6 py-9 text-center transition ${
                dragOver
                  ? "border-lime-300 bg-lime-300/[0.06]"
                  : "border-white/15 bg-white/[0.02] hover:border-white/30"
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0])}
              />
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-lime-300/15 text-lime-300">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <path d="m17 8-5-5-5 5" />
                  <path d="M12 3v12" />
                </svg>
              </div>
              {file ? (
                <div className="mt-4">
                  <p className="font-medium text-zinc-100">{file.name}</p>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500">
                    {(file.size / 1024 / 1024).toFixed(2)} MB · PDF · ready to rank
                  </p>
                </div>
              ) : (
                <div className="mt-4">
                  <p className="font-medium text-zinc-100">Drag &amp; drop your resume PDF</p>
                  <p className="mt-1 text-sm text-zinc-500">or click to browse · max 12 MB · sent only to Gemini Decisions API, never stored</p>
                </div>
              )}
            </div>

            <div className="mt-5">
              <label htmlFor="note" className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500">
                Optional — dream role / focus
              </label>
              <input
                id="note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder='e.g. "Quant trading in New York" or "AI infra, remote" — leave blank for a general ranking'
                className="mt-2 w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition focus:border-lime-300/60"
              />
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <button
                onClick={() => run(false)}
                disabled={busy}
                className="flex-1 rounded-xl bg-lime-300 px-6 py-3.5 font-display text-[15px] font-semibold text-zinc-950 transition hover:bg-lime-200 disabled:cursor-wait disabled:opacity-60"
              >
                {status === "scoring" ? "Scoring 250 companies…" : status === "reading" ? "Reading PDF…" : "Rank my resume →"}
              </button>
              <button
                onClick={() => run(true)}
                disabled={busy}
                className="rounded-xl border border-white/15 bg-white/[0.04] px-6 py-3.5 font-display text-[15px] font-medium text-zinc-100 transition hover:bg-white/10 disabled:opacity-60"
              >
                Try sample resume
              </button>
            </div>

            {status === "error" && error && (
              <div className="mt-5 rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            )}

            {busy && (
              <div className="mt-6 space-y-2.5 rounded-2xl border border-white/10 bg-black/40 p-4">
                {steps.map((s, i) => (
                  <div key={s.label} className="flex items-center gap-3 text-sm">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] ${
                        s.done
                          ? "border-lime-300 bg-lime-300 text-zinc-950"
                          : s.active
                            ? "border-lime-300 text-lime-300"
                            : "border-white/20 text-zinc-600"
                      }`}
                    >
                      {s.done ? "✓" : i + 1}
                    </span>
                    <span className={s.done || s.active ? "text-zinc-200" : "text-zinc-500"}>{s.label}</span>
                    {s.active && <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-lime-300" />}
                  </div>
                ))}
                <p className="pt-1 font-mono text-[11px] text-zinc-500">
                  elapsed {elapsed.toFixed(1)}s · one Decisions request with 254 questions (150–250 ms model time typical; PDF + queue may add a few seconds)
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Results */}
        {result && top && (
          <section ref={resultsRef} className="animate-rise scroll-mt-24 pb-16 pt-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Your fit ranking</h2>
                <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                  {result.source === "sample" ? "Sample resume" : "Your PDF"} · {(result.elapsedMs / 1000).toFixed(1)}s ·{" "}
                  {result.usage.totalInputTokens?.toLocaleString() ?? "—"} input tokens · 0 output tokens
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={copyFullCardAsImage}
                  disabled={imgBusy}
                  className="rounded-full bg-lime-300 px-4 py-2 text-[13px] font-semibold text-zinc-950 transition hover:bg-lime-200 disabled:opacity-60"
                >
                  {imgBusy ? "Rendering…" : imgMsg === "copiedFull" ? "Image copied ✓" : "Copy full card as image"}
                </button>
                <button
                  onClick={downloadFullCardAsImage}
                  disabled={imgBusy}
                  className="rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-[13px] font-medium transition hover:bg-white/10 disabled:opacity-60"
                >
                  Full PNG ↓
                </button>
                <button
                  onClick={copyTop10AsImage}
                  disabled={imgBusy}
                  className="rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-[13px] font-medium transition hover:bg-white/10 disabled:opacity-60"
                >
                  {imgMsg === "copiedTop10" ? "Copied ✓" : "Copy Top 10 as image"}
                </button>
                <button
                  onClick={copyTop10}
                  className="rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-[13px] font-medium transition hover:bg-white/10"
                >
                  {copied ? "Copied ✓" : "Copy Top 10"}
                </button>
                <button
                  onClick={downloadCsv}
                  className="rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-[13px] font-medium transition hover:bg-white/10"
                >
                  Download CSV
                </button>
                {imgMsg === "downloaded" && (
                  <span className="font-mono text-[11px] text-lime-300">PNG downloaded ✓</span>
                )}
              </div>
            </div>

            {/* Summary cards */}
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-lime-300/25 bg-lime-300/[0.06] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-lime-300">Top match</p>
                <div className="mt-3 flex items-center gap-3">
                  <CompanyLogo c={top} size="h-12 w-12" />
                  <div className="min-w-0">
                    <p className="truncate font-display text-xl font-semibold">{top.name}</p>
                    <p className="text-[13px] text-zinc-400">
                      SWE <TierBadge tier={top.tier} /> #{top.rank} · {top.sector}
                    </p>
                  </div>
                </div>
                <p className="mt-4 font-display text-4xl font-semibold text-lime-200">
                  {top.percent.toFixed(0)}% <span className="text-base font-normal text-zinc-400">fit</span>
                </p>
                <p className="mt-1 text-[13px] text-zinc-400">{verdict(top.percent)} · confidence {(top.confidence * 100).toFixed(0)}%</p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#101013] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">Overall strength</p>
                <p className="mt-3 font-display text-4xl font-semibold">
                  {overallPct.toFixed(0)}%
                </p>
                <div className="mt-3">
                  <FitBar percent={overallPct} tall />
                </div>
                <p className="mt-3 text-[13px] text-zinc-400">
                  {result.overall.score.toFixed(2)} / 4 expected score · generic competitive SWE bar
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#101013] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">Best archetype</p>
                <p className="mt-3 font-display text-xl font-semibold leading-snug">
                  {ARCHETYPE_LABELS[result.archetype.choice] ?? result.archetype.choice}
                </p>
                <p className="mt-2 text-[13px] text-zinc-400">
                  {(result.archetype.confidence * 100).toFixed(0)}% confidence from the choice question
                </p>
                {archEntries[1] && (
                  <p className="mt-1 text-[13px] text-zinc-500">
                    runner-up: {ARCHETYPE_LABELS[archEntries[1][0]] ?? archEntries[1][0]} ({(archEntries[1][1] * 100).toFixed(0)}%)
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#101013] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">Screen signals</p>
                <div className="mt-3 space-y-3 text-[13px]">
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="text-zinc-300">Passes resume screens</span>
                      <span className="font-mono text-zinc-400">{(result.signals.interviewReady * 100).toFixed(0)}%</span>
                    </div>
                    <FitBar percent={result.signals.interviewReady * 100} />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="text-zinc-300">Elite S-tier signal</span>
                      <span className="font-mono text-zinc-400">{(result.signals.eliteSignal * 100).toFixed(0)}%</span>
                    </div>
                    <FitBar percent={result.signals.eliteSignal * 100} />
                  </div>
                </div>
              </div>
            </div>

            {/* Top 10 + archetypes */}
            <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
              <div className="rounded-2xl border border-white/10 bg-[#101013] p-5 sm:p-6">
                <h3 className="font-display text-lg font-semibold">Top 10 fits</h3>
                <ol className="mt-4 space-y-1">
                  {result.results.slice(0, 10).map((c, i) => (
                    <li
                      key={c.slug}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${i === 0 ? "bg-lime-300/[0.07]" : "hover:bg-white/[0.03]"}`}
                    >
                      <span className={`w-8 shrink-0 font-display text-xl font-semibold ${i === 0 ? "text-lime-300" : "text-zinc-500"}`}>
                        {i + 1}
                      </span>
                      <CompanyLogo c={c} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium">
                          <a href={`https://swetierlist.com/company/${c.slug}`} target="_blank" rel="noreferrer" className="hover:text-lime-200">
                            {c.name}
                          </a>{" "}
                          <span className="ml-1 align-middle">
                            <TierBadge tier={c.tier} />
                          </span>
                        </p>
                        <p className="truncate text-[12px] text-zinc-500">
                          SWE #{c.rank} · {c.sector} · {c.based}
                          {c.movement > 3 && <span className="ml-2 text-lime-300">▲ {c.movement} vs SWE rank</span>}
                        </p>
                      </div>
                      <div className="w-28 shrink-0 sm:w-36">
                        <FitBar percent={c.percent} />
                      </div>
                      <span className="w-12 shrink-0 text-right font-display text-[15px] font-semibold">
                        {c.percent.toFixed(0)}%
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#101013] p-5 sm:p-6">
                <h3 className="font-display text-lg font-semibold">Archetype probabilities</h3>
                <p className="mt-1 text-[12px] text-zinc-500">One choice question over 8 archetypes, same pass.</p>
                <div className="mt-4 space-y-3">
                  {archEntries.map(([key, p]) => (
                    <div key={key}>
                      <div className="mb-1 flex items-center justify-between text-[13px]">
                        <span className={key === result.archetype.choice ? "font-medium text-zinc-100" : "text-zinc-400"}>
                          {ARCHETYPE_LABELS[key] ?? key}
                        </span>
                        <span className="font-mono text-[11px] text-zinc-500">{(p * 100).toFixed(1)}%</span>
                      </div>
                      <FitBar percent={p * 100} />
                    </div>
                  ))}
                </div>
                <p className="mt-5 rounded-xl border border-white/10 bg-black/40 p-3 text-[12px] leading-relaxed text-zinc-500">
                  Scores are Gemini Decision 1 expected rubric values (0–4) converted to %. They rank fit — they are
                  not interview guarantees.
                </p>
              </div>
            </div>

            {/* Explorer */}
            <div className="mt-4 rounded-2xl border border-white/10 bg-[#101013]">
              <div className="border-b border-white/10 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-lg font-semibold">All 250 companies</h3>
                  <p className="font-mono text-[11px] text-zinc-500">
                    showing {filtered.length} · sorted by {sortMode === "fit" ? "your fit" : "SWE rank"}
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search company or sector…"
                    className="min-w-[180px] flex-1 rounded-xl border border-white/10 bg-black/40 px-4 py-2.5 text-sm outline-none transition placeholder:text-zinc-600 focus:border-lime-300/60"
                  />
                  <select
                    value={sector}
                    onChange={(e) => setSector(e.target.value)}
                    className="rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-zinc-200 outline-none focus:border-lime-300/60"
                  >
                    {sectors.map((s) => (
                      <option key={s} value={s} className="bg-zinc-900">
                        {s}
                      </option>
                    ))}
                  </select>
                  <div className="flex overflow-hidden rounded-xl border border-white/10">
                    {(["fit", "swe"] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => setSortMode(m)}
                        className={`px-3.5 py-2.5 text-[13px] font-medium transition ${
                          sortMode === m ? "bg-lime-300 text-zinc-950" : "bg-black/40 text-zinc-300 hover:bg-white/10"
                        }`}
                      >
                        {m === "fit" ? "Best fit" : "SWE rank"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {["All tiers", "S", "A", "B"].map((t) => (
                    <button
                      key={t}
                      onClick={() => setTier(t)}
                      className={`rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition ${
                        tier === t
                          ? "border-lime-300/60 bg-lime-300/15 text-lime-200"
                          : "border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-100"
                      }`}
                    >
                      {t === "All tiers" ? "All tiers" : `Tier ${t}`}
                    </button>
                  ))}
                  <span className="mx-1 hidden h-6 w-px bg-white/10 sm:block" />
                  {[25, 50, 250].map((n) => (
                    <button
                      key={n}
                      onClick={() => setLimit(n)}
                      className={`rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition ${
                        limit === n
                          ? "border-lime-300/60 bg-lime-300/15 text-lime-200"
                          : "border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-100"
                      }`}
                    >
                      Top {n}
                    </button>
                  ))}
                </div>
              </div>

              <ol className="nice-scroll max-h-[720px] overflow-y-auto p-2 sm:p-3">
                {filtered.map((c) => (
                  <li
                    key={c.slug}
                    className="grid grid-cols-[2.2rem_1fr_auto] items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-white/[0.03] sm:grid-cols-[2.4rem_1fr_9rem_7rem_4.5rem]"
                  >
                    <span className="font-mono text-[13px] text-zinc-500">#{c.fitRank}</span>
                    <div className="flex min-w-0 items-center gap-3">
                      <CompanyLogo c={c} size="h-8 w-8" />
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium">
                          <a href={`https://swetierlist.com/company/${c.slug}`} target="_blank" rel="noreferrer" className="hover:text-lime-200">
                            {c.name}
                          </a>
                        </p>
                        <p className="truncate text-[11px] text-zinc-500">
                          {c.sector} · {c.stage} · {c.based} · {c.valuation}
                        </p>
                      </div>
                    </div>
                    <div className="hidden items-center gap-2 sm:flex">
                      <TierBadge tier={c.tier} />
                      <span className="font-mono text-[11px] text-zinc-400">SWE #{c.rank}</span>
                      {c.movement > 0 ? (
                        <span className="font-mono text-[11px] text-lime-300">▲{c.movement}</span>
                      ) : c.movement < 0 ? (
                        <span className="font-mono text-[11px] text-rose-300">▼{Math.abs(c.movement)}</span>
                      ) : (
                        <span className="font-mono text-[11px] text-zinc-600">—</span>
                      )}
                    </div>
                    <div className="hidden sm:block">
                      <FitBar percent={c.percent} />
                    </div>
                    <div className="text-right">
                      <span className="font-display text-[15px] font-semibold">{c.percent.toFixed(0)}%</span>
                      <span className="block text-[10px] text-zinc-600">{verdict(c.percent)}</span>
                    </div>
                  </li>
                ))}
                {filtered.length === 0 && (
                  <li className="px-4 py-10 text-center text-sm text-zinc-500">No companies match those filters.</li>
                )}
              </ol>
            </div>
          </section>
        )}

        {/* How it works */}
        <section className="mx-auto max-w-3xl pb-16 pt-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                n: "01",
                t: "Top 250, scraped live",
                d: "Ranks, tiers, sectors and logos come from swetierlist.com's daily head-to-head voting list.",
              },
              {
                n: "02",
                t: "PDF goes straight in",
                d: "Gemini Decision 1 reads PDFs natively in the Decisions API input — no OCR or text extraction step to break.",
              },
              {
                n: "03",
                t: "254 questions, one pass",
                d: "One score question per company plus an archetype choice and screen signals. Probabilities come back calibrated, with zero output tokens.",
              },
            ].map((x) => (
              <div key={x.n} className="rounded-2xl border border-white/10 bg-[#101013] p-5">
                <p className="font-mono text-[11px] text-lime-300">{x.n}</p>
                <h3 className="mt-2 font-display font-semibold">{x.t}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">{x.d}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 py-8">
        <div className="mx-auto max-w-6xl px-4 text-center sm:px-6">
          <p className="text-[12px] leading-relaxed text-zinc-600">
            Unofficial project. Company data and logos from{" "}
            <a href="https://swetierlist.com" target="_blank" rel="noreferrer" className="text-zinc-400 underline underline-offset-2 hover:text-lime-200">
              SWE Tier List
            </a>
            . Fit scores are Gemini Decision 1 probabilities over your resume — a ranking signal, not a hiring
            prediction. Your PDF is processed by the Gemini API in real time and is not stored by this app.
          </p>
          <p className="mt-2 font-mono text-[11px] text-zinc-700">POST /v1beta/decisions · model gemini-decision-1 · Next.js</p>
        </div>
      </footer>
    </div>
  );
}

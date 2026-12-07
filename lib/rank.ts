import companiesJson from "@/data/companies.json";

export interface Company {
  rank: number;
  tier: string;
  slug: string;
  name: string;
  logo: string;
  sector: string;
  stage: string;
  based: string;
  valuation: string;
}

export const COMPANIES: Company[] = companiesJson as Company[];

export interface RankedCompany extends Company {
  fitRank: number;
  score: number; // 0..4 expected score
  percent: number; // 0..100
  confidence: number;
  movement: number; // SWE rank - fitRank (positive = climbs)
}

export interface RankResponse {
  results: RankedCompany[];
  archetype: { choice: string; confidence: number; probabilities: Record<string, number> };
  overall: { score: number; percent: number; confidence: number };
  signals: { interviewReady: number; eliteSignal: number };
  usage: { totalInputTokens?: number; totalTokens?: number };
  elapsedMs: number;
  source: "pdf" | "sample";
}

export const FIT_CRITERIA = [
  "No relevant overlap",
  "Weak: generic experience, little transfers",
  "Plausible: fundamentals ok, missing core quals",
  "Strong match: likely to pass screen, interview well",
  "Exceptional standout fit for this company",
];

/** Full rubric, sent once in the shared input instead of repeated 250x in criteria. */
export const FIT_RUBRIC =
  "Fit score rubric used by every company question: 0 = no relevant overlap with what that company hires SWEs for. 1 = generic software experience, little transfers. 2 = relevant fundamentals but missing key qualifications/depth/domain evidence. 3 = closely matches the company's hiring profile; likely to pass screen and interview well. 4 = exceptional, standout evidence tailored almost exactly to that company (top-tier employers, projects, or research).";

export const ARCHETYPE_CRITERIA: Record<string, string> = {
  quant_trading: "Quantitative trading, HFT, market making: C++/OCaml/Rust, low-latency, probability, competitive programming or trading internships.",
  ai_research: "AI research engineering: model research, training, evals, papers, ML research systems at labs.",
  ml_engineering: "Applied ML engineering: shipping ML features, inference, ranking/recommendation, LLM products in production.",
  backend_infra: "Backend and infrastructure: distributed systems, databases, cloud, platform, reliability at scale.",
  frontend_product: "Frontend and product engineering: web apps, design engineering, React/TypeScript, consumer product.",
  security: "Security engineering: appsec, detection, cryptography, security tooling or research.",
  hardware_systems: "Hardware-adjacent systems: compilers, kernels, embedded, robotics, chips, performance engineering.",
  generalist: "Generalist software engineer whose experience does not strongly point to one archetype above.",
};

export function fitKey(index: number): string {
  return `fit_${String(index + 1).padStart(3, "0")}`;
}

export function buildQuestions() {
  const questions: Record<string, unknown> = {};
  COMPANIES.forEach((c, i) => {
    questions[fitKey(i)] = {
      type: "score",
      instructions: `How strong a fit is this candidate for ${c.name} (${c.sector}, ${c.stage}, ${c.based}, Tier ${c.tier}, SWE #${c.rank}) as a SWE? Judge resume evidence only.`,
      criteria: FIT_CRITERIA,
    };
  });
  questions.overall_strength = {
    type: "score",
    instructions:
      "How strong is this candidate overall as a software engineer for competitive tech hiring, based only on resume evidence (experience quality, projects, technical depth, seniority signals)?",
    criteria: FIT_CRITERIA,
  };
  questions.archetype = {
    type: "choice",
    instructions: "Which single engineering archetype best describes this candidate's resume?",
    criteria: ARCHETYPE_CRITERIA,
  };
  questions.interview_ready = {
    type: "noul",
    instructions:
      "Would this resume likely pass a resume screen for a software engineering role at a competitive top tech company today, without referrals?",
    criteria: {
      true_description: "Clear evidence of relevant experience, skills and impact that would pass most screens.",
      false_description: "Missing, vague, or insufficient evidence; would likely be screened out at competitive firms.",
    },
  };
  questions.elite_signal = {
    type: "noul",
    instructions:
      "Does this resume contain elite signals (top-tier prior employers, exceptional research, olympiad/ICPC-level achievements, or standout shipped systems) that make it likely to stand out at S-tier companies?",
  };
  return questions;
}

export const SAMPLE_RESUME = `MAYA CHEN — maya.chen@example.com — San Francisco
Software Engineer, ML Systems & Low-Latency Infrastructure

SUMMARY
MIT Computer Science & Mathematics (2024). Built production ML inference and low-latency trading-adjacent systems. Jane Street internship (OCaml, options pricing research tools). ICPC World Finals team (2023), Putnam top 100.

EXPERIENCE
Software Engineer — Scale AI (2024–present)
- Built batch and streaming inference pipeline serving 40M daily requests; cut p99 latency from 380ms to 95ms via Rust services, caching, and model quantization (FP8).
- Led evaluation infra for LLM fine-tuning data: distributed data loaders in PyTorch + Ray over 12k GPUs-hours/week; improved data quality metrics 23%.
- Shipped ranking features for RLHF data platform used by frontier labs.

Software Engineering Intern — Jane Street (Summer 2023)
- OCaml tooling for options market-making backtests; profiled and optimized parser 6x.
- Built internal dashboards (TypeScript/React) for traders; adopted by 3 desks.

PROJECTS
- Open-source: minference — fast speculative decoding serving layer (2.1k GitHub stars), written in Rust + CUDA kernels.
- Built a chess engine from scratch in C++ (bitboards, NNUE eval), 2600 Elo self-play.
- Distributed key-value store (Raft consensus) in Go with linearizable reads.

SKILLS
Languages: Rust, C++, Python, OCaml, Go, TypeScript. ML: PyTorch, JAX, CUDA, Triton.
Systems: distributed systems, gRPC, Kafka, Kubernetes, Postgres, Redis.
Honors: ICPC World Finals 2023, MIT 5.0/5.0 major GPA, Jane Street Electronic Trading Challenge finalist.`;

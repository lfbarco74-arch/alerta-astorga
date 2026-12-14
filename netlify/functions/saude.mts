// Saúde do portal para um monitor externo (UptimeRobot ou similar): responde 200 quando tudo está em dia e 503 quando
// o motor (status.json, a cada 30 min) ou a grade PR/MS (grade.json, a cada ~3 h) ficam velhos demais, ou quando o
// armazenamento dos relatos não responde. Uso: /api/saude
import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

const DADOS = "https://raw.githubusercontent.com/lfbarco74-arch/alerta-astorga/dados/";
const LIMITE_MIN = { motor: 75, grade: 270 }; // 2 rodadas e meia do motor; grade de 3 h com folga de 1 h 30

async function idadeMin(arquivo: string): Promise<number | null> {
  try {
    const r = await fetch(`${DADOS}${arquivo}?t=${Math.floor(Date.now() / 60_000)}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = await r.json();
    const t = Date.parse(j?.gerado_em);
    return Number.isFinite(t) ? Math.round((Date.now() - t) / 60_000) : null;
  } catch { return null; }
}

export default async (_req: Request, _context: Context) => {
  const [motor, grade] = await Promise.all([idadeMin("status.json"), idadeMin("grade.json")]);
  let relatos = true;
  try { await getStore("relatos").list({ prefix: `r/${new Date().toISOString().slice(0, 10)}/` }); } catch { relatos = false; }
  const checagens = {
    motor: { ok: motor !== null && motor <= LIMITE_MIN.motor, idade_min: motor, limite_min: LIMITE_MIN.motor },
    grade: { ok: grade !== null && grade <= LIMITE_MIN.grade, idade_min: grade, limite_min: LIMITE_MIN.grade },
    relatos: { ok: relatos },
  };
  const ok = Object.values(checagens).every(c => c.ok);
  return Response.json({ ok, verificado_em: new Date().toISOString(), checagens }, {
    status: ok ? 200 : 503,
    headers: { "Cache-Control": "no-store", "Netlify-CDN-Cache-Control": "public, s-maxage=60" },
  });
};

export const config: Config = { path: "/api/saude", method: "GET" };

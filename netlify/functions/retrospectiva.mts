// Retrospectiva de 7 dias: o que estava previsto × o que as pessoas relataram, por quadrado da grade, em blocos de 6 h.
// Lê o arquivo da grade e dos avisos do INMET no branch "dados" (GitHub) e os relatos nos blobs (com o código
// do aparelho, que não sai daqui). Uma resposta para todos os quadrados, em cache de 15 min na CDN.
import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { aplicar } from "../lib/regras.mts";
import { montar, diasAte, inicioDia, dataBrt, H } from "../lib/retro.mts";

const DADOS = "https://raw.githubusercontent.com/lfbarco74-arch/alerta-astorga/dados/";

async function jsonl(url: string): Promise<any[]> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": "relatodotempo.com.br" } });
    if (!r.ok) return [];   // dia sem arquivo (antes de 14/12/2026) ou mês sem aviso
    return (await r.text()).split("\n").filter(Boolean).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
  } catch {
    return [];
  }
}

export default async (_req: Request, _context: Context) => {
  const agora = Date.now();
  const dias = diasAte(agora, 7);
  const t0 = inicioDia(dias[0]);
  try {
    // grade: os 7 dias e a véspera (a última rodada antes do bloco das 0h pode estar no arquivo do dia anterior)
    const diasGrade = [dataBrt(t0 - 12 * H), ...dias];
    const meses = [...new Set([dataBrt(t0 - 31 * 24 * H), ...dias].map(d => d.slice(0, 7)))].slice(-2);
    const [grades, avisos] = await Promise.all([
      Promise.all(diasGrade.map(d => jsonl(`${DADOS}arquivo/grade/${d}.jsonl`))).then(x => x.flat()),
      Promise.all(meses.map(m => jsonl(`${DADOS}arquivo/inmet/${m}.jsonl`))).then(x => x.flat()),
    ]);

    // relatos dos blobs (datas UTC), com 1 h de folga antes para a concordância de ±1 h
    const store = getStore("relatos");
    const chaves: string[] = [];
    for (let t = t0 - H; t <= agora + H; t += 12 * H) {
      const dia = new Date(t).toISOString().slice(0, 10);
      if (chaves.some(k => k.startsWith(`r/${dia}/`))) continue;
      const { blobs } = await store.list({ prefix: `r/${dia}/` });
      chaves.push(...blobs.map(b => b.key));
    }
    const brutos = (await Promise.all([...new Set(chaves)].map(k => store.get(k, { type: "json" })))).filter(Boolean);
    const relatos = aplicar(brutos);

    const saida = montar(grades, relatos, avisos, agora, 7);
    return Response.json(saida, {
      headers: { "Cache-Control": "public, max-age=300", "Netlify-CDN-Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" },
    });
  } catch (e) {
    console.error("retrospectiva indisponível", e);
    return Response.json({ erro: "indisponível" }, { status: 500 });
  }
};

export const config: Config = { path: "/api/retrospectiva", method: "GET" };

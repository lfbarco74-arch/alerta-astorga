// Previsão oficial do INMET por município (até 5 dias), enxuta para o portal: o INMET devolve ~270 kB por cidade
// (ícones em base64, três períodos por dia); aqui sai só data, resumo, máxima e mínima. Cache de 1 h na CDN por cidade.
// Uso: /api/inmet?ibge=4102109   (só municípios do PR, 41xxxxx, e do MS, 50xxxxx)
import type { Config, Context } from "@netlify/functions";

const URL_INMET = "https://apiprevmet3.inmet.gov.br/previsao/";

const cabecalhos = (segundos: number) => ({
  "Cache-Control": `public, max-age=${Math.min(segundos, 600)}`,
  "Netlify-CDN-Cache-Control": `public, s-maxage=${segundos}, stale-while-revalidate=${segundos * 6}`,
  "Netlify-Vary": "query=ibge",
});

export default async (req: Request, _context: Context) => {
  const ibge = new URL(req.url).searchParams.get("ibge") || "";
  if (!/^(41|50)\d{5}$/.test(ibge)) return Response.json({ erro: "código IBGE inválido" }, { status: 400 });
  try {
    const r = await fetch(URL_INMET + ibge, { signal: AbortSignal.timeout(9000), headers: { "User-Agent": "relatodotempo.com.br" } });
    if (!r.ok) throw new Error(`INMET respondeu ${r.status}`);
    const bruto = (await r.json())?.[ibge] || {};
    const dias = Object.entries(bruto).map(([data, v]: [string, any]) => {
      const [d, m, a] = data.split("/");
      // os primeiros dias vêm em manhã/tarde/noite; os seguintes, num bloco só
      const periodos = ["manha", "tarde", "noite"].map(p => v?.[p]).filter(Boolean);
      const lista = periodos.length ? periodos : [v];
      const nums = (k: string) => lista.map((x: any) => Number(x?.[k])).filter(Number.isFinite);
      const principal = v?.tarde || v?.manha || v?.noite || v;
      const max = nums("temp_max"), min = nums("temp_min");
      return {
        data: `${a}-${m}-${d}`,
        resumo: String(principal?.resumo || "").trim(),
        max: max.length ? Math.max(...max) : null,
        min: min.length ? Math.min(...min) : null,
      };
    }).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.data) && x.resumo).sort((a, b) => a.data.localeCompare(b.data));
    if (!dias.length) throw new Error("INMET sem previsão para o município");
    return Response.json({ ibge, fonte: "INMET", dias }, { headers: cabecalhos(3600) });
  } catch (e) {
    console.error("previsão do INMET indisponível", ibge, String(e));
    return Response.json({ ibge, erro: "indisponível" }, { status: 502, headers: cabecalhos(300) });
  }
};

export const config: Config = { path: "/api/inmet", method: "GET" };

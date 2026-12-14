// Totais do funil de uso e dos relatos, por dia, canal e tipo de aparelho (dados agregados, sem ninguém identificado).
// Uso: /api/eventos?dias=7   (até 60 dias; o detalhe dos relatos vai até 31 dias)
import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { aplicar } from "../lib/regras.mts";

type Tabela = Record<string, Record<string, number>>;
const soma = (t: Tabela, a: string, b: string) => { t[a] ??= {}; t[a][b] = (t[a][b] || 0) + 1; };
const taxa = (a?: number, b?: number) => (a && b ? Math.round((1000 * a) / b) / 10 : null); // % com uma casa

export default async (req: Request, _context: Context) => {
  const dias = Math.min(60, Math.max(1, Math.round(Number(new URL(req.url).searchParams.get("dias")) || 7)));
  const listaDias = Array.from({ length: dias }, (_, k) => new Date(Date.now() - k * 86400_000).toISOString().slice(0, 10));
  const total: Record<string, number> = {};
  const porDia: Tabela = {}, porCanal: Tabela = {}, porPlataforma: Tabela = {}, visitas: Tabela = {};
  try {
    const eventos = getStore("eventos");
    for (const dia of listaDias) {
      const { blobs } = await eventos.list({ prefix: `e/${dia}/` });
      for (const { key } of blobs) {
        const [, , etapa, plataforma, canal, retorno] = key.split("/");
        total[etapa] = (total[etapa] || 0) + 1;
        soma(porDia, dia, etapa); soma(porCanal, canal, etapa); soma(porPlataforma, plataforma, etapa);
        if (etapa === "visita") soma(visitas, "por_tipo", retorno);
      }
    }
    // relatos gravados, aceitos no cálculo e confirmados por 3+ aparelhos (regras recalculadas sobre os brutos)
    const relatos: Record<string, { gravados: number; no_calculo: number; confirmados: number; severos: number }> = {};
    if (dias <= 31) {
      const store = getStore("relatos");
      const brutos: any[] = [];
      for (const dia of listaDias) {
        const { blobs } = await store.list({ prefix: `r/${dia}/` });
        brutos.push(...(await Promise.all(blobs.slice(0, 2000).map(b => store.get(b.key, { type: "json" })))).filter(Boolean));
      }
      for (const r of aplicar(brutos)) {
        const dia = String(r.recebido || r.quando).slice(0, 10);
        relatos[dia] ??= { gravados: 0, no_calculo: 0, confirmados: 0, severos: 0 };
        relatos[dia].gravados++;
        if (r.calc) relatos[dia].no_calculo++;
        if (r.calc && r.confirmado) relatos[dia].confirmados++;
        if (r.calc && r.severo) relatos[dia].severos++;
      }
    }
    const conversao = {
      abriu_form_por_visita: taxa(total.abriu_form, total.visita),
      localizacao_por_abriu: taxa(total.localizacao_ok, total.abriu_form),
      enviou_por_abriu: taxa(total.enviou, total.abriu_form),
      aceito_por_enviou: taxa(total.aceito, total.enviou),
      aceito_por_visita: taxa(total.aceito, total.visita),
      retorno_por_visita: taxa(visitas.por_tipo?.retorno, total.visita),
    };
    return Response.json({ dias, total, conversao, visitas: visitas.por_tipo || {}, por_canal: porCanal,
      por_plataforma: porPlataforma, por_dia: porDia, relatos_por_dia: relatos },
      { headers: { "Cache-Control": "public, max-age=300", "Netlify-CDN-Cache-Control": "public, s-maxage=300" } });
  } catch (e) {
    console.error("falha ao somar eventos", e);
    return Response.json({ dias, erro: "indisponível" }, { status: 500 });
  }
};

export const config: Config = { path: "/api/eventos", method: "GET" };

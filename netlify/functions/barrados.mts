// Totais das tentativas de relato barradas no aparelho, por dia, motivo e tipo de aparelho (dados agregados, públicos).
// Uso: /api/barrados?dias=7
import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

export default async (req: Request, _context: Context) => {
  const dias = Math.min(60, Math.max(1, Math.round(Number(new URL(req.url).searchParams.get("dias")) || 7)));
  const porDia: Record<string, Record<string, Record<string, number>>> = {};
  const total: Record<string, number> = {};
  try {
    const store = getStore("barrados");
    for (let k = 0; k < dias; k++) {
      const dia = new Date(Date.now() - k * 86400_000).toISOString().slice(0, 10);
      const { blobs } = await store.list({ prefix: `b/${dia}/` });
      for (const { key } of blobs) {
        const [, , motivo, plataforma] = key.split("/");
        porDia[dia] ??= {}; porDia[dia][motivo] ??= {};
        porDia[dia][motivo][plataforma] = (porDia[dia][motivo][plataforma] || 0) + 1;
        total[motivo] = (total[motivo] || 0) + 1;
      }
    }
    return Response.json({ dias, total, por_dia: porDia },
      { headers: { "Cache-Control": "public, max-age=300", "Netlify-CDN-Cache-Control": "public, s-maxage=300" } });
  } catch (e) {
    console.error("falha ao somar envios barrados", e);
    return Response.json({ dias, erro: "indisponível" }, { status: 500 });
  }
};

export const config: Config = { path: "/api/barrados", method: "GET" };

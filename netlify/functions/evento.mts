// Funil de uso, sem identificar ninguém: conta etapas (visita → abriu o formulário → localização ok → enviou → aceito),
// com o tipo de aparelho, o canal de chegada e se é a primeira visita. Sem posição, sem código do aparelho, sem IP.
// Mesmo desenho do /api/barrado: um blob vazio por evento; a contagem sai da própria chave.
import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

export const ETAPAS = ["visita", "abriu_form", "localizacao_ok", "enviou", "aceito", "compartilhou"];
export const PLATAFORMAS = ["iphone", "android", "computador", "outro"];
export const CANAIS = ["instagram", "whatsapp", "radio", "facebook", "busca", "app", "direto", "outro"];
export const RETORNOS = ["nova", "retorno"];

export default async (req: Request, _context: Context) => {
  let b: any;
  try { b = JSON.parse(await req.text()); } catch { return new Response(null, { status: 400 }); }
  const etapa = String(b?.etapa), plataforma = String(b?.plataforma);
  const canal = CANAIS.includes(String(b?.canal)) ? String(b.canal) : "outro";
  const retorno = RETORNOS.includes(String(b?.retorno)) ? String(b.retorno) : "nova";
  if (!ETAPAS.includes(etapa) || !PLATAFORMAS.includes(plataforma)) return new Response(null, { status: 400 });
  const agora = new Date().toISOString();
  try {
    await getStore("eventos").set(
      `e/${agora.slice(0, 10)}/${etapa}/${plataforma}/${canal}/${retorno}/${agora}-${Math.random().toString(36).slice(2, 7)}`, "1");
  } catch (e) {
    console.error("falha ao contar evento", e);
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 204 });
};

export const config: Config = {
  path: "/api/evento",
  method: "POST",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 20 },
};

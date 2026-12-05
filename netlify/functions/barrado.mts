// Conta, sem identificar ninguém, as tentativas de relato que o próprio portal barrou antes de enviar
// (localização negada, imprecisa, fora da área, nada marcado...). Guarda só o motivo, o tipo de aparelho e o dia:
// sem posição, sem código do aparelho, sem IP. Um blob vazio por evento; a contagem sai da própria chave.
import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

export const MOTIVOS = ["aguardando_gps", "sem_permissao", "gps_indisponivel", "sem_suporte", "impreciso", "fora_area",
  "nada_marcado", "limite_envios", "recusado_servidor", "sem_conexao"];
export const PLATAFORMAS = ["iphone", "android", "computador", "outro"];

export default async (req: Request, _context: Context) => {
  let b: any;
  try { b = JSON.parse(await req.text()); } catch { return new Response(null, { status: 400 }); }
  const motivo = String(b?.motivo), plataforma = String(b?.plataforma);
  if (!MOTIVOS.includes(motivo) || !PLATAFORMAS.includes(plataforma)) return new Response(null, { status: 400 });
  const agora = new Date().toISOString();
  try {
    await getStore("barrados").set(`b/${agora.slice(0, 10)}/${motivo}/${plataforma}/${agora}-${Math.random().toString(36).slice(2, 7)}`, "1");
  } catch (e) {
    console.error("falha ao contar envio barrado", e);
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 204 });
};

export const config: Config = {
  path: "/api/barrado",
  method: "POST",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 12 },
};

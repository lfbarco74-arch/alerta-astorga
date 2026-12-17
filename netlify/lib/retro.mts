// Retrospectiva de 7 dias: previsto × relatado por quadrado da grade PR/MS, em blocos fixos de 6 h de Brasília.
// Funções puras (sem rede), para poder testar com dados reais do arquivo.
//
// Regras aprovadas em 14/12/2026 (spec-retrospectiva-7-dias-v0.1):
// - Previsto do bloco = nível do nó na ÚLTIMA rodada gravada ANTES de o bloco começar (nunca recalculado).
// - Relatado do bloco = maior classe sustentada entre os aparelhos (não a mediana). Com `centro`, conta os relatos a até
//   `km` da cidade (decisão de 17/12/2026: 5 km, a mesma distância da concordância), e não o quadrado inteiro, porque
//   a borda entre quadrados passa por dentro de cidades (a sede de Astorga fica em cima da latitude −23,25).
// - Vermelho só com relato confirmado (3+ aparelhos a até 5 km e ±1 h); severo não confirmado entra como laranja.
// - Relato que "destoa da região" é contado, mas não define a cor.
// - INMET só como contexto: severidade do aviso que cobre o centro do quadrado no bloco.

export const H = 3600_000;
export const BLOCO_H = 6;
export const OFFSET_BRT_H = 3;   // Brasília = UTC-3 (sem horário de verão)
export const PASSO = 0.5;        // grade de 0,5°

/** Régua de cores do relato (0 verde, 1 amarelo, 2 laranja, 3 vermelho). */
export function classeRelato(x: any): number {
  const ef: string[] = x.efeitos || [];
  if ((x.granizo ?? 0) >= 1 || x.vento === 4 || x.chuva === 5 ||
      ef.includes("galhos") || ef.includes("estragos") || ef.includes("alagamento")) return 3;
  if (x.chuva === 4 || x.vento === 3) return 2;
  if (x.chuva === 3 || x.vento === 2) return 1;
  return 0;
}

/** O que torna o relato vermelho, em palavras (para "1 relato de granizo, não confirmado"). */
export function motivosSeveros(x: any): string[] {
  const ef: string[] = x.efeitos || [], m: string[] = [];
  if ((x.granizo ?? 0) >= 1) m.push("granizo");
  if (x.vento === 4) m.push("vendaval");
  if (x.chuva === 5) m.push("chuva muito forte");
  if (ef.includes("galhos")) m.push("galhos caídos");
  if (ef.includes("estragos")) m.push("estragos");
  if (ef.includes("alagamento")) m.push("alagamento");
  return m;
}

const SEV: Record<string, number> = { Moderate: 1, Severe: 2, Extreme: 3 };

/** Início (ms UTC) do bloco das 0h de Brasília do dia `dataBrt` (AAAA-MM-DD). */
export function inicioDia(dataBrt: string): number {
  const [a, m, d] = dataBrt.split("-").map(Number);
  return Date.UTC(a, m - 1, d, OFFSET_BRT_H);
}

/** Data de Brasília (AAAA-MM-DD) de um instante. */
export function dataBrt(ms: number): string {
  return new Date(ms - OFFSET_BRT_H * H).toISOString().slice(0, 10);
}

/** Os `n` dias de Brasília que terminam em hoje, do mais antigo ao mais novo. */
export function diasAte(agora: number, n = 7): string[] {
  const hoje = inicioDia(dataBrt(agora));
  return Array.from({ length: n }, (_, k) => dataBrt(hoje - (n - 1 - k) * 24 * H + H));
}

export const chaveNo = (lat: number, lon: number) => `${lat.toFixed(1)},${lon.toFixed(1)}`;

export function distKm(a1: number, o1: number, a2: number, o2: number): number {
  const r = Math.PI / 180, dA = (a2 - a1) * r, dO = (o2 - o1) * r;
  const h = Math.sin(dA / 2) ** 2 + Math.cos(a1 * r) * Math.cos(a2 * r) * Math.sin(dO / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function dentro(lat: number, lon: number, pol: number[][]): boolean {
  let ok = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [ai, oi] = pol[i], [aj, oj] = pol[j];
    if ((oi > lon) !== (oj > lon) && lat < (aj - ai) * (lon - oi) / (oj - oi) + ai) ok = !ok;
  }
  return ok;
}

type Rodada = { rodada: string; blocos: string[]; pontos: [number, number, number[], number[], number[]][] };

/**
 * Monta a retrospectiva.
 * @param rodadas  linhas de arquivo/grade/*.jsonl (qualquer ordem)
 * @param relatos  relatos já passados por regras.aplicar() (com `aparelho` ou `ap`, `calc`, `confirmado`, `destoa`)
 * @param avisos   linhas de arquivo/inmet/*.jsonl
 */
export function montar(rodadas: Rodada[], relatos: any[], avisos: any[], agora: number, nDias = 7,
                       centro?: { lat: number; lon: number; km: number }) {
  const dias = diasAte(agora, nDias);
  const t0 = inicioDia(dias[0]);
  const nb = nDias * (24 / BLOCO_H);
  const iniBloco = (b: number) => t0 + b * BLOCO_H * H;
  const blocoDe = (ms: number) => Math.floor((ms - t0) / (BLOCO_H * H));

  // nós da grade (os da rodada mais recente)
  const ords = [...rodadas].sort((a, b) => Date.parse(a.rodada) - Date.parse(b.rodada));
  const nos = new Map<string, [number, number]>();
  for (const r of ords.slice(-1)) for (const p of r.pontos) nos.set(chaveNo(p[0], p[1]), [p[0], p[1]]);

  // previsto: para cada bloco, a última rodada antes do início dele
  const escolha: ({ r: Rodada; j: number } | null)[] = Array(nb).fill(null);
  for (const r of ords) {
    const tr = Date.parse(r.rodada);
    r.blocos.forEach((iso, j) => {
      const b = blocoDe(Date.parse(iso));
      if (b < 0 || b >= nb || tr >= iniBloco(b)) return;
      escolha[b] = { r, j };   // ords em ordem crescente: fica a mais recente
    });
  }
  const porRodada = new Map<Rodada, Map<string, any>>();
  const linha = (r: Rodada, k: string) => {
    if (!porRodada.has(r)) porRodada.set(r, new Map(r.pontos.map(p => [chaveNo(p[0], p[1]), p])));
    return porRodada.get(r)!.get(k);
  };

  const noMaisPerto = (lat: number, lon: number): string | null => {
    const k = chaveNo(Math.round(lat / PASSO) * PASSO, Math.round(lon / PASSO) * PASSO);
    if (nos.has(k)) return k;
    let melhor: string | null = null, dm = 0.36 ** 2;   // até ~40 km
    for (const [kk, [a, o]] of nos) {
      const d = (a - lat) ** 2 + (o - lon) ** 2;
      if (d < dm) { dm = d; melhor = kk; }
    }
    return melhor;
  };

  const noCentro = centro ? noMaisPerto(centro.lat, centro.lon) : null;

  type Cel = { ap: Map<string, number>; todos: Set<string>; nc: Map<string, number>; conf: boolean };
  const rel = new Map<string, Cel[]>();
  const apDia = new Map<string, Set<string>[]>();
  const pontos: any[] = [];
  for (const x of relatos) {
    if (!x.calc) continue;
    const tx = Date.parse(x.quando), b = blocoDe(tx);
    if (b < 0 || b >= nb || tx > agora) continue;
    let k: string | null;
    if (centro){
      if (!noCentro || distKm(centro.lat, centro.lon, x.lat, x.lon) > centro.km) continue;
      k = noCentro;
    } else k = noMaisPerto(x.lat, x.lon);
    if (!k) continue;
    if (!rel.has(k)) rel.set(k, Array.from({ length: nb }, () => ({ ap: new Map(), todos: new Set(), nc: new Map(), conf: false })));
    if (!apDia.has(k)) apDia.set(k, Array.from({ length: nDias }, () => new Set()));
    const c = rel.get(k)![b], dev = String(x.aparelho || x.ap || x.id);
    let cl = classeRelato(x);
    if (cl === 3 && !x.confirmado) {
      cl = 2;
      for (const m of motivosSeveros(x)) c.nc.set(m, (c.nc.get(m) || 0) + 1);
    }
    if (cl === 3) c.conf = true;
    c.todos.add(dev);
    apDia.get(k)![Math.floor(b / (24 / BLOCO_H))].add(dev);
    if (!x.destoa) c.ap.set(dev, Math.max(c.ap.get(dev) ?? 0, cl));
    pontos.push({
      q: k, b, quando: x.quando, lat: x.lat, lon: x.lon, classe: cl, status: x.status,
      ceu: x.ceu ?? null, vento: x.vento ?? null, chuva: x.chuva ?? null, granizo: x.granizo ?? null,
      raios: x.raios ?? null, efeitos: x.efeitos || [], de_onde: x.de_onde ?? null,
    });
  }

  // INMET: avisos vistos, com bbox para filtrar rápido
  const avs = avisos.filter(a => a?.poligonos?.length && SEV[a.severidade]).map(a => {
    const todos = a.poligonos.flat();
    return {
      id: String(a.id), s: SEV[a.severidade], ini: Date.parse(a.inicio), fim: Date.parse(a.fim), pols: a.poligonos,
      bb: [Math.min(...todos.map((p: number[]) => p[0])), Math.max(...todos.map((p: number[]) => p[0])),
           Math.min(...todos.map((p: number[]) => p[1])), Math.max(...todos.map((p: number[]) => p[1]))],
    };
  });

  const quadrados: Record<string, any> = {};
  for (const [k, [lat, lon]] of nos) {
    if (centro && k !== noCentro) continue;
    let p = "", i = "";
    const ii: (string | null)[] = [];
    for (let b = 0; b < nb; b++) {
      const e = escolha[b], l = e ? linha(e.r, k) : null;
      p += l && Number.isInteger(l[2][e!.j]) ? String(l[2][e!.j]) : "-";
      const a0 = iniBloco(b), a1 = a0 + BLOCO_H * H;
      let s = 0, id: string | null = null;
      for (const a of avs) {
        if (a.s <= s || a.fim <= a0 || a.ini >= a1) continue;
        if (lat < a.bb[0] || lat > a.bb[1] || lon < a.bb[2] || lon > a.bb[3]) continue;
        if (a.pols.some((pol: number[][]) => dentro(lat, lon, pol))) { s = a.s; id = a.id; }
      }
      i += String(s);
      ii.push(id);
    }
    const q: any = { p, i };
    if (ii.some(Boolean)) q.ii = ii;
    const cels = rel.get(k);
    if (cels) {
      q.r = cels.map(c => {
        if (!c.todos.size) return null;
        const vals = [...c.ap.values()];
        const cor = vals.length ? Math.max(...vals) : null;   // só relatos que destoam: sem cor própria
        const nc = [...c.nc].map(([m, n]) => `${n} relato${n > 1 ? "s" : ""} de ${m}`);
        return [cor, c.todos.size, c.conf ? 1 : 0, nc];
      });
      q.ad = apDia.get(k)!.map(s => s.size);
    }
    quadrados[k] = q;
  }

  const comPrev = escolha.findIndex(Boolean);
  return {
    gerado_em: new Date(agora).toISOString(),
    dias,
    inicio_utc: new Date(t0).toISOString(),
    horas_bloco: BLOCO_H,
    centro: centro ? { ...centro, quadrado: noCentro } : null,
    primeiro_bloco_com_previsao: comPrev < 0 ? null : comPrev,
    rodadas_usadas: [...new Set(escolha.filter(Boolean).map(e => e!.r.rodada))].length,
    quadrados,
    relatos: pontos,
    nota: "Previsto = potencial do ambiente (grade ECMWF), última rodada antes de cada bloco. Relatado = pessoas no local. Não é alerta oficial.",
  };
}

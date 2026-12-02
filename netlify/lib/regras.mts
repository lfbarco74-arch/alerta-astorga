// Regras do portal de relatos: o que aparece no mapa e o que entra no cálculo.
// Aplicadas no servidor, com o código do aparelho ainda disponível (ele nunca é publicado).
//
// | situação                                              | mapa                         | cálculo |
// | 2 relatos do mesmo aparelho em < 5 min                | só o último (correção)       | só o último
// | > 6 relatos do mesmo aparelho no dia                  | aparece                      | só os 6 primeiros
// | mesmo aparelho "pulando" > 150 km/h entre relatos     | apagado ("inconsistente")    | não entra
// | combinação incoerente (céu limpo + chuva forte etc.)  | apagado ("incoerente")       | não entra
// | local marcado à mão (relatos antigos)                 | apagado ("não verificado")   | não entra
// | fenômeno severo sem 3 aparelhos a até 5 km / ±1 h     | "não confirmado"             | não confirma
// | 3+ aparelhos a até 5 km / ±1 h                        | "confirmado por N"           | confirma
// | desvio de 2+ graus da resposta típica (com 3+)        | "destoa da região"           | entra (o desvio é a medida)

export const RAIO_KM = 5, JANELA_MIN = 60, MIN_APARELHOS = 3;
const CORRECAO_MIN = 5, MAX_DIA = 6, VEL_MAX_KMH = 150;
const FENOMENOS = ["vento", "chuva", "granizo", "raios"] as const;

// chuva: mm/h por classe (garoa..muito forte) e horas por faixa de duração (<30 min, ~1 h, 1-2 h, >2 h)
const MMH: Record<number, [number, number]> = { 1: [0, 1], 2: [1, 2.5], 3: [2.5, 10], 4: [10, 50], 5: [50, 100] };
const HORAS: Record<number, [number, number]> = { 0: [0.1, 0.5], 1: [0.5, 1.5], 2: [1, 2], 3: [2, 3] };

export function distKm(a: [number, number], b: [number, number]) {
  const R = 6371, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** relatos da versão 1 (lista de eventos + intensidade) nas escalas da versão 2 */
export function normalizar(x: any): any {
  if (x.v === 2) return { efeitos: [], ...x };
  const ev: string[] = x.eventos || [], i = x.intensidade || 2, r: any = { ...x, efeitos: [] };
  if (ev.includes("vendaval")) r.vento = 4; else if (ev.includes("vento_forte")) r.vento = 3;
  if (ev.includes("chuva_forte")) r.chuva = 2 + i;
  if (ev.includes("granizo")) r.granizo = i;
  if (ev.includes("raios")) r.raios = 2;
  if (ev.includes("tempo_bom")) r.ceu = "limpo";
  for (const e of ["alagamento", "estragos", "sem_energia"]) if (ev.includes(e)) r.efeitos.push(e);
  return r;
}

export const severo = (x: any) => (x.granizo ?? 0) >= 1 || x.vento === 4 ||
  (x.efeitos || []).some((e: string) => e === "estragos" || e === "alagamento");

export const incoerente = (x: any) => x.ceu === "limpo" && ((x.chuva ?? 0) >= 3 || (x.granizo ?? 0) >= 1 || x.raios === 2);

/** faixa estimada de chuva acumulada (mm) a partir de intensidade × duração */
export function acumulado(x: any): [number, number] | null {
  if (!x.chuva || x.chuva_dur == null || !MMH[x.chuva] || !HORAS[x.chuva_dur]) return null;
  const [a, b] = MMH[x.chuva], [c, d] = HORAS[x.chuva_dur];
  return [Math.round(a * c), Math.round(b * d)];
}

const t = (x: any) => Date.parse(x.quando);
const chave = (x: any) => x.aparelho || x.id;

/** aplica as regras; devolve os relatos com {mapa, calc, status, grupo, confirmado, destoa, severo, acumulado} */
export function aplicar(lista: any[]): any[] {
  const rs = lista.map(normalizar).sort((a, b) => t(a) - t(b));
  const porAp = new Map<string, any[]>();
  for (const x of rs) { const k = chave(x); (porAp.get(k) || porAp.set(k, []).get(k)!).push(x); }

  for (const x of rs) { x.mapa = true; x.calc = true; x.status = "ok"; }
  for (const x of rs) {
    if (x.origem !== "gps") { x.calc = false; x.status = "nao_verificado"; }
    else if (incoerente(x)) { x.calc = false; x.status = "incoerente"; }
  }
  for (const seq of porAp.values()) {
    // correção: relato seguido de outro do mesmo aparelho em < 5 min some
    for (let i = 0; i < seq.length - 1; i++)
      if (t(seq[i + 1]) - t(seq[i]) < CORRECAO_MIN * 60e3) { seq[i].mapa = false; seq[i].calc = false; seq[i].status = "substituido"; }
    const validos = seq.filter(x => x.status !== "substituido");
    // deslocamento impossível entre relatos consecutivos do mesmo aparelho
    for (let i = 1; i < validos.length; i++) {
      const a = validos[i - 1], b = validos[i], km = distKm([a.lat, a.lon], [b.lat, b.lon]);
      const h = Math.max((t(b) - t(a)) / 3600e3, 1 / 60);
      if (km > RAIO_KM && km / h > VEL_MAX_KMH && b.calc) { b.calc = false; b.status = "inconsistente"; }
    }
    // no máximo 6 por dia no cálculo
    const porDia = new Map<string, number>();
    for (const x of validos) {
      const d = String(x.quando).slice(0, 10), n = (porDia.get(d) || 0) + 1; porDia.set(d, n);
      if (n > MAX_DIA && x.calc) { x.calc = false; x.status = "excedente"; }
    }
  }
  // concordância: aparelhos distintos a até 5 km e ±1 h (um voto por aparelho: o mais perto no tempo)
  const base = rs.filter(x => x.calc);
  for (const x of rs) {
    x.severo = severo(x); x.acumulado = acumulado(x);
    x.grupo = 0; x.confirmado = false; x.destoa = false;
    if (!x.calc) continue;
    const viz = new Map<string, any>();
    for (const y of base) {
      if (Math.abs(t(y) - t(x)) > JANELA_MIN * 60e3 || distKm([x.lat, x.lon], [y.lat, y.lon]) > RAIO_KM) continue;
      const k = chave(y), ant = viz.get(k);
      if (!ant || Math.abs(t(y) - t(x)) < Math.abs(t(ant) - t(x))) viz.set(k, y);
    }
    const grupo = [...viz.values()];
    x.grupo = grupo.length;
    x.confirmado = grupo.length >= MIN_APARELHOS;
    if (x.confirmado) {
      for (const f of FENOMENOS) {
        const v = grupo.map(y => y[f]).filter((n: any) => n !== null && n !== undefined).sort((a: number, b: number) => a - b);
        if (v.length < MIN_APARELHOS || x[f] == null) continue;
        const med = v[Math.floor((v.length - 1) / 2)];
        if (Math.abs(x[f] - med) >= 2) x.destoa = true;
      }
    }
  }
  // rótulo final para o mapa: confirmado / destoa / não confirmado (severo isolado) / sem vizinhos
  for (const x of rs) {
    if (!x.calc) continue;
    x.status = x.destoa ? "destoa" : x.confirmado ? "confirmado" : x.severo ? "nao_confirmado" : "isolado";
  }
  return rs;
}

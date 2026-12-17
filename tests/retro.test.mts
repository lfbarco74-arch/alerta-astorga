// Testes da retrospectiva de 7 dias.  Rodar com:  node --experimental-strip-types --test tests/retro.test.mts
import { test } from "node:test";
import assert from "node:assert/strict";
import { aplicar } from "../netlify/lib/regras.mts";
import { montar, classeRelato, diasAte, distKm } from "../netlify/lib/retro.mts";

const AGORA = Date.parse("2026-12-17T12:30:00Z");          // quinta 9h30 em Brasília
const B = (dia: string, h: number) => `${dia}T${String(h).padStart(2, "0")}:00+00:00`;
// bloco das 18h de Brasília de 15/12 = 21 UTC
const ROD = (quando: string, blocos: string[], niveis: number[]) => ({
  rodada: quando, modelo: "x", horas_bloco: 6, blocos,
  pontos: [[-23.0, -51.5, niveis, niveis.map(n => n * 400), niveis.map(n => (n ? 1 : 0))], [-25.5, -49.5, niveis.map(() => 0), [0], [0]]],
});
const rel = (min: number, ap: string, extra: any, lat = -23.23, lon = -51.67) => ({
  id: `r${ap}${min}`, quando: new Date(Date.parse("2026-12-15T22:00:00Z") + min * 60e3).toISOString(),
  lat, lon, v: 2, origem: "gps", aparelho: ap, efeitos: [], ...extra,
});
const idx = (out: any, dia: string, bloco: number) => out.dias.indexOf(dia) * 4 + bloco;

test("dias de Brasília terminam hoje", () => {
  assert.deepEqual(diasAte(AGORA, 3), ["2026-12-15", "2026-12-16", "2026-12-17"]);
  assert.deepEqual(diasAte(Date.parse("2026-12-17T02:00:00Z"), 1), ["2026-12-16"]);   // 23h de quarta em Brasília
});

test("régua de cores", () => {
  assert.equal(classeRelato({ chuva: 2, vento: 1 }), 0);
  assert.equal(classeRelato({ chuva: 3 }), 1);
  assert.equal(classeRelato({ vento: 3 }), 2);
  assert.equal(classeRelato({ granizo: 1 }), 3);
  assert.equal(classeRelato({ efeitos: ["galhos"] }), 3);
  assert.equal(classeRelato({ chuva: 5 }), 3);
});

test("previsto = última rodada antes de o bloco começar", () => {
  const bl = [B("2026-12-15", 21)];
  const out = montar([
    ROD("2026-12-15T15:40:00+00:00", bl, [1]),
    ROD("2026-12-15T18:40:00+00:00", bl, [3]),   // a última antes das 21 UTC: vale esta
    ROD("2026-12-15T21:40:00+00:00", bl, [0]),   // depois do início: não vale
  ], [], [], AGORA);
  assert.equal(out.quadrados["-23.0,-51.5"].p[idx(out, "2026-12-15", 3)], "3");
  assert.equal(out.quadrados["-23.0,-51.5"].p[idx(out, "2026-12-15", 2)], "-");   // sem rodada antes: sem previsão
});

test("vermelho só confirmado; severo isolado vira laranja com nota; destoa conta mas não pinta", () => {
  const isolado = aplicar([rel(0, "a", { granizo: 1, chuva: 3 })]);
  // sem rodadas não há nós: monta com uma rodada qualquer
  const r0 = ROD("2026-12-10T00:00:00+00:00", [], []);
  let out = montar([r0], isolado, [], AGORA);
  let c = out.quadrados["-23.0,-51.5"].r[idx(out, "2026-12-15", 3)];
  assert.deepEqual(c, [2, 1, 0, ["1 relato de granizo"]]);

  const tres = aplicar([rel(0, "a", { granizo: 1 }), rel(10, "b", { chuva: 4 }), rel(20, "c", { chuva: 4 })]);
  out = montar([r0], tres, [], AGORA);
  c = out.quadrados["-23.0,-51.5"].r[idx(out, "2026-12-15", 3)];
  assert.equal(c[0], 3);
  assert.equal(c[1], 3);
  assert.equal(out.quadrados["-23.0,-51.5"].ad[out.dias.indexOf("2026-12-15")], 3);

  const destoa = aplicar([rel(0, "a", { chuva: 1 }), rel(5, "b", { chuva: 1 }), rel(10, "c", { chuva: 1 }), rel(15, "d", { vento: 3 , chuva: 4 })]);
  out = montar([r0], destoa, [], AGORA);
  c = out.quadrados["-23.0,-51.5"].r[idx(out, "2026-12-15", 3)];
  assert.equal(c[0], 0);     // o relato que destoa (chuva forte entre três garoas) não pinta de laranja
  assert.equal(c[1], 4);     // mas é contado
});

test("INMET: severidade do aviso que cobre o centro do quadrado no bloco", () => {
  const r0 = ROD("2026-12-10T00:00:00+00:00", [], []);
  const av = [{ id: "9", severidade: "Severe", inicio: "2026-12-15T12:00:00-03:00", fim: "2026-12-15T20:00:00-03:00",
    poligonos: [[[-22.5, -52], [-23.5, -52], [-23.5, -51], [-22.5, -51]]] }];
  const out = montar([r0], [], av, AGORA);
  const q = out.quadrados["-23.0,-51.5"];
  assert.equal(q.i[idx(out, "2026-12-15", 2)], "2");
  assert.equal(q.i[idx(out, "2026-12-15", 3)], "2");   // aviso até 20h cobre parte do bloco das 18h
  assert.equal(q.i[idx(out, "2026-12-16", 0)], "0");
  assert.equal(q.ii[idx(out, "2026-12-15", 2)], "9");
  assert.equal(out.quadrados["-25.5,-49.5"].i[idx(out, "2026-12-15", 2)], "0");
});

test("com centro: relatos a até 5 km da cidade, mesmo do outro lado da borda do quadrado", () => {
  const r0 = ROD("2026-12-10T00:00:00+00:00", [], []);
  const ast = { lat: -23.2325, lon: -51.6656, km: 5 };
  const perto = rel(0, "a", { chuva: 3 }, -23.27, -51.66);   // ~4 km ao sul: cai no quadrado de baixo
  const longe = rel(5, "b", { vento: 3 }, -23.18, -51.70);   // ~7 km: fora do raio
  assert.ok(distKm(ast.lat, ast.lon, perto.lat, perto.lon) < 5 && distKm(ast.lat, ast.lon, longe.lat, longe.lon) > 5);
  const out = montar([r0], aplicar([perto, longe]), [], AGORA, 7, ast);
  assert.deepEqual(Object.keys(out.quadrados), ["-23.0,-51.5"]);
  const c = out.quadrados["-23.0,-51.5"].r[idx(out, "2026-12-15", 3)];
  assert.equal(c[0], 1);      // só o relato de 4 km (chuva moderada)
  assert.equal(c[1], 1);
  assert.equal(out.relatos.length, 1);
  assert.equal(out.centro.quadrado, "-23.0,-51.5");
});

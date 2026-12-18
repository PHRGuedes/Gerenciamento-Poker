import test from "node:test";
import assert from "node:assert/strict";
import {
  parseCurrencyAmount,
  parseLocaleNumber,
  round2,
} from "@/lib/utils/numbers";

test("round2 arredonda corretamente para 2 casas decimais", () => {
  assert.equal(round2(10.125), 10.13);
  assert.equal(round2(0.1 + 0.2), 0.3);
  assert.equal(round2(null), 0);
});

test("parseLocaleNumber aceita formatos PT-BR, EN e numéricos", () => {
  assert.equal(parseLocaleNumber("1.250,50"), 1250.5);
  assert.equal(parseLocaleNumber("350,75"), 350.75);
  assert.equal(parseLocaleNumber("125.4"), 125.4);
  assert.equal(parseLocaleNumber(42.5), 42.5);
  assert.equal(parseLocaleNumber("  99,99 "), 99.99);
});

test("parseLocaleNumber respeita opções fallback, round e fallbackOnNaN", () => {
  assert.equal(Number.isNaN(parseLocaleNumber("")), true);
  assert.equal(parseLocaleNumber("", { fallback: 0 }), 0);
  assert.equal(parseLocaleNumber(null, { fallback: 5 }), 5);
  assert.equal(Number.isNaN(parseLocaleNumber("abc", { fallback: 5 })), true);
  assert.equal(
    parseLocaleNumber("abc", { fallback: 5, fallbackOnNaN: true }),
    5
  );
  assert.equal(parseLocaleNumber("10,129", { round: true }), 10.13);
});

test("parseCurrencyAmount arredonda valores monetários para 2 casas", () => {
  assert.equal(parseCurrencyAmount("1.500,349"), 1500.35);
  assert.equal(parseCurrencyAmount(100.555), 100.56);
  assert.equal(Number.isNaN(parseCurrencyAmount("")), true);
});

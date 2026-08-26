const crypto = require('crypto');

// Alfabeto sem os caracteres que se confundem ao ler ou ditar um código:
// 0/O, 1/I/L. Quem recebe o convite vai digitar isso à mão.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LENGTH = 12; // em blocos de 4: XXXX-XXXX-XXXX

/**
 * Gera um código de convite aleatório.
 *
 * Usa `randomInt` (CSPRNG) em vez de `Math.random`: um código adivinhável
 * permitiria criar contas sem convite, que é justamente o que o sistema quer
 * impedir. Com 31^12 combinações, tentar na sorte é inviável.
 */
function generateCode() {
  let raw = '';
  for (let i = 0; i < LENGTH; i += 1) {
    raw += ALPHABET[crypto.randomInt(ALPHABET.length)];
  }
  return raw.match(/.{1,4}/g).join('-');
}

/**
 * Normaliza o que a pessoa digitou.
 *
 * Aceita com ou sem hífen, em maiúscula ou minúscula, com espaços sobrando —
 * ninguém deveria ser barrado por ter colado o código com um espaço no fim.
 */
function normalizeCode(input) {
  if (typeof input !== 'string') return '';
  const clean = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length !== LENGTH) return '';
  return clean.match(/.{1,4}/g).join('-');
}

module.exports = { generateCode, normalizeCode };

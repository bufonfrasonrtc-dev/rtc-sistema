/**
 * Utilitário para normalização de texto
 * Remove acentos, pontuação e normaliza espaços
 * Suporta processamento para Super Chaves Semânticas
 */

/**
 * Remove acentos de uma string
 */
export function removeAccents(str) {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Remove pontuação e caracteres especiais
 */
export function removePunctuation(str) {
  if (!str) return '';
  return str.replace(/[^\w\s]/g, ' ');
}

/**
 * Normaliza espaços (múltiplos espaços viram um único)
 */
export function normalizeSpaces(str) {
  if (!str) return '';
  return str.replace(/\s+/g, ' ').trim();
}

/**
 * Normaliza texto completo: lowercase, remove acentos, pontuação e espaços extras
 */
export function normalizeText(text) {
  if (!text) return '';
  return normalizeSpaces(
    removePunctuation(
      removeAccents(text.toLowerCase())
    )
  );
}

/**
 * Tokeniza texto em palavras
 * Filtra tokens vazios
 */
export function tokenize(text) {
  const normalized = normalizeText(text);
  return normalized.split(' ').filter(token => token.length > 0);
}

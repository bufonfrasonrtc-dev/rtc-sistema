/**
 * Módulo de Super Chaves Semânticas
 * Implementa processamento determinístico de texto para compatibilização semântica
 * Conforme especificação: PROMPT IA NCM CONSULTA - MELHORIA.txt
 */

import { normalizeText, tokenize } from './textNormalize.js';

/**
 * Lista de stopwords em português (palavras comuns que não agregam significado semântico)
 */
const STOPWORDS = new Set([
  'a', 'ao', 'aos', 'as', 'às', 'da', 'das', 'de', 'do', 'dos', 'e', 'em', 'na', 'nas', 'no', 'nos',
  'o', 'os', 'para', 'por', 'que', 'com', 'sem', 'sob', 'sobre', 'um', 'uma', 'umas', 'uns',
  'é', 'são', 'ser', 'foi', 'foram', 'está', 'estão', 'estar', 'este', 'esta', 'estes', 'estas',
  'esse', 'essa', 'esses', 'essas', 'aquele', 'aquela', 'aqueles', 'aquelas',
  'ou', 'mas', 'se', 'como', 'quando', 'onde', 'qual', 'quais',
  'meu', 'minha', 'meus', 'minhas', 'teu', 'tua', 'teus', 'tuas',
  'seu', 'sua', 'seus', 'suas', 'nosso', 'nossa', 'nossos', 'nossas',
  'deles', 'delas', 'lhe', 'lhes', 'me', 'te', 'nos', 'vos',
  'mais', 'menos', 'muito', 'pouco', 'tanto', 'tanta', 'tantos', 'tantas',
  'todo', 'toda', 'todos', 'todas', 'cada', 'algum', 'alguma', 'alguns', 'algumas',
  'nenhum', 'nenhuma', 'nenhuns', 'nenhumas', 'outro', 'outra', 'outros', 'outras',
  'mesmo', 'mesma', 'mesmos', 'mesmas', 'tal', 'tais', 'tão', 'também'
]);

/**
 * Remove stopwords de uma lista de tokens
 */
function removeStopwords(tokens) {
  if (!tokens || !Array.isArray(tokens)) return [];
  return tokens.filter(token => {
    const tokenLower = token.toLowerCase().trim();
    return tokenLower.length > 0 && !STOPWORDS.has(tokenLower);
  });
}

/**
 * Gera Super Chave Semântica a partir de um texto
 * Processamento: lowercase → remover acentos → remover pontuação → remover stopwords → tokenizar
 * Retorna um Set de tokens únicos
 */
export function generateSemanticKey(text) {
  if (!text || typeof text !== 'string') {
    return new Set();
  }

  // Normalizar texto (lowercase, acentos, pontuação)
  const normalized = normalizeText(text);
  
  // Tokenizar
  const tokens = tokenize(normalized);
  
  // Remover stopwords
  const filteredTokens = removeStopwords(tokens);
  
  // Retornar Set de tokens únicos (remove duplicatas automaticamente)
  return new Set(filteredTokens);
}

/**
 * Calcula overlap (interseção) entre duas chaves semânticas
 * Retorna um Set com os tokens em comum
 */
export function calculateOverlap(semanticKey1, semanticKey2) {
  if (!semanticKey1 || !semanticKey2) {
    return new Set();
  }
  
  const set1 = semanticKey1 instanceof Set ? semanticKey1 : new Set(semanticKey1);
  const set2 = semanticKey2 instanceof Set ? semanticKey2 : new Set(semanticKey2);
  
  // Interseção: tokens que estão em ambos os sets
  return new Set([...set1].filter(token => set2.has(token)));
}

/**
 * Calcula overlap_count (quantidade de tokens em comum)
 */
export function calculateOverlapCount(semanticKey1, semanticKey2) {
  const overlap = calculateOverlap(semanticKey1, semanticKey2);
  return overlap.size;
}

/**
 * Calcula overlap_ratio (proporção de overlap em relação ao tamanho da chave candidata)
 * overlap_ratio = overlap_count / tamanho(candidato_semantic_key)
 */
export function calculateOverlapRatio(semanticKey1, semanticKey2) {
  const set2 = semanticKey2 instanceof Set ? semanticKey2 : new Set(semanticKey2);
  
  if (set2.size === 0) {
    return 0;
  }
  
  const overlapCount = calculateOverlapCount(semanticKey1, semanticKey2);
  return overlapCount / set2.size;
}

/**
 * Verifica se um candidato atende aos critérios de compatibilidade
 * Critérios (OR):
 * - overlap_count >= 2
 * - overlap_ratio >= 0.30
 */
export function isCompatible(empresaSemanticKey, candidatoSemanticKey) {
  const overlapCount = calculateOverlapCount(empresaSemanticKey, candidatoSemanticKey);
  const overlapRatio = calculateOverlapRatio(empresaSemanticKey, candidatoSemanticKey);
  
  return overlapCount >= 2 || overlapRatio >= 0.30;
}

/**
 * Converte Set para Array (útil para serialização em JSON)
 */
export function semanticKeyToArray(semanticKey) {
  if (!semanticKey) return [];
  const set = semanticKey instanceof Set ? semanticKey : new Set(semanticKey);
  return Array.from(set).sort(); // Ordenado para facilitar comparação
}

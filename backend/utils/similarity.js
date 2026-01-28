/**
 * Utilitário para cálculo de similaridade entre textos
 * Implementa Jaccard similarity e fuzzy ratio
 */

import { normalizeText, tokenize } from './textNormalize.js';
import { compareTwoStrings } from 'string-similarity';

/**
 * Calcula Jaccard similarity (token overlap)
 * Retorna valor entre 0 e 1
 */
export function jaccardSimilarity(text1, text2) {
  if (!text1 || !text2) return 0;
  
  const tokens1 = new Set(tokenize(text1));
  const tokens2 = new Set(tokenize(text2));
  
  if (tokens1.size === 0 && tokens2.size === 0) return 1;
  if (tokens1.size === 0 || tokens2.size === 0) return 0;
  
  const intersection = new Set([...tokens1].filter(x => tokens2.has(x)));
  const union = new Set([...tokens1, ...tokens2]);
  
  return intersection.size / union.size;
}

/**
 * Calcula fuzzy ratio usando string-similarity (Dice coefficient)
 * Retorna valor entre 0 e 1
 */
export function fuzzyRatio(text1, text2) {
  if (!text1 || !text2) return 0;
  
  const normalized1 = normalizeText(text1);
  const normalized2 = normalizeText(text2);
  
  if (normalized1 === normalized2) return 1;
  if (normalized1.length === 0 || normalized2.length === 0) return 0;
  
  return compareTwoStrings(normalized1, normalized2);
}

/**
 * Calcula similaridade combinada (Jaccard + Fuzzy)
 * Retorna valor entre 0 e 1
 * Peso: 50% Jaccard + 50% Fuzzy
 */
export function combinedSimilarity(text1, text2) {
  const jaccard = jaccardSimilarity(text1, text2);
  const fuzzy = fuzzyRatio(text1, text2);
  
  // Média ponderada (pode ser ajustada)
  return (jaccard * 0.5) + (fuzzy * 0.5);
}

/**
 * Calcula score de similaridade entre atividades da empresa e descrição do candidato
 */
export function calculateSimilarityScore(companyActivities, candidateText) {
  if (!companyActivities || !candidateText) return 0;
  
  // Combinar cclass_trib + descricao_reduzida do candidato
  const candidateFullText = candidateText;
  
  return combinedSimilarity(companyActivities, candidateFullText);
}

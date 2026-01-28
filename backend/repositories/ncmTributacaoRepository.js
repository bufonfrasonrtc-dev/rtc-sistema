/**
 * Repositório para acesso a dados de tributação NCM (ncm_tributacao_rtc)
 */

// Schema do banco de dados
const DB_SCHEMA = 'PROJETOBEF';

/**
 * Busca registros de tributação por NCM/NBS
 * Retorna array de candidatos
 */
export async function findNcmTributacaoByNcm(pgPool, ncmNbs) {
  if (!pgPool || !ncmNbs) {
    throw new Error('pgPool e ncmNbs são obrigatórios');
  }
  
  // Tratar NCM como texto, preservando zeros à esquerda
  const ncmNormalized = String(ncmNbs).trim();
  
  const result = await pgPool.query(`
    SELECT 
      id,
      ncm_nbs,
      cst,
      cclass_trib,
      descricao_reduzida,
      reducao_ibs,
      reducao_cbs,
      anexo,
      tipo,
      legislacao,
      hiperlink
    FROM ${DB_SCHEMA}.ncm_tributacao_rtc
    WHERE ncm_nbs = $1
    ORDER BY "createdAt" ASC
  `, [ncmNormalized]);
  
  return result.rows;
}

/**
 * Busca múltiplos NCMs de uma vez (otimização para validação em lote)
 * Retorna um Map: ncm_nbs -> array de candidatos
 */
export async function findNcmTributacaoByNcmsBatch(pgPool, ncmList) {
  if (!pgPool || !ncmList || ncmList.length === 0) {
    return new Map();
  }
  
  // Normalizar NCMs e remover duplicatas
  const normalizedNcms = [...new Set(ncmList.map(ncm => String(ncm).trim()))];
  
  if (normalizedNcms.length === 0) {
    return new Map();
  }
  
  // Buscar todos os NCMs de uma vez usando ANY array
  const result = await pgPool.query(`
    SELECT 
      id,
      ncm_nbs,
      cst,
      cclass_trib,
      descricao_reduzida,
      reducao_ibs,
      reducao_cbs,
      anexo,
      tipo,
      legislacao,
      hiperlink
    FROM ${DB_SCHEMA}.ncm_tributacao_rtc
    WHERE ncm_nbs = ANY($1::text[])
    ORDER BY ncm_nbs, "createdAt" ASC
  `, [normalizedNcms]);
  
  // Agrupar por NCM
  // ✅ CORREÇÃO: Normalizar ncm_nbs do banco também para garantir match exato
  const candidatesByNcm = new Map();
  result.rows.forEach(row => {
    // Normalizar o NCM do banco da mesma forma que os NCMs de entrada
    const ncm = String(row.ncm_nbs || '').trim();
    if (!candidatesByNcm.has(ncm)) {
      candidatesByNcm.set(ncm, []);
    }
    candidatesByNcm.get(ncm).push(row);
  });
  
  // Garantir que todos os NCMs estão no Map (mesmo sem resultados)
  normalizedNcms.forEach(ncm => {
    if (!candidatesByNcm.has(ncm)) {
      candidatesByNcm.set(ncm, []);
    }
  });
  
  return candidatesByNcm;
}

/**
 * Busca um registro específico por CST e CCLASSTRIB
 */
export async function findNcmTributacaoByCstAndCclass(pgPool, ncmNbs, cst, cclassTrib) {
  if (!pgPool || !ncmNbs || !cst || !cclassTrib) {
    throw new Error('Parâmetros obrigatórios faltando');
  }
  
  const result = await pgPool.query(`
    SELECT 
      id,
      ncm_nbs,
      cst,
      cclass_trib,
      descricao_reduzida,
      reducao_ibs,
      reducao_cbs,
      anexo,
      tipo,
      legislacao,
      hiperlink
    FROM ${DB_SCHEMA}.ncm_tributacao_rtc
    WHERE ncm_nbs = $1 
      AND cst = $2 
      AND cclass_trib = $3
    LIMIT 1
  `, [String(ncmNbs).trim(), String(cst).trim(), String(cclassTrib).trim()]);
  
  return result.rows.length > 0 ? result.rows[0] : null;
}

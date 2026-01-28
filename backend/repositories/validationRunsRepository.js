/**
 * Repositório para acesso a dados de auditoria (validation_runs)
 */

// Schema do banco de dados
const DB_SCHEMA = 'PROJETOBEF';

/**
 * Cria um registro de auditoria
 */
export async function createValidationRun(pgPool, data) {
  if (!pgPool) {
    throw new Error('pgPool é obrigatório');
  }
  
  const {
    userId,
    companyId,
    ncmNbs,
    statusValidacao,
    resultadoFinal,
    trilhaDecisao
  } = data;
  
  const id = `validation-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  const result = await pgPool.query(`
    INSERT INTO ${DB_SCHEMA}.validation_runs (
      id,
      "userId",
      "companyId",
      ncm_nbs,
      status_validacao,
      resultado_final,
      trilha_decisao,
      "createdAt"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
    RETURNING *
  `, [
    id,
    userId,
    companyId,
    String(ncmNbs).trim(),
    statusValidacao,
    JSON.stringify(resultadoFinal),
    JSON.stringify(trilhaDecisao)
  ]);
  
  return result.rows[0];
}

/**
 * Busca histórico de validações
 */
export async function getValidationHistory(pgPool, filters = {}) {
  if (!pgPool) {
    throw new Error('pgPool é obrigatório');
  }
  
  const { userId, companyId, ncmNbs, limit = 100 } = filters;
  
  let query = `SELECT * FROM ${DB_SCHEMA}.validation_runs WHERE 1=1`;
  const params = [];
  let paramIndex = 1;
  
  if (userId) {
    query += ` AND "userId" = $${paramIndex++}`;
    params.push(userId);
  }
  
  if (companyId) {
    query += ` AND "companyId" = $${paramIndex++}`;
    params.push(companyId);
  }
  
  if (ncmNbs) {
    query += ` AND ncm_nbs = $${paramIndex++}`;
    params.push(String(ncmNbs).trim());
  }
  
  query += ` ORDER BY "createdAt" DESC LIMIT $${paramIndex++}`;
  params.push(limit);
  
  const result = await pgPool.query(query, params);
  
  // Parse JSONB fields
  return result.rows.map(row => ({
    ...row,
    resultado_final: typeof row.resultado_final === 'string' 
      ? JSON.parse(row.resultado_final) 
      : row.resultado_final,
    trilha_decisao: typeof row.trilha_decisao === 'string'
      ? JSON.parse(row.trilha_decisao)
      : row.trilha_decisao
  }));
}

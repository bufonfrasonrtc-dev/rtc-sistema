/**
 * Helper para validação automática de produtos
 * Usado quando produtos são inseridos/atualizados com cod_ncm
 */

import { validarClassificacaoTributaria } from './classificacaoService.js';

// Schema do banco de dados
const DB_SCHEMA = 'PROJETOBEF';

/**
 * Valida e atualiza produto automaticamente baseado no NCM
 * Retorna true se atualizado com sucesso, false caso contrário
 * Erros são logados mas não lançados (não deve quebrar o fluxo principal)
 */
/**
 * Timeout wrapper para evitar travamentos
 */
function withTimeout(promise, timeoutMs, errorMessage) {
  return Promise.race([
    promise,
    new Promise((_, reject) => 
      setTimeout(() => reject(new Error(errorMessage || `Timeout após ${timeoutMs}ms`)), timeoutMs)
    )
  ]);
}

export async function validateAndUpdateProduct(pgPool, productId, ncmNbs, companyId, userId, options = {}) {
  if (!ncmNbs || !companyId || !userId || !productId) {
    console.warn('[Auto-Validation] Parâmetros insuficientes para validação automática');
    return false;
  }

  const startTime = Date.now();
  console.log(`[Validate-Product] 🚀 Iniciando validação: Produto ${productId}, NCM ${ncmNbs}`);
  console.log(`[Validate-Product] ⏰ Timestamp: ${new Date().toISOString()}`);

  try {
    // Executar validação com timeout de 5 segundos
    // REGRA A/B1: < 0.2s, REGRA B2 (Super Chaves Semânticas): < 0.05s
    // Timeout reduzido pois não há mais IA síncrona
    console.log(`[Validate-Product] ⏱️ Iniciando validação com timeout de 5s...`);
    const resultado = await withTimeout(
      validarClassificacaoTributaria(pgPool, ncmNbs, companyId, userId, options),
      5000, // 5 segundos (suficiente para todas as regras sem IA)
      `Timeout na validação do NCM ${ncmNbs} após 5 segundos`
    );

    const validationTime = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`[Validate-Product] Validação concluída em ${validationTime}s: NCM ${ncmNbs}, Status: ${resultado.status_validacao}`);

    // Verificar se resultado tem dados de tributação
    if (!resultado.cst || !resultado.cclass_trib) {
      console.warn(`[Auto-Validation] Produto ${productId}: Validação não retornou dados completos`);
      return false;
    }

    // Atualizar produto com dados de tributação
    await pgPool.query(`
      UPDATE ${DB_SCHEMA}.products
      SET 
        cst = $1,
        cclass_trib = $2,
        descricao_reduzida = $3,
        reducao_ibs = $4,
        reducao_cbs = $5,
        anexo = $6,
        tipo = $7,
        legislacao = $8,
        hiperlink = $9,
        "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = $10
    `, [
      resultado.cst,
      resultado.cclass_trib,
      resultado.descricao_reduzida || null,
      resultado.reducao_ibs !== undefined && resultado.reducao_ibs !== null 
        ? parseFloat(resultado.reducao_ibs) 
        : null,
      resultado.reducao_cbs !== undefined && resultado.reducao_cbs !== null 
        ? parseFloat(resultado.reducao_cbs) 
        : null,
      resultado.anexo || null,
      resultado.tipo || null,
      resultado.legislacao || null,
      resultado.hiperlink || null,
      productId
    ]);

    const totalTime = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`[Validate-Product] ✅ Produto ${productId} atualizado com sucesso em ${totalTime}s (NCM: ${ncmNbs}, Status: ${resultado.status_validacao})`);
    return true;
  } catch (error) {
    // Logar erro mas não quebrar o fluxo
    const totalTime = ((Date.now() - startTime) / 1000).toFixed(2);
    console.error(`[Validate-Product] ❌ Erro ao validar produto ${productId} (NCM: ${ncmNbs}) após ${totalTime}s:`, error.message);
    if (error.stack) {
      console.error(`[Validate-Product] Stack trace:`, error.stack);
    }
    return false;
  }
}

/**
 * Valida produto de forma assíncrona (não bloqueia)
 * Útil para importações em lote
 */
export async function validateProductAsync(pgPool, productId, ncmNbs, companyId, userId) {
  // Executar em background sem aguardar
  setImmediate(async () => {
    try {
      await validateAndUpdateProduct(pgPool, productId, ncmNbs, companyId, userId);
    } catch (error) {
      console.error(`[Auto-Validation Async] Erro ao validar produto ${productId}:`, error.message);
    }
  });
}

/**
 * Valida múltiplos produtos em paralelo (otimizado)
 */
export async function validateProductsBatch(pgPool, products, companyId, userId) {
  const results = await Promise.allSettled(
    products.map(product => 
      validateAndUpdateProduct(
        pgPool,
        product.id,
        product.cod_ncm,
        companyId,
        userId
      )
    )
  );
  
  return results.map((result, index) => ({
    productId: products[index].id,
    ncm: products[index].cod_ncm,
    success: result.status === 'fulfilled' && result.value === true,
    error: result.status === 'rejected' ? result.reason?.message : null
  }));
}

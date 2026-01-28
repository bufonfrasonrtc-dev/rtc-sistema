/**
 * Serviço para validação em lote (validate-all)
 * NOVO MODELO: 2 FASES + POPUP GLOBAL
 * 
 * FASE 1: Execução rápida (sem popup)
 * - Validar automaticamente apenas quando não há matches (0 matches -> Regra A)
 * - Identificar NCMs pendentes (1+ matches) -> sempre mostrar no popup para confirmação
 * - Consolidar descricoes_reduzidas pendentes (deduplicadas)
 * - ✅ MELHORIA DE SEGURANÇA: Mesmo com 1 match, usuário deve confirmar antes de aplicar
 * 
 * FASE 2: Salvar preferências e finalizar (endpoint separado)
 * - Persistir preferências
 * - Reprocessar NCMs pendentes
 * - Aplicar resultados conforme escolhas do usuário
 */

// Schema do banco de dados
const DB_SCHEMA = 'PROJETOBEF';

// Valores padrão para Regra A (fallback)
const DEFAULT_VALUES = {
  cst: '001',
  cclass_trib: '000001',
  descricao_reduzida: 'Situações tributadas integralmente pelo IBS e CBS.',
  reducao_ibs: 0.00,
  reducao_cbs: 0.00,
  anexo: 'Sem Anexo',
  tipo: null,
  legislacao: 'Lcp 214 - Art. 4',
  hiperlink: 'https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm#art4'
};

/**
 * FASE 1: Execução rápida sem popup
 * Retorna resultado com status PENDENTE_POPUP_GLOBAL se houver pendências
 */
export async function executePhase1(pgPool, companyId, userId, validationJobs, jobId, requestStartTime) {
  const totalStartTime = Date.now();
  // ✅ OTIMIZAÇÃO: Log reduzido para melhor performance
  console.log(`[Validate-All FASE 1] Iniciando... Company: ${companyId}`);
  
  // ✅ OTIMIZAÇÃO: Buscar produtos em uma única query (evita duplicação)
  const allProductsToUpdate = await pgPool.query(`
    SELECT id, cod_ncm
    FROM ${DB_SCHEMA}.products
    WHERE "companyId" = $1
      AND cod_ncm IS NOT NULL
      AND cod_ncm != ''
      AND (cst IS NULL OR cclass_trib IS NULL)
    ORDER BY cod_ncm
  `, [companyId]);
  
  // Extrair NCMs únicos da mesma query (mais eficiente)
  const uniqueNcms = new Set();
  allProductsToUpdate.rows.forEach(row => {
    const ncm = String(row.cod_ncm || '').trim();
    if (ncm) uniqueNcms.add(ncm);
  });
  
  // Converter para array de objetos (formato esperado)
  const productsToValidate = Array.from(uniqueNcms).map(ncm => ({ cod_ncm: ncm }));
  
  if (productsToValidate.length === 0) {
    console.log(`[Validate-All FASE 1] Nenhum produto precisa ser validado`);
    validationJobs.set(jobId, {
      status: 'completed',
      progress: 100,
      total: 0,
      validated: 0,
      errors: 0,
      startTime: validationJobs.get(jobId).startTime,
      endTime: new Date().toISOString(),
      companyId,
      userId
    });
    return { status: 'completed', validated: 0, errors: 0 };
  }
  
  // Agrupar produtos por NCM
  // ✅ CORREÇÃO: Normalizar NCM para garantir match exato
  const productsByNcm = new Map();
  allProductsToUpdate.rows.forEach(product => {
    const ncm = String(product.cod_ncm || '').trim();
    if (!productsByNcm.has(ncm)) {
      productsByNcm.set(ncm, []);
    }
    productsByNcm.get(ncm).push(product);
  });
  
  // Buscar TODOS os candidatos de uma vez (batch query)
  // ✅ CORREÇÃO: Normalizar NCMs antes de buscar
  const { findNcmTributacaoByNcmsBatch } = await import('../repositories/ncmTributacaoRepository.js');
  const allNcmList = Array.from(uniqueNcms);
  const candidatesByNcmMap = await findNcmTributacaoByNcmsBatch(pgPool, allNcmList);
  
  // Carregar preferências da empresa (se existirem)
  const preferencesResult = await pgPool.query(`
    SELECT descricao_reduzida
    FROM ${DB_SCHEMA}.company_descricao_reduzida_preferences
    WHERE "companyId" = $1 AND "isAllowed" = true
  `, [companyId]);
  const allowedDescricoes = new Set(preferencesResult.rows.map(r => r.descricao_reduzida));
  
  let validated = 0;
  let errors = 0;
  const pendingNcms = []; // NCMs com 1+ matches que não foram resolvidos
  const descricoesReduzidasSet = new Set(); // Para consolidar descrições pendentes
  const descricoesCount = new Map(); // Contagem por descrição
  
  // ✅ OTIMIZAÇÃO: Acumular produtos para batch update (reduz queries ao banco)
  const productsToUpdateBatch = []; // { productIds: [], result: {} }
  
  // Processar cada NCM
  for (const ncmRow of productsToValidate) {
    // ✅ CORREÇÃO: Normalizar NCM para garantir match exato no Map
    const ncm = String(ncmRow.cod_ncm || '').trim();
    const candidates = candidatesByNcmMap.get(ncm) || [];
    const ncmProducts = productsByNcm.get(ncm) || [];
    
    if (ncmProducts.length === 0) continue;
    
    try {
      // REGRA A: 0 matches -> aplicar fallback automaticamente (acumular para batch)
      if (candidates.length === 0) {
        const productIds = ncmProducts.map(p => p.id);
        productsToUpdateBatch.push({
          productIds,
          result: DEFAULT_VALUES
        });
        validated += ncmProducts.length;
        continue;
      }
      
      // ✅ MELHORIA DE SEGURANÇA: REGRA B1 e B2 -> sempre mostrar no popup para confirmação
      // REGRA B1: 1 match -> mostrar no popup para confirmação do usuário
      // REGRA B2: 2+ matches -> mostrar no popup para escolha do usuário
      if (candidates.length >= 1) {
        // Coletar descrições reduzidas para o popup global
        candidates.forEach(c => {
          if (c.descricao_reduzida) {
            descricoesReduzidasSet.add(c.descricao_reduzida);
            descricoesCount.set(
              c.descricao_reduzida,
              (descricoesCount.get(c.descricao_reduzida) || 0) + 1
            );
          }
        });
        
        // ✅ SEMPRE adicionar ao popup para confirmação do usuário (mais segurança)
        // Mesmo com 1 match, o usuário deve confirmar antes de aplicar
        pendingNcms.push({ ncm, candidates, products: ncmProducts });
      }
    } catch (error) {
      // ✅ OTIMIZAÇÃO: Log apenas se for erro crítico (não para cada NCM)
      if (errors === 0) {
        console.error(`[Validate-All FASE 1] Erro ao processar NCM ${ncm}:`, error.message);
      }
      errors += ncmProducts.length;
    }
  }
  
  // ✅ OTIMIZAÇÃO: Executar batch update de uma vez (muito mais rápido)
  if (productsToUpdateBatch.length > 0) {
    await applyBatchResultsToProducts(pgPool, productsToUpdateBatch);
  }
  
  const totalTime = ((Date.now() - totalStartTime) / 1000).toFixed(2);
  console.log(`[Validate-All FASE 1] Concluida em ${totalTime}s: ${validated} validados, ${pendingNcms.length} pendentes`);
  
  // Se houver pendências, retornar status PENDENTE_POPUP_GLOBAL
  if (pendingNcms.length > 0) {
    // Converter Set para Array e ordenar por contagem
    const descricoesArray = Array.from(descricoesReduzidasSet).map(desc => ({
      descricao_reduzida: desc,
      count: descricoesCount.get(desc) || 0
    })).sort((a, b) => b.count - a.count);
    
    validationJobs.set(jobId, {
      status: 'PENDENTE_POPUP_GLOBAL',
      progress: 100,
      total: productsToValidate.length,
      validated,
      errors,
      pendingNcmsCount: pendingNcms.length,
      descricoes_reduzidas: descricoesArray,
      startTime: validationJobs.get(jobId).startTime,
      endTime: new Date().toISOString(),
      companyId,
      userId,
      phase1Time: parseFloat(totalTime)
    });
    
    return {
      status: 'PENDENTE_POPUP_GLOBAL',
      validated,
      errors,
      pendingNcmsCount: pendingNcms.length,
      descricoes_reduzidas: descricoesArray,
      pendingNcms // Armazenar para FASE 2
    };
  }
  
  // Sem pendências -> conclusão final
  validationJobs.set(jobId, {
    status: 'completed',
    progress: 100,
    total: productsToValidate.rows.length,
    validated,
    errors,
    startTime: validationJobs.get(jobId).startTime,
    endTime: new Date().toISOString(),
    companyId,
    userId,
    phase1Time: parseFloat(totalTime)
  });
  
  return { status: 'completed', validated, errors };
}

/**
 * Aplicar resultado de validação a uma lista de produtos
 * @deprecated Use applyBatchResultsToProducts para melhor performance
 */
async function applyResultToProducts(pgPool, products, result) {
  if (products.length === 0) return;
  
  const productIds = products.map(p => p.id);
  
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
    WHERE id = ANY($10::text[])
  `, [
    result.cst,
    result.cclass_trib,
    result.descricao_reduzida || null,
    result.reducao_ibs !== undefined && result.reducao_ibs !== null ? parseFloat(result.reducao_ibs) : null,
    result.reducao_cbs !== undefined && result.reducao_cbs !== null ? parseFloat(result.reducao_cbs) : null,
    result.anexo || null,
    result.tipo || null,
    result.legislacao || null,
    result.hiperlink || null,
    productIds
  ]);
}

/**
 * ✅ OTIMIZAÇÃO: Aplicar múltiplos resultados em batch (muito mais rápido)
 * Agrupa produtos com mesmo resultado e faz UPDATE em lote
 */
async function applyBatchResultsToProducts(pgPool, batchUpdates) {
  if (batchUpdates.length === 0) return;
  
  // Agrupar por resultado (mesmos valores = mesmo UPDATE)
  const groupedByResult = new Map();
  batchUpdates.forEach(({ productIds, result }) => {
    const resultKey = JSON.stringify(result);
    if (!groupedByResult.has(resultKey)) {
      groupedByResult.set(resultKey, {
        result,
        productIds: []
      });
    }
    groupedByResult.get(resultKey).productIds.push(...productIds);
  });
  
  // Executar UPDATEs agrupados (muito mais eficiente)
  const updatePromises = Array.from(groupedByResult.values()).map(({ result, productIds }) => {
    return pgPool.query(`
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
      WHERE id = ANY($10::text[])
    `, [
      result.cst,
      result.cclass_trib,
      result.descricao_reduzida || null,
      result.reducao_ibs !== undefined && result.reducao_ibs !== null ? parseFloat(result.reducao_ibs) : null,
      result.reducao_cbs !== undefined && result.reducao_cbs !== null ? parseFloat(result.reducao_cbs) : null,
      result.anexo || null,
      result.tipo || null,
      result.legislacao || null,
      result.hiperlink || null,
      productIds
    ]);
  });
  
  // Executar todos os UPDATEs em paralelo
  await Promise.all(updatePromises);
}

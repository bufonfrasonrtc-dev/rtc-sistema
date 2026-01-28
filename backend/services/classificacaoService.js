/**
 * Serviço de Classificação Tributária
 * Motor de validação reestruturado - SEM IA SÍNCRONA
 * Implementa Super Chaves Semânticas determinísticas conforme especificação
 * PROMPT IA NCM CONSULTA - MELHORIA.txt
 */

import { findNcmTributacaoByNcm } from '../repositories/ncmTributacaoRepository.js';
import { getCompanyForClassification, buildCompanySemanticKey } from '../repositories/companiesRepository.js';
import { createValidationRun } from '../repositories/validationRunsRepository.js';
import { 
  generateSemanticKey, 
  calculateOverlapCount, 
  calculateOverlapRatio, 
  isCompatible,
  semanticKeyToArray 
} from '../utils/semanticKeys.js';

// Valores padrão para Regra A (NCM não consta)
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
 * Status de validação (enum atualizado)
 * Removidos: MULTIPLOS_MATCHES_IA, IA_INCONCLUSIVA_REQUER_REVISAO, IA_FALHOU_REQUER_REVISAO
 * Adicionados: MULTIPLOS_MATCHES_RESOLVIDO_SEMANTICAMENTE, MULTIPLOS_MATCHES_AMBIGUO, NAO_APLICAVEL_A_ATIVIDADE
 */
export const STATUS_VALIDACAO = {
  DEFAULT_NAO_CONSTA: 'DEFAULT_NAO_CONSTA',
  UNICO_MATCH: 'UNICO_MATCH',
  MULTIPLOS_MATCHES_RESOLVIDO_SEMANTICAMENTE: 'MULTIPLOS_MATCHES_RESOLVIDO_SEMANTICAMENTE',
  MULTIPLOS_MATCHES_AMBIGUO: 'MULTIPLOS_MATCHES_AMBIGUO',
  NAO_APLICAVEL_A_ATIVIDADE: 'NAO_APLICAVEL_A_ATIVIDADE'
};

/**
 * Valida classificação tributária
 * Função principal do motor - REESTRUTURADA SEM IA SÍNCRONA
 * 
 * Entrada:
 * - ncm_nbs: string (sempre texto, preservar zeros à esquerda)
 * - company_id: companies.id
 * - user_id: users.id
 * - company: objeto empresa pré-carregado (opcional, para otimização)
 * - skipAudit: boolean (opcional, pular auditoria para validações em lote)
 * 
 * Saída:
 * - cst, cclass_trib, descricao_reduzida, reducao_ibs, reducao_cbs, anexo, legislacao, hiperlink
 * - status_validacao
 * - trilha_decisao (jsonb)
 */
export async function validarClassificacaoTributaria(pgPool, ncmNbs, companyId, userId, options = {}) {
  if (!pgPool || !ncmNbs || !companyId || !userId) {
    throw new Error('Parâmetros obrigatórios faltando');
  }
  
  const { company: preloadedCompany = null, skipAudit = false, skipDetailedLogs = false } = options;

  const stepStartTime = Date.now();
  const ncmNbsTrimmed = String(ncmNbs).trim();
  
  // ✅ OTIMIZAÇÃO: Reduzir logs em validação em lote
  if (!skipDetailedLogs) {
    console.log(`[Motor-Validação] 🚀 Iniciando validação para NCM: ${ncmNbsTrimmed}, Company: ${companyId}`);
  }

  // ✅ OTIMIZAÇÃO: Trilha de decisão simplificada em lote (menos dados)
  const trilhaDecisao = skipDetailedLogs ? {
    timestamp: new Date().toISOString(),
    ncm_nbs: ncmNbsTrimmed,
    company_id: companyId,
    user_id: userId,
    steps: []
  } : {
    timestamp: new Date().toISOString(),
    ncm_nbs: ncmNbsTrimmed,
    company_id: companyId,
    user_id: userId,
    steps: []
  };

  try {
    // ==========================================
    // PASSO 1: Buscar candidatos na tabela ncm_tributacao_rtc
    // ==========================================
    const queryStartTime = Date.now();
    // ✅ OTIMIZAÇÃO: Usar candidatos pré-carregados se disponíveis (batch query)
    let candidates = options.preloadedCandidates || null;
    if (!candidates) {
      candidates = await findNcmTributacaoByNcm(pgPool, ncmNbs);
    }
    const queryTime = ((Date.now() - queryStartTime) / 1000).toFixed(3);
    if (!skipDetailedLogs) {
      console.log(`[Motor-Validação] 📊 Passo 1: Busca NCM ${candidates ? 'usada do cache' : 'concluída'} em ${queryTime}s - ${candidates.length} candidato(s) encontrado(s)`);
    }
    
    // ✅ OTIMIZAÇÃO: Trilha simplificada em lote
    if (!skipDetailedLogs) {
      trilhaDecisao.steps.push({
        step: 'query_ncm_tributacao',
        candidates_found: candidates.length,
        candidates: candidates.map(c => ({
          id: c.id,
          cst: c.cst,
          cclass_trib: c.cclass_trib
        }))
      });
    }

    // ==========================================
    // REGRA A: NCM/NBS não consta na tabela
    // ==========================================
    if (candidates.length === 0) {
      if (!skipDetailedLogs) {
        console.log(`[Motor-Validação] 📋 REGRA A aplicada: NCM ${ncmNbsTrimmed} não consta na tabela - usando valores padrão`);
      }
      const resultado = {
        ...DEFAULT_VALUES,
        status_validacao: STATUS_VALIDACAO.DEFAULT_NAO_CONSTA
      };

      if (!skipDetailedLogs) {
        trilhaDecisao.steps.push({
          step: 'regra_a',
          motivo: 'NCM não encontrado na tabela ncm_tributacao_rtc',
          valores_aplicados: DEFAULT_VALUES
        });
      }

      // Persistir auditoria (pular em validações em lote para performance)
      if (!skipAudit) {
        const auditStartTime = Date.now();
        await createValidationRun(pgPool, {
          userId,
          companyId,
          ncmNbs,
          statusValidacao: STATUS_VALIDACAO.DEFAULT_NAO_CONSTA,
          resultadoFinal: resultado,
          trilhaDecisao
        });
        const auditTime = ((Date.now() - auditStartTime) / 1000).toFixed(3);
        if (!skipDetailedLogs) {
          console.log(`[Motor-Validação] 💾 Auditoria salva em ${auditTime}s`);
        }
      }

      const totalTime = ((Date.now() - stepStartTime) / 1000).toFixed(2);
      if (!skipDetailedLogs) {
        console.log(`[Motor-Validação] ✅ Validação concluída em ${totalTime}s (REGRA A)`);
      }
      return {
        ...resultado,
        trilha_decisao: trilhaDecisao
      };
    }

    // ==========================================
    // REGRA B1: Match único
    // ==========================================
    if (candidates.length === 1) {
      if (!skipDetailedLogs) {
        console.log(`[Motor-Validação] 📋 REGRA B1 aplicada: Match único para NCM ${ncmNbsTrimmed}`);
      }
      const candidate = candidates[0];
      const resultado = {
        cst: candidate.cst,
        cclass_trib: candidate.cclass_trib,
        descricao_reduzida: candidate.descricao_reduzida,
        reducao_ibs: candidate.reducao_ibs ? parseFloat(candidate.reducao_ibs) : null,
        reducao_cbs: candidate.reducao_cbs ? parseFloat(candidate.reducao_cbs) : null,
        anexo: candidate.anexo,
        tipo: candidate.tipo,
        legislacao: candidate.legislacao,
        hiperlink: candidate.hiperlink,
        status_validacao: STATUS_VALIDACAO.UNICO_MATCH
      };

      if (!skipDetailedLogs) {
        trilhaDecisao.steps.push({
          step: 'regra_b1',
          motivo: 'Match único encontrado',
          candidate_id: candidate.id
        });
      }

      if (!skipAudit) {
        const auditStartTime = Date.now();
        await createValidationRun(pgPool, {
          userId,
          companyId,
          ncmNbs,
          statusValidacao: STATUS_VALIDACAO.UNICO_MATCH,
          resultadoFinal: resultado,
          trilhaDecisao
        });
        const auditTime = ((Date.now() - auditStartTime) / 1000).toFixed(3);
        if (!skipDetailedLogs) {
          console.log(`[Motor-Validação] 💾 Auditoria salva em ${auditTime}s`);
        }
      }

      const totalTime = ((Date.now() - stepStartTime) / 1000).toFixed(2);
      if (!skipDetailedLogs) {
        console.log(`[Motor-Validação] ✅ Validação concluída em ${totalTime}s (REGRA B1)`);
      }
      return {
        ...resultado,
        trilha_decisao: trilhaDecisao
      };
    }

    // ==========================================
    // REGRA B2: Múltiplos matches - Super Chaves Semânticas
    // ==========================================
    if (!skipDetailedLogs) {
      console.log(`[Motor-Validação] 📋 REGRA B2 aplicada: ${candidates.length} matches encontrados para NCM ${ncmNbsTrimmed}`);
    }
    
    // Passo 2: Carregar empresa e construir Super Chave Semântica da Empresa
    // ✅ OTIMIZAÇÃO: Cachear super chave da empresa (não recalcular para cada NCM)
    const companyStartTime = Date.now();
    let company = preloadedCompany;
    let empresaSemanticKey = options.preloadedCompanySemanticKey || null;
    
    if (!company) {
      company = await getCompanyForClassification(pgPool, companyId);
      if (!company) {
        throw new Error('Empresa não encontrada');
      }
    }
    
    // Construir super chave apenas se não estiver pré-carregada
    if (!empresaSemanticKey) {
      empresaSemanticKey = buildCompanySemanticKey(company);
    }
    
    const companyTime = ((Date.now() - companyStartTime) / 1000).toFixed(3);
    if (!skipDetailedLogs) {
      console.log(`[Motor-Validação] 🏢 Passo 2: Empresa ${preloadedCompany ? 'usada do cache' : 'carregada'} em ${companyTime}s - ${company.nomeEmpresa}`);
      console.log(`[Motor-Validação] 🔑 Super Chave da Empresa: ${empresaSemanticKey.size} tokens`);
    }
    
    if (!skipDetailedLogs) {
      trilhaDecisao.steps.push({
        step: 'load_company',
        company_name: company.nomeEmpresa,
        empresa_semantic_key: semanticKeyToArray(empresaSemanticKey),
        empresa_semantic_key_size: empresaSemanticKey.size
      });
    }

    // Passo 3: Construir Super Chaves Semânticas dos Candidatos
    const semanticStartTime = Date.now();
    const candidatesWithSemanticKeys = candidates.map(candidate => {
      // OTIMIZADO: Apenas descricao_reduzida (sem código cclass_trib)
      // Usar apenas descrições textuais para melhor compatibilidade semântica
      const candidateText = candidate.descricao_reduzida || '';
      const candidatoSemanticKey = generateSemanticKey(candidateText);
      
      // Calcular overlap
      const overlapCount = calculateOverlapCount(empresaSemanticKey, candidatoSemanticKey);
      const overlapRatio = calculateOverlapRatio(empresaSemanticKey, candidatoSemanticKey);
      const compatible = isCompatible(empresaSemanticKey, candidatoSemanticKey);
      
      return {
        ...candidate,
        candidato_semantic_key: candidatoSemanticKey,
        candidato_text: candidateText,
        overlap_count: overlapCount,
        overlap_ratio: overlapRatio,
        compatible
      };
    });

    const semanticTime = ((Date.now() - semanticStartTime) / 1000).toFixed(3);
    if (!skipDetailedLogs) {
      console.log(`[Motor-Validação] 🔑 Passo 3: Super Chaves Semânticas calculadas em ${semanticTime}s`);
    }

    // ✅ OTIMIZAÇÃO: Trilha simplificada em lote
    if (!skipDetailedLogs) {
      trilhaDecisao.steps.push({
        step: 'calculate_semantic_keys',
        candidatos: candidatesWithSemanticKeys.map(c => ({
          id: c.id,
          cst: c.cst,
          cclass_trib: c.cclass_trib,
          candidato_semantic_key: semanticKeyToArray(c.candidato_semantic_key),
          candidato_semantic_key_size: c.candidato_semantic_key.size,
          overlap_count: c.overlap_count,
          overlap_ratio: c.overlap_ratio,
          compatible: c.compatible
        }))
      });
    }

    // Passo 4: Filtrar candidatos compatíveis
    const compatibleCandidates = candidatesWithSemanticKeys.filter(c => c.compatible);
    if (!skipDetailedLogs) {
      console.log(`[Motor-Validação] 🎯 Passo 4: ${compatibleCandidates.length} candidato(s) compatível(eis) de ${candidates.length} total`);
    }

    // Passo 5: Decisão final baseada em compatibilidade
    if (compatibleCandidates.length === 0) {
      // Nenhum candidato compatível → Não aplicável à atividade
      if (!skipDetailedLogs) {
        console.log(`[Motor-Validação] ⚠️ Nenhum candidato compatível - NCM não aplicável à atividade da empresa`);
      }
      
      const resultado = {
        ...DEFAULT_VALUES,
        status_validacao: STATUS_VALIDACAO.NAO_APLICAVEL_A_ATIVIDADE
      };

      if (!skipDetailedLogs) {
        trilhaDecisao.steps.push({
          step: 'regra_b2_nao_aplicavel',
          motivo: 'Nenhum candidato atendeu aos critérios de compatibilidade semântica',
          criterios: {
            overlap_count_minimo: 2,
            overlap_ratio_minimo: 0.30
          },
          candidatos_avaliados: candidatesWithSemanticKeys.length
        });
      }

      if (!skipAudit) {
        const auditStartTime = Date.now();
        await createValidationRun(pgPool, {
          userId,
          companyId,
          ncmNbs,
          statusValidacao: STATUS_VALIDACAO.NAO_APLICAVEL_A_ATIVIDADE,
          resultadoFinal: resultado,
          trilhaDecisao
        });
        const auditTime = ((Date.now() - auditStartTime) / 1000).toFixed(3);
        if (!skipDetailedLogs) {
          console.log(`[Motor-Validação] 💾 Auditoria salva em ${auditTime}s`);
        }
      }

      const totalTime = ((Date.now() - stepStartTime) / 1000).toFixed(2);
      if (!skipDetailedLogs) {
        console.log(`[Motor-Validação] ⚠️ Validação concluída em ${totalTime}s (REGRA B2 - NÃO APLICÁVEL)`);
      }
      return {
        ...resultado,
        trilha_decisao: trilhaDecisao
      };
    }

    if (compatibleCandidates.length === 1) {
      // Apenas 1 candidato compatível → Selecionar automaticamente
      if (!skipDetailedLogs) {
        console.log(`[Motor-Validação] ✅ 1 candidato compatível encontrado - seleção automática`);
      }
      const selectedCandidate = compatibleCandidates[0];
      
      const resultado = {
        cst: selectedCandidate.cst,
        cclass_trib: selectedCandidate.cclass_trib,
        descricao_reduzida: selectedCandidate.descricao_reduzida,
        reducao_ibs: selectedCandidate.reducao_ibs ? parseFloat(selectedCandidate.reducao_ibs) : null,
        reducao_cbs: selectedCandidate.reducao_cbs ? parseFloat(selectedCandidate.reducao_cbs) : null,
        anexo: selectedCandidate.anexo,
        tipo: selectedCandidate.tipo,
        legislacao: selectedCandidate.legislacao,
        hiperlink: selectedCandidate.hiperlink,
        status_validacao: STATUS_VALIDACAO.MULTIPLOS_MATCHES_RESOLVIDO_SEMANTICAMENTE
      };

      if (!skipDetailedLogs) {
        trilhaDecisao.steps.push({
          step: 'regra_b2_resolvido_semanticamente',
          motivo: 'Apenas 1 candidato compatível encontrado',
          selected_candidate_id: selectedCandidate.id,
          overlap_count: selectedCandidate.overlap_count,
          overlap_ratio: selectedCandidate.overlap_ratio
        });
      }

      if (!skipAudit) {
        const auditStartTime = Date.now();
        await createValidationRun(pgPool, {
          userId,
          companyId,
          ncmNbs,
          statusValidacao: STATUS_VALIDACAO.MULTIPLOS_MATCHES_RESOLVIDO_SEMANTICAMENTE,
          resultadoFinal: resultado,
          trilhaDecisao
        });
        const auditTime = ((Date.now() - auditStartTime) / 1000).toFixed(3);
        if (!skipDetailedLogs) {
          console.log(`[Motor-Validação] 💾 Auditoria salva em ${auditTime}s`);
        }
      }

      const totalTime = ((Date.now() - stepStartTime) / 1000).toFixed(2);
      if (!skipDetailedLogs) {
        console.log(`[Motor-Validação] ✅ Validação concluída em ${totalTime}s (REGRA B2 - RESOLVIDO SEMANTICAMENTE)`);
      }
      return {
        ...resultado,
        trilha_decisao: trilhaDecisao
      };
    }

    // Mais de 1 candidato compatível → Ambiguidade (requer revisão humana)
    if (!skipDetailedLogs) {
      console.log(`[Motor-Validação] ⚠️ ${compatibleCandidates.length} candidatos compatíveis - AMBIGUIDADE (requer revisão manual)`);
    }
    
    // Ordenar por overlap_ratio descendente para facilitar revisão
    compatibleCandidates.sort((a, b) => b.overlap_ratio - a.overlap_ratio);
    
    const resultado = {
      status_validacao: STATUS_VALIDACAO.MULTIPLOS_MATCHES_AMBIGUO,
      requires_manual_review: true,
      compatible_candidates: compatibleCandidates.map(c => ({
        id: c.id,
        cst: c.cst,
        cclass_trib: c.cclass_trib,
        descricao_reduzida: c.descricao_reduzida,
        overlap_count: c.overlap_count,
        overlap_ratio: c.overlap_ratio
      }))
    };

    if (!skipDetailedLogs) {
      trilhaDecisao.steps.push({
        step: 'regra_b2_ambiguo',
        motivo: `${compatibleCandidates.length} candidatos compatíveis encontrados - requer revisão manual`,
        candidatos_compatíveis: compatibleCandidates.map(c => ({
          id: c.id,
          cst: c.cst,
          cclass_trib: c.cclass_trib,
          overlap_count: c.overlap_count,
          overlap_ratio: c.overlap_ratio
        }))
      });
    }

    if (!skipAudit) {
      const auditStartTime = Date.now();
      await createValidationRun(pgPool, {
        userId,
        companyId,
        ncmNbs,
        statusValidacao: STATUS_VALIDACAO.MULTIPLOS_MATCHES_AMBIGUO,
        resultadoFinal: resultado,
        trilhaDecisao
      });
      const auditTime = ((Date.now() - auditStartTime) / 1000).toFixed(3);
      if (!skipDetailedLogs) {
        console.log(`[Motor-Validação] 💾 Auditoria salva em ${auditTime}s`);
      }
    }

    const totalTime = ((Date.now() - stepStartTime) / 1000).toFixed(2);
    if (!skipDetailedLogs) {
      console.log(`[Motor-Validação] ⚠️ Validação concluída em ${totalTime}s (REGRA B2 - AMBIGUO)`);
    }
    return {
      ...resultado,
      trilha_decisao: trilhaDecisao
    };

  } catch (error) {
    // Erro geral
    const totalTime = ((Date.now() - stepStartTime) / 1000).toFixed(2);
    console.error(`[Motor-Validação] ❌ ERRO GERAL após ${totalTime}s: ${error.message}`);
    if (error.stack && !skipDetailedLogs) {
      console.error(`[Motor-Validação] Stack trace:`, error.stack);
    }
    if (!skipDetailedLogs) {
      trilhaDecisao.steps.push({
        step: 'error',
        error: error.message
      });
    }

    throw error;
  }
}

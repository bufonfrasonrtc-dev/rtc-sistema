/**
 * Repositório para acesso a dados de empresas (companies)
 */

import { generateSemanticKey } from '../utils/semanticKeys.js';

// Schema do banco de dados
const DB_SCHEMA = 'PROJETOBEF';

/**
 * Busca empresa por ID e retorna dados relevantes para classificação tributária
 */
export async function getCompanyForClassification(pgPool, companyId) {
  if (!pgPool || !companyId) {
    throw new Error('pgPool e companyId são obrigatórios');
  }
  
  const result = await pgPool.query(`
    SELECT 
      id,
      cnpj,
      "nomeEmpresa",
      "regimeTributario",
      "atividadePrincipal",
      "cnaePrincipal",
      "cnaePrincipalDescricao",
      "cnaeSecundarios"
    FROM ${DB_SCHEMA}.companies
    WHERE id = $1
  `, [companyId]);
  
  if (result.rows.length === 0) {
    return null;
  }
  
  return result.rows[0];
}

/**
 * Monta texto consolidado de atividades da empresa
 * Usado para compatibilidade com código antigo
 */
export function buildAtividadesText(company) {
  if (!company) return '';
  
  const parts = [];
  
  if (company.atividadePrincipal) {
    parts.push(company.atividadePrincipal);
  }
  
  if (company.cnaePrincipalDescricao) {
    parts.push(company.cnaePrincipalDescricao);
  }
  
  // Processar CNAEs secundários (JSONB)
  if (company.cnaeSecundarios) {
    try {
      const secundarios = typeof company.cnaeSecundarios === 'string' 
        ? JSON.parse(company.cnaeSecundarios)
        : company.cnaeSecundarios;
      
      if (Array.isArray(secundarios)) {
        secundarios.forEach(cnae => {
          if (cnae && typeof cnae === 'object' && cnae.descricao) {
            parts.push(cnae.descricao);
          } else if (typeof cnae === 'string') {
            parts.push(cnae);
          }
        });
      }
    } catch (e) {
      // Ignorar erro de parsing JSON
      console.warn('Erro ao processar cnaeSecundarios:', e.message);
    }
  }
  
  return parts.join(' ').trim();
}

/**
 * Gera Super Chave Semântica da empresa
 * OTIMIZADO: Usa apenas DESCRIÇÕES dos CNAEs (primário e secundários)
 * Não inclui códigos ou atividadePrincipal - apenas descrições textuais
 */
export function buildCompanySemanticKey(company) {
  if (!company) {
    return new Set();
  }
  
  const textParts = [];
  
  // Apenas descrição do CNAE principal (não incluir código)
  if (company.cnaePrincipalDescricao) {
    textParts.push(company.cnaePrincipalDescricao);
  }
  
  // Processar CNAEs secundários - apenas descrições (não códigos)
  if (company.cnaeSecundarios) {
    try {
      const secundarios = typeof company.cnaeSecundarios === 'string' 
        ? JSON.parse(company.cnaeSecundarios)
        : company.cnaeSecundarios;
      
      if (Array.isArray(secundarios)) {
        secundarios.forEach(cnae => {
          // Apenas descrições, não códigos
          if (cnae && typeof cnae === 'object' && cnae.descricao) {
            textParts.push(cnae.descricao);
          }
          // Se for string, assumir que é descrição (não código numérico)
          else if (typeof cnae === 'string' && isNaN(cnae)) {
            textParts.push(cnae);
          }
        });
      }
    } catch (e) {
      console.warn('Erro ao processar cnaeSecundarios:', e.message);
    }
  }
  
  const fullText = textParts.join(' ').trim();
  return generateSemanticKey(fullText);
}

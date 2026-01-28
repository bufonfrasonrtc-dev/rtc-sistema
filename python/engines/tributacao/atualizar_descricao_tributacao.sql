-- ============================================
-- Script para atualizar descrição tributária
-- CST 001 e CCLASSTRIB 000001
-- ============================================

-- Atualizar registros na tabela ncm_tributacao_rtc
UPDATE ncm_tributacao_rtc
SET descricao_reduzida = 'Situações tributadas integralmente pelo IBS e CBS.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE cst = '001'
  AND cclass_trib = '000001'
  AND (descricao_reduzida = 'Tributação Normal' OR descricao_reduzida IS NULL);

-- Verificar quantos registros foram atualizados
SELECT 
  COUNT(*) as total_atualizados,
  cst,
  cclass_trib,
  descricao_reduzida
FROM ncm_tributacao_rtc
WHERE cst = '001' AND cclass_trib = '000001'
GROUP BY cst, cclass_trib, descricao_reduzida;

-- Atualizar produtos que já têm CST 001 e CCLASSTRIB 000001 mas descrição antiga
UPDATE products
SET descricao_reduzida = 'Situações tributadas integralmente pelo IBS e CBS.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE cst = '001'
  AND cclass_trib = '000001'
  AND (descricao_reduzida = 'Tributação Normal' OR descricao_reduzida IS NULL);

-- Verificar produtos atualizados
SELECT 
  COUNT(*) as produtos_atualizados,
  cst,
  cclass_trib,
  descricao_reduzida
FROM products
WHERE cst = '001' AND cclass_trib = '000001'
GROUP BY cst, cclass_trib, descricao_reduzida;

-- ============================================
-- DIAGNÓSTICO: Comparação de NCMs entre tabelas
-- Compara NCMs da tabela products com ncm_tributacao_rtc
-- ============================================

-- NCMs para verificar (da lista fornecida)
WITH ncm_list AS (
  SELECT unnest(ARRAY[
    '31021010',
    '33012921', 
    '85437099',
    '38089429',
    '87082999',
    '21069090'
  ]) AS ncm
)

-- 1. Verificar NCMs na tabela PRODUCTS
SELECT 
  'PRODUCTS' AS tabela,
  cod_ncm AS ncm_valor,
  LENGTH(cod_ncm) AS comprimento,
  cod_ncm = TRIM(cod_ncm) AS sem_espacos_inicio_fim,
  cod_ncm ~ '^[0-9]+$' AS apenas_numeros,
  ASCII(SUBSTRING(cod_ncm, 1, 1)) AS primeiro_char_ascii,
  COUNT(*) AS quantidade_produtos
FROM products
WHERE cod_ncm IN (SELECT ncm FROM ncm_list)
  AND cod_ncm IS NOT NULL
  AND cod_ncm != ''
GROUP BY cod_ncm
ORDER BY cod_ncm

UNION ALL

-- 2. Verificar NCMs na tabela NCM_TRIBUTACAO_RTC
SELECT 
  'NCM_TRIBUTACAO_RTC' AS tabela,
  ncm_nbs AS ncm_valor,
  LENGTH(ncm_nbs) AS comprimento,
  ncm_nbs = TRIM(ncm_nbs) AS sem_espacos_inicio_fim,
  ncm_nbs ~ '^[0-9]+$' AS apenas_numeros,
  ASCII(SUBSTRING(ncm_nbs, 1, 1)) AS primeiro_char_ascii,
  COUNT(*) AS quantidade_registros
FROM ncm_tributacao_rtc
WHERE ncm_nbs IN (SELECT ncm FROM ncm_list)
GROUP BY ncm_nbs
ORDER BY ncm_nbs;

-- ============================================
-- 3. COMPARAÇÃO DIRETA: NCMs que existem em PRODUCTS mas NÃO em NCM_TRIBUTACAO_RTC
-- ============================================
SELECT 
  p.cod_ncm AS ncm_produto,
  LENGTH(p.cod_ncm) AS comprimento_produto,
  COUNT(DISTINCT p.id) AS qtd_produtos,
  CASE 
    WHEN n.ncm_nbs IS NULL THEN '❌ NÃO ENCONTRADO'
    ELSE '✅ ENCONTRADO'
  END AS status_busca
FROM products p
LEFT JOIN ncm_tributacao_rtc n ON n.ncm_nbs = p.cod_ncm
WHERE p.cod_ncm IN (
  '31021010',
  '33012921', 
  '85437099',
  '38089429',
  '87082999',
  '21069090'
)
  AND p.cod_ncm IS NOT NULL
  AND p.cod_ncm != ''
GROUP BY p.cod_ncm, n.ncm_nbs
ORDER BY p.cod_ncm;

-- ============================================
-- 4. TESTE DE BUSCA EXATA: Simular a query do repositório
-- ============================================
SELECT 
  'TESTE BUSCA' AS tipo,
  ncm_teste,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM ncm_tributacao_rtc 
      WHERE ncm_nbs = ncm_teste
    ) THEN '✅ ENCONTRADO'
    ELSE '❌ NÃO ENCONTRADO'
  END AS resultado
FROM (
  SELECT unnest(ARRAY[
    '31021010',
    '33012921', 
    '85437099',
    '38089429',
    '87082999',
    '21069090'
  ]) AS ncm_teste
) AS testes;

-- ============================================
-- 5. DETALHAMENTO: Ver exatamente como os NCMs estão armazenados
-- ============================================
SELECT 
  'PRODUCTS' AS origem,
  cod_ncm AS ncm,
  '[' || cod_ncm || ']' AS ncm_com_brackets,
  LENGTH(cod_ncm) AS len,
  encode(cod_ncm::bytea, 'hex') AS hex_representation,
  COUNT(*) AS qtd
FROM products
WHERE cod_ncm IN (
  '31021010',
  '33012921', 
  '85437099',
  '38089429',
  '87082999',
  '21069090'
)
  AND cod_ncm IS NOT NULL
GROUP BY cod_ncm

UNION ALL

SELECT 
  'NCM_TRIBUTACAO_RTC' AS origem,
  ncm_nbs AS ncm,
  '[' || ncm_nbs || ']' AS ncm_com_brackets,
  LENGTH(ncm_nbs) AS len,
  encode(ncm_nbs::bytea, 'hex') AS hex_representation,
  COUNT(*) AS qtd
FROM ncm_tributacao_rtc
WHERE ncm_nbs IN (
  '31021010',
  '33012921', 
  '85437099',
  '38089429',
  '87082999',
  '21069090'
)
GROUP BY ncm_nbs

ORDER BY ncm, origem;

-- ============================================
-- 6. VERIFICAR SE HÁ DIFERENÇAS DE CASE OU ESPAÇOS
-- ============================================
SELECT 
  p.cod_ncm AS ncm_produto,
  n.ncm_nbs AS ncm_tributacao,
  p.cod_ncm = n.ncm_nbs AS match_exato,
  TRIM(p.cod_ncm) = TRIM(n.ncm_nbs) AS match_apos_trim,
  UPPER(p.cod_ncm) = UPPER(n.ncm_nbs) AS match_case_insensitive,
  LENGTH(p.cod_ncm) AS len_produto,
  LENGTH(n.ncm_nbs) AS len_tributacao
FROM products p
INNER JOIN ncm_tributacao_rtc n ON TRIM(p.cod_ncm) = TRIM(n.ncm_nbs)
WHERE p.cod_ncm IN (
  '31021010',
  '33012921', 
  '85437099',
  '38089429',
  '87082999',
  '21069090'
)
  AND p.cod_ncm IS NOT NULL
  AND p.cod_ncm != ''
LIMIT 20;

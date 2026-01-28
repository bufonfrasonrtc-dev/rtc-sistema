-- ============================================================
-- PROJETO BUFON & FRASSON - RTC
-- Script 00: Limpar Schema PUBLIC (Tabelas Antigas)
-- ============================================================
-- Descrição: Remove todas as tabelas do schema public que foram
--            importadas do dump do Aurora, mantendo apenas estruturas
--            necessárias do sistema PostgreSQL
-- Schema: public
-- ============================================================
-- ATENÇÃO: Este script remove TODAS as tabelas do schema public!
--          Use apenas se quiser migrar completamente para PROJETOBEF
-- ============================================================

-- Listar todas as tabelas do schema public (exceto tabelas do sistema)
SELECT 
    'DROP TABLE IF EXISTS public."' || table_name || '" CASCADE;' as drop_command
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE'
  AND table_name NOT IN (
    -- Tabelas do sistema PostgreSQL que não devem ser removidas
    'spatial_ref_sys'  -- Se usar PostGIS
  )
ORDER BY table_name;

-- Executar os DROPs (descomente após revisar a lista acima)
-- As tabelas que serão removidas são:
-- - companies
-- - products
-- - suppliers
-- - users
-- - user_companies
-- - ncm_tributacao_rtc
-- - api_configurations
-- - company_descricao_reduzida_preferences
-- - validation_runs
-- E qualquer outra tabela criada no schema public

-- IMPORTANTE: Este script apenas LISTA os comandos DROP
-- Para executar, use o script Python 14_limpar_schema_public.py
-- que tem confirmações de segurança

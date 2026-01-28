-- ============================================================
-- PROJETO BUFON & FRASSON - RTC
-- Script 01: Criar Schema PROJETOBEF
-- ============================================================
-- Descrição: Cria o schema PROJETOBEF onde todas as tabelas
--            serão criadas do zero, sem problemas de dump do Aurora
-- ============================================================

-- Criar schema se não existir
CREATE SCHEMA IF NOT EXISTS PROJETOBEF;

-- Comentar o schema
COMMENT ON SCHEMA PROJETOBEF IS 'Schema principal do Projeto BUFON & FRASSON RTC - Tabelas criadas do zero';

-- Definir search_path para o schema (opcional, para facilitar queries)
-- ALTER DATABASE postgres SET search_path TO PROJETOBEF, public;

-- Verificar se foi criado
SELECT 
    schema_name,
    schema_owner
FROM information_schema.schemata
WHERE schema_name = 'PROJETOBEF';

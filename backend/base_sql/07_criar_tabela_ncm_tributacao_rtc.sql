-- ============================================================
-- PROJETO BUFON & FRASSON - RTC
-- Script 07: Criar Tabela NCM_TRIBUTACAO_RTC
-- ============================================================
-- Descrição: Tabela de tributação NCM para RTC
-- Schema: PROJETOBEF
-- ============================================================

-- Dropar tabela se existir (para garantir criação do zero)
DROP TABLE IF EXISTS PROJETOBEF.ncm_tributacao_rtc CASCADE;

-- Criar tabela ncm_tributacao_rtc
CREATE TABLE PROJETOBEF.ncm_tributacao_rtc (
    id VARCHAR(255) PRIMARY KEY,
    ncm_nbs VARCHAR(20) NOT NULL,
    cst VARCHAR(10),
    "cclass_trib" VARCHAR(20),
    "descricao_reduzida" TEXT,
    "reducao_ibs" NUMERIC(5,2),
    "reducao_cbs" NUMERIC(5,2),
    anexo VARCHAR(10),
    tipo VARCHAR(10),
    legislacao TEXT,
    hiperlink TEXT,
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Comentários
COMMENT ON TABLE PROJETOBEF.ncm_tributacao_rtc IS 'Tabela de classificação tributária NCM para Reforma Tributária';
COMMENT ON COLUMN PROJETOBEF.ncm_tributacao_rtc.id IS 'Identificador único do registro';
COMMENT ON COLUMN PROJETOBEF.ncm_tributacao_rtc.ncm_nbs IS 'Código NCM/NBS';
COMMENT ON COLUMN PROJETOBEF.ncm_tributacao_rtc.cst IS 'Código de Situação Tributária';
COMMENT ON COLUMN PROJETOBEF.ncm_tributacao_rtc."reducao_ibs" IS 'Percentual de redução do IBS';
COMMENT ON COLUMN PROJETOBEF.ncm_tributacao_rtc."reducao_cbs" IS 'Percentual de redução do CBS';

-- Verificar criação
SELECT 
    table_name,
    table_schema
FROM information_schema.tables
WHERE table_schema = 'PROJETOBEF' 
  AND table_name = 'ncm_tributacao_rtc';

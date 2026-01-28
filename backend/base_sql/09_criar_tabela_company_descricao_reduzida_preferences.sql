-- ============================================================
-- PROJETO BUFON & FRASSON - RTC
-- Script 09: Criar Tabela COMPANY_DESCRICAO_REDUZIDA_PREFERENCES
-- ============================================================
-- Descrição: Tabela de preferências de descrição reduzida por empresa
-- Schema: PROJETOBEF
-- ============================================================

-- Dropar tabela se existir (para garantir criação do zero)
DROP TABLE IF EXISTS PROJETOBEF.company_descricao_reduzida_preferences CASCADE;

-- Criar tabela company_descricao_reduzida_preferences
CREATE TABLE PROJETOBEF.company_descricao_reduzida_preferences (
    id VARCHAR(255) PRIMARY KEY,
    "companyId" VARCHAR(255) NOT NULL,
    descricao_reduzida TEXT NOT NULL,
    "isAllowed" BOOLEAN DEFAULT TRUE,
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_company_prefs_company FOREIGN KEY ("companyId") 
        REFERENCES PROJETOBEF.companies(id) ON DELETE CASCADE,
    CONSTRAINT uq_company_descricao UNIQUE ("companyId", descricao_reduzida)
);

-- Comentários
COMMENT ON TABLE PROJETOBEF.company_descricao_reduzida_preferences IS 'Tabela de preferências de descrição reduzida permitidas por empresa';
COMMENT ON COLUMN PROJETOBEF.company_descricao_reduzida_preferences.id IS 'Identificador único da preferência';
COMMENT ON COLUMN PROJETOBEF.company_descricao_reduzida_preferences."companyId" IS 'ID da empresa';
COMMENT ON COLUMN PROJETOBEF.company_descricao_reduzida_preferences.descricao_reduzida IS 'Descrição reduzida permitida';
COMMENT ON COLUMN PROJETOBEF.company_descricao_reduzida_preferences."isAllowed" IS 'Indica se a descrição é permitida';

-- Verificar criação
SELECT 
    table_name,
    table_schema
FROM information_schema.tables
WHERE table_schema = 'PROJETOBEF' 
  AND table_name = 'company_descricao_reduzida_preferences';

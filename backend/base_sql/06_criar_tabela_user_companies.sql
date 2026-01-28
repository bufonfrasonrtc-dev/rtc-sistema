-- ============================================================
-- PROJETO BUFON & FRASSON - RTC
-- Script 06: Criar Tabela USER_COMPANIES
-- ============================================================
-- Descrição: Tabela de relacionamento entre usuários e empresas
-- Schema: PROJETOBEF
-- ============================================================

-- Dropar tabela se existir (para garantir criação do zero)
DROP TABLE IF EXISTS PROJETOBEF.user_companies CASCADE;

-- Criar tabela user_companies
CREATE TABLE PROJETOBEF.user_companies (
    id VARCHAR(255) PRIMARY KEY,
    "userId" VARCHAR(255) NOT NULL,
    "companyId" VARCHAR(255) NOT NULL,
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_user_companies_user FOREIGN KEY ("userId") 
        REFERENCES PROJETOBEF.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_user_companies_company FOREIGN KEY ("companyId") 
        REFERENCES PROJETOBEF.companies(id) ON DELETE CASCADE,
    CONSTRAINT uq_user_company UNIQUE ("userId", "companyId")
);

-- Comentários
COMMENT ON TABLE PROJETOBEF.user_companies IS 'Tabela de relacionamento N:N entre usuários e empresas';
COMMENT ON COLUMN PROJETOBEF.user_companies.id IS 'Identificador único do relacionamento';
COMMENT ON COLUMN PROJETOBEF.user_companies."userId" IS 'ID do usuário';
COMMENT ON COLUMN PROJETOBEF.user_companies."companyId" IS 'ID da empresa';

-- Verificar criação
SELECT 
    table_name,
    table_schema
FROM information_schema.tables
WHERE table_schema = 'PROJETOBEF' 
  AND table_name = 'user_companies';

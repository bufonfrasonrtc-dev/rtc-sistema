-- ============================================================
-- PROJETO BUFON & FRASSON - RTC
-- Script 03: Criar Tabela COMPANIES
-- ============================================================
-- Descrição: Tabela de empresas cadastradas
-- Schema: PROJETOBEF
-- ============================================================

-- Dropar tabela se existir (para garantir criação do zero)
DROP TABLE IF EXISTS PROJETOBEF.companies CASCADE;

-- Criar tabela companies
CREATE TABLE PROJETOBEF.companies (
    id VARCHAR(255) PRIMARY KEY,
    cnpj VARCHAR(20) NOT NULL,
    "nomeEmpresa" VARCHAR(255),
    endereco JSONB,
    "regimeTributario" VARCHAR(50),
    "atividadePrincipal" TEXT,
    "cnaePrincipal" VARCHAR(10),
    "cnaePrincipalDescricao" TEXT,
    "cnaeSecundarios" JSONB,
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Comentários
COMMENT ON TABLE PROJETOBEF.companies IS 'Tabela de empresas cadastradas no sistema';
COMMENT ON COLUMN PROJETOBEF.companies.id IS 'Identificador único da empresa';
COMMENT ON COLUMN PROJETOBEF.companies.cnpj IS 'CNPJ da empresa';
COMMENT ON COLUMN PROJETOBEF.companies."nomeEmpresa" IS 'Nome/Razão Social da empresa';
COMMENT ON COLUMN PROJETOBEF.companies.endereco IS 'Endereço completo em formato JSON';
COMMENT ON COLUMN PROJETOBEF.companies."regimeTributario" IS 'Regime tributário (Simples, Presumido, Real)';
COMMENT ON COLUMN PROJETOBEF.companies."atividadePrincipal" IS 'Atividade principal da empresa';
COMMENT ON COLUMN PROJETOBEF.companies."cnaePrincipal" IS 'CNAE principal da empresa';
COMMENT ON COLUMN PROJETOBEF.companies."cnaePrincipalDescricao" IS 'Descrição do CNAE principal';
COMMENT ON COLUMN PROJETOBEF.companies."cnaeSecundarios" IS 'CNAEs secundários em formato JSON';
COMMENT ON COLUMN PROJETOBEF.companies."createdAt" IS 'Data de criação do registro';
COMMENT ON COLUMN PROJETOBEF.companies."updatedAt" IS 'Data de última atualização';

-- Verificar criação
SELECT 
    table_name,
    table_schema
FROM information_schema.tables
WHERE table_schema = 'PROJETOBEF' 
  AND table_name = 'companies';

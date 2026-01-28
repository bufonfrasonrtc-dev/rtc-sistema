-- ============================================================
-- PROJETO BUFON & FRASSON - RTC
-- Script 05: Criar Tabela SUPPLIERS
-- ============================================================
-- Descrição: Tabela de fornecedores das empresas
-- Schema: PROJETOBEF
-- ============================================================

-- Dropar tabela se existir (para garantir criação do zero)
DROP TABLE IF EXISTS PROJETOBEF.suppliers CASCADE;

-- Criar tabela suppliers
CREATE TABLE PROJETOBEF.suppliers (
    id VARCHAR(255) PRIMARY KEY,
    "companyId" VARCHAR(255) NOT NULL,
    nome VARCHAR(255),
    cnpj VARCHAR(20),
    cpf VARCHAR(20),
    "optanteSimplesNacional" VARCHAR(10),
    "cnaePrincipal" VARCHAR(10),
    "cnaePrincipalDescricao" TEXT,
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_supplier_company FOREIGN KEY ("companyId") 
        REFERENCES PROJETOBEF.companies(id) ON DELETE CASCADE
);

-- Comentários
COMMENT ON TABLE PROJETOBEF.suppliers IS 'Tabela de fornecedores cadastrados por empresa';
COMMENT ON COLUMN PROJETOBEF.suppliers.id IS 'Identificador único do fornecedor';
COMMENT ON COLUMN PROJETOBEF.suppliers."companyId" IS 'ID da empresa proprietária do fornecedor';
COMMENT ON COLUMN PROJETOBEF.suppliers.nome IS 'Nome/Razão Social do fornecedor';
COMMENT ON COLUMN PROJETOBEF.suppliers.cnpj IS 'CNPJ do fornecedor (se pessoa jurídica)';
COMMENT ON COLUMN PROJETOBEF.suppliers.cpf IS 'CPF do fornecedor (se pessoa física)';

-- Verificar criação
SELECT 
    table_name,
    table_schema
FROM information_schema.tables
WHERE table_schema = 'PROJETOBEF' 
  AND table_name = 'suppliers';

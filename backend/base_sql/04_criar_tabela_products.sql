-- ============================================================
-- PROJETO BUFON & FRASSON - RTC
-- Script 04: Criar Tabela PRODUCTS
-- ============================================================
-- Descrição: Tabela de produtos das empresas
-- Schema: PROJETOBEF
-- ============================================================

-- Dropar tabela se existir (para garantir criação do zero)
DROP TABLE IF EXISTS PROJETOBEF.products CASCADE;

-- Criar tabela products
CREATE TABLE PROJETOBEF.products (
    id VARCHAR(255) PRIMARY KEY,
    "companyId" VARCHAR(255) NOT NULL,
    "cod_item" VARCHAR(50),
    "descr_item" VARCHAR(255),
    "unid_inv" VARCHAR(10),
    "cod_ncm" VARCHAR(20),
    "aliq_icms" NUMERIC(5,2),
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
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_product_company FOREIGN KEY ("companyId") 
        REFERENCES PROJETOBEF.companies(id) ON DELETE CASCADE
);

-- Comentários
COMMENT ON TABLE PROJETOBEF.products IS 'Tabela de produtos cadastrados por empresa';
COMMENT ON COLUMN PROJETOBEF.products.id IS 'Identificador único do produto';
COMMENT ON COLUMN PROJETOBEF.products."companyId" IS 'ID da empresa proprietária do produto';
COMMENT ON COLUMN PROJETOBEF.products."cod_ncm" IS 'Código NCM do produto';
COMMENT ON COLUMN PROJETOBEF.products.cst IS 'Código de Situação Tributária';
COMMENT ON COLUMN PROJETOBEF.products."cclass_trib" IS 'Classificação tributária';

-- Verificar criação
SELECT 
    table_name,
    table_schema
FROM information_schema.tables
WHERE table_schema = 'PROJETOBEF' 
  AND table_name = 'products';

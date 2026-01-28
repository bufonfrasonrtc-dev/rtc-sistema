-- ============================================================
-- PROJETO BUFON & FRASSON - RTC
-- Script 08: Criar Tabela API_CONFIGURATIONS
-- ============================================================
-- Descrição: Tabela de configurações de APIs externas
-- Schema: PROJETOBEF
-- ============================================================

-- Dropar tabela se existir (para garantir criação do zero)
DROP TABLE IF EXISTS PROJETOBEF.api_configurations CASCADE;

-- Criar tabela api_configurations
CREATE TABLE PROJETOBEF.api_configurations (
    id VARCHAR(255) PRIMARY KEY,
    "apiType" VARCHAR(50) UNIQUE NOT NULL,
    "apiName" VARCHAR(255) NOT NULL,
    "consumerKey" VARCHAR(500),
    "consumerSecret" VARCHAR(500),
    endpoint VARCHAR(500),
    environment VARCHAR(50) DEFAULT 'homologacao',
    "isActive" BOOLEAN DEFAULT FALSE,
    description TEXT,
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Comentários
COMMENT ON TABLE PROJETOBEF.api_configurations IS 'Tabela de configurações de APIs externas (ReceitaWS, etc)';
COMMENT ON COLUMN PROJETOBEF.api_configurations.id IS 'Identificador único da configuração';
COMMENT ON COLUMN PROJETOBEF.api_configurations."apiType" IS 'Tipo da API (receitaws, etc)';
COMMENT ON COLUMN PROJETOBEF.api_configurations."isActive" IS 'Indica se a configuração está ativa';

-- Verificar criação
SELECT 
    table_name,
    table_schema
FROM information_schema.tables
WHERE table_schema = 'PROJETOBEF' 
  AND table_name = 'api_configurations';

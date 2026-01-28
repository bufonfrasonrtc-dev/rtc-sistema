-- ============================================================
-- PROJETO BUFON & FRASSON - RTC
-- Script 10: Criar Tabela VALIDATION_RUNS
-- ============================================================
-- Descrição: Tabela de execuções de validação de NCM
-- Schema: PROJETOBEF
-- ============================================================

-- Dropar tabela se existir (para garantir criação do zero)
DROP TABLE IF EXISTS PROJETOBEF.validation_runs CASCADE;

-- Criar tabela validation_runs
CREATE TABLE PROJETOBEF.validation_runs (
    id VARCHAR(255) PRIMARY KEY,
    "userId" VARCHAR(255) NOT NULL,
    "companyId" VARCHAR(255) NOT NULL,
    ncm_nbs TEXT NOT NULL,
    "status_validacao" TEXT NOT NULL,
    "resultado_final" JSONB,
    "trilha_decisao" JSONB,
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_validation_runs_user FOREIGN KEY ("userId") 
        REFERENCES PROJETOBEF.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_validation_runs_company FOREIGN KEY ("companyId") 
        REFERENCES PROJETOBEF.companies(id) ON DELETE CASCADE
);

-- Comentários
COMMENT ON TABLE PROJETOBEF.validation_runs IS 'Tabela de histórico de validações de NCM realizadas';
COMMENT ON COLUMN PROJETOBEF.validation_runs.id IS 'Identificador único da execução';
COMMENT ON COLUMN PROJETOBEF.validation_runs."userId" IS 'ID do usuário que executou a validação';
COMMENT ON COLUMN PROJETOBEF.validation_runs."companyId" IS 'ID da empresa relacionada';
COMMENT ON COLUMN PROJETOBEF.validation_runs.ncm_nbs IS 'Código NCM/NBS validado';
COMMENT ON COLUMN PROJETOBEF.validation_runs."status_validacao" IS 'Status da validação (aprovado, rejeitado, etc)';
COMMENT ON COLUMN PROJETOBEF.validation_runs."resultado_final" IS 'Resultado final em formato JSON';
COMMENT ON COLUMN PROJETOBEF.validation_runs."trilha_decisao" IS 'Trilha de decisão do processo em formato JSON';

-- Verificar criação
SELECT 
    table_name,
    table_schema
FROM information_schema.tables
WHERE table_schema = 'PROJETOBEF' 
  AND table_name = 'validation_runs';

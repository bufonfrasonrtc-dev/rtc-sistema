-- ============================================================
-- PROJETO BUFON & FRASSON - RTC
-- Script 11: Criar Índices
-- ============================================================
-- Descrição: Cria todos os índices necessários para otimização
-- Schema: PROJETOBEF
-- ============================================================

-- ========== ÍNDICES DA TABELA USERS ==========
CREATE INDEX IF NOT EXISTS idx_users_email ON PROJETOBEF.users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON PROJETOBEF.users(role);
CREATE INDEX IF NOT EXISTS idx_users_active ON PROJETOBEF.users(active);
CREATE INDEX IF NOT EXISTS idx_users_createdAt ON PROJETOBEF.users("createdAt" DESC);

-- ========== ÍNDICES DA TABELA COMPANIES ==========
CREATE INDEX IF NOT EXISTS idx_companies_cnpj ON PROJETOBEF.companies(cnpj);
CREATE INDEX IF NOT EXISTS idx_companies_nome_empresa ON PROJETOBEF.companies("nomeEmpresa");
CREATE INDEX IF NOT EXISTS idx_companies_createdAt ON PROJETOBEF.companies("createdAt" DESC);

-- ========== ÍNDICES DA TABELA PRODUCTS ==========
CREATE INDEX IF NOT EXISTS idx_products_company ON PROJETOBEF.products("companyId");
CREATE INDEX IF NOT EXISTS idx_products_cod_item ON PROJETOBEF.products("cod_item");
CREATE INDEX IF NOT EXISTS idx_products_cod_ncm ON PROJETOBEF.products("cod_ncm");
CREATE INDEX IF NOT EXISTS idx_products_validation ON PROJETOBEF.products("companyId", "cod_ncm") 
    WHERE "cod_ncm" IS NOT NULL AND "cod_ncm" != '' AND (cst IS NULL OR "cclass_trib" IS NULL);

-- ========== ÍNDICES DA TABELA SUPPLIERS ==========
CREATE INDEX IF NOT EXISTS idx_suppliers_company ON PROJETOBEF.suppliers("companyId");
CREATE INDEX IF NOT EXISTS idx_suppliers_nome ON PROJETOBEF.suppliers(nome);
CREATE INDEX IF NOT EXISTS idx_suppliers_cnpj ON PROJETOBEF.suppliers(cnpj);

-- ========== ÍNDICES DA TABELA USER_COMPANIES ==========
CREATE INDEX IF NOT EXISTS idx_user_companies_user ON PROJETOBEF.user_companies("userId");
CREATE INDEX IF NOT EXISTS idx_user_companies_company ON PROJETOBEF.user_companies("companyId");

-- ========== ÍNDICES DA TABELA NCM_TRIBUTACAO_RTC ==========
CREATE INDEX IF NOT EXISTS idx_ncm_tributacao_ncm ON PROJETOBEF.ncm_tributacao_rtc(ncm_nbs);
CREATE INDEX IF NOT EXISTS idx_ncm_tributacao_cst ON PROJETOBEF.ncm_tributacao_rtc(cst);
CREATE INDEX IF NOT EXISTS idx_ncm_tributacao_cclass ON PROJETOBEF.ncm_tributacao_rtc("cclass_trib");
CREATE INDEX IF NOT EXISTS idx_ncm_tributacao_tipo ON PROJETOBEF.ncm_tributacao_rtc(tipo);

-- ========== ÍNDICES DA TABELA API_CONFIGURATIONS ==========
CREATE INDEX IF NOT EXISTS idx_api_configurations_type ON PROJETOBEF.api_configurations("apiType");
CREATE INDEX IF NOT EXISTS idx_api_configurations_active ON PROJETOBEF.api_configurations("isActive");

-- ========== ÍNDICES DA TABELA COMPANY_DESCRICAO_REDUZIDA_PREFERENCES ==========
CREATE INDEX IF NOT EXISTS idx_company_prefs_company ON PROJETOBEF.company_descricao_reduzida_preferences("companyId");
CREATE INDEX IF NOT EXISTS idx_company_prefs_descricao ON PROJETOBEF.company_descricao_reduzida_preferences(descricao_reduzida);
CREATE INDEX IF NOT EXISTS idx_company_prefs_allowed ON PROJETOBEF.company_descricao_reduzida_preferences("isAllowed");

-- ========== ÍNDICES DA TABELA VALIDATION_RUNS ==========
CREATE INDEX IF NOT EXISTS idx_validation_runs_user ON PROJETOBEF.validation_runs("userId");
CREATE INDEX IF NOT EXISTS idx_validation_runs_company ON PROJETOBEF.validation_runs("companyId");
CREATE INDEX IF NOT EXISTS idx_validation_runs_ncm ON PROJETOBEF.validation_runs(ncm_nbs);
CREATE INDEX IF NOT EXISTS idx_validation_runs_status ON PROJETOBEF.validation_runs("status_validacao");
CREATE INDEX IF NOT EXISTS idx_validation_runs_created ON PROJETOBEF.validation_runs("createdAt" DESC);

-- Verificar índices criados
SELECT 
    schemaname,
    tablename,
    indexname
FROM pg_indexes
WHERE schemaname = 'PROJETOBEF'
ORDER BY tablename, indexname;

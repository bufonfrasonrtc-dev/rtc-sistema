-- ============================================================
-- PROJETO BUFON & FRASSON - RTC
-- Script 02: Criar Tabela USERS
-- ============================================================
-- Descrição: Tabela de usuários do sistema
-- Schema: PROJETOBEF
-- ============================================================

-- Dropar tabela se existir (para garantir criação do zero)
DROP TABLE IF EXISTS PROJETOBEF.users CASCADE;

-- Criar tabela users
CREATE TABLE PROJETOBEF.users (
    id VARCHAR(255) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'user',
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "lastLogin" TIMESTAMP,
    active BOOLEAN DEFAULT TRUE
);

-- Comentários nas colunas
COMMENT ON TABLE PROJETOBEF.users IS 'Tabela de usuários do sistema';
COMMENT ON COLUMN PROJETOBEF.users.id IS 'Identificador único do usuário';
COMMENT ON COLUMN PROJETOBEF.users.email IS 'Email do usuário (único)';
COMMENT ON COLUMN PROJETOBEF.users.password IS 'Senha criptografada (bcrypt)';
COMMENT ON COLUMN PROJETOBEF.users.name IS 'Nome completo do usuário';
COMMENT ON COLUMN PROJETOBEF.users.role IS 'Perfil do usuário: admin ou user';
COMMENT ON COLUMN PROJETOBEF.users.active IS 'Status ativo/inativo do usuário';

-- Verificar criação
SELECT 
    table_name,
    table_schema
FROM information_schema.tables
WHERE table_schema = 'PROJETOBEF' 
  AND table_name = 'users';

# Base SQL - PROJETO BUFON & FRASSON RTC

Este diretório contém todos os scripts SQL e Python para criar e gerenciar o banco de dados do projeto no schema **PROJETOBEF**.

## 📋 Estrutura

Todos os arquivos estão numerados sequencialmente para garantir a ordem de execução:

### Scripts SQL

1. **01_criar_schema.sql** - Cria o schema PROJETOBEF
2. **02_criar_tabela_users.sql** - Cria tabela de usuários
3. **03_criar_tabela_companies.sql** - Cria tabela de empresas
4. **04_criar_tabela_products.sql** - Cria tabela de produtos
5. **05_criar_tabela_suppliers.sql** - Cria tabela de fornecedores
6. **06_criar_tabela_user_companies.sql** - Cria tabela de relacionamento usuário-empresa
7. **07_criar_tabela_ncm_tributacao_rtc.sql** - Cria tabela de tributação NCM
8. **08_criar_tabela_api_configurations.sql** - Cria tabela de configurações de API
9. **09_criar_tabela_company_descricao_reduzida_preferences.sql** - Cria tabela de preferências
10. **10_criar_tabela_validation_runs.sql** - Cria tabela de validações
11. **11_criar_indices.sql** - Cria todos os índices de otimização

### Scripts Python

- **00_limpar_schema_projetobef.py** - Remove todas as tabelas do schema PROJETOBEF (use com cuidado!)
- **01_Limpar_Banco.py** - Limpa dados do schema public (mantém usuário master)
- **12_executar_tudo.py** - Executa todos os scripts SQL sequencialmente
- **14_limpar_schema_public.py** - Remove todas as tabelas do schema public (tabelas antigas do dump do Aurora)
- **XY_Console_Acao_Banco.py** - 🎯 **CONSOLE PRINCIPAL** - Interface gráfica com menu interativo, barra de progresso e todas as funcionalidades

## 🚀 Como Usar

### ⭐ Opção 1: Console Interativo com Interface Gráfica (RECOMENDADO)

```bash
cd backend/base_sql
python XY_Console_Acao_Banco.py
```

Este é o **console principal** com interface gráfica moderna que oferece:
- ✅ **1. Criar Schema e Tabelas** - Cria schema PROJETOBEF e todas as tabelas (com barra de progresso)
- 🗑️ **2. Limpar Schema PROJETOBEF** - Remove todas as tabelas do PROJETOBEF (com confirmação dupla)
- 📊 **3. Verificar Status** - Verifica status do banco, conexão AWS e tabelas
- 🔧 **4. Script Individual** - Executa scripts SQL individuais
- 🧹 **5. Limpar Schema Public** - Remove tabelas antigas do schema public (dump do Aurora)
- Interface gráfica moderna com cores, barra de progresso e logs em tempo real

### Opção 2: Executar tudo de uma vez (Script simples)

```bash
cd backend/base_sql
python 12_executar_tudo.py
```

Este script:
- Conecta ao banco de dados usando as credenciais do `backend/.env`
- Executa todos os scripts SQL na ordem correta
- Mostra progresso e resultados
- Verifica se as tabelas foram criadas

### Opção 2: Executar scripts individualmente

Você pode executar cada script SQL manualmente usando `psql` ou qualquer cliente PostgreSQL:

```bash
psql -h SEU_HOST -U SEU_USUARIO -d postgres -f 01_criar_schema.sql
```

## 📊 Tabelas Criadas

O schema **PROJETOBEF** conterá as seguintes tabelas:

1. **users** - Usuários do sistema
2. **companies** - Empresas cadastradas
3. **products** - Produtos das empresas
4. **suppliers** - Fornecedores das empresas
5. **user_companies** - Relacionamento N:N entre usuários e empresas
6. **ncm_tributacao_rtc** - Classificação tributária NCM
7. **api_configurations** - Configurações de APIs externas
8. **company_descricao_reduzida_preferences** - Preferências de descrição reduzida
9. **validation_runs** - Histórico de validações de NCM

## ⚙️ Configuração

Certifique-se de que o arquivo `backend/.env` está configurado com:

```env
DB_HOST=seu-host.rds.amazonaws.com
DB_PORT=5432
DB_NAME=postgres
DB_USER=seu_usuario
DB_PASSWORD=sua_senha

# OU use DATABASE_URL:
# DATABASE_URL=postgresql://usuario:senha@host:5432/database
```

## 🔍 Verificação

Após executar os scripts, você pode verificar as tabelas criadas:

```sql
-- Listar todas as tabelas do schema PROJETOBEF
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'PROJETOBEF'
ORDER BY table_name;

-- Ver estrutura de uma tabela
\d PROJETOBEF.users

-- Ver índices criados
SELECT tablename, indexname
FROM pg_indexes
WHERE schemaname = 'PROJETOBEF'
ORDER BY tablename, indexname;
```

## ⚠️ Importante

- **NÃO** execute os scripts em produção sem backup
- Os scripts usam `CREATE TABLE IF NOT EXISTS`, então são idempotentes
- O schema **PROJETOBEF** é isolado do schema `public`
- Todas as tabelas são criadas do zero, sem problemas de dump do Aurora

## 🔄 Migração de Dados

Se você precisar migrar dados do schema `public` para `PROJETOBEF`, crie um script adicional (ex: `13_migrar_dados.py`) seguindo a mesma numeração.

## 📝 Notas

- Todos os scripts SQL incluem comentários explicativos
- Os índices são criados separadamente para facilitar manutenção
- As foreign keys garantem integridade referencial
- Os timestamps usam `CURRENT_TIMESTAMP` como padrão

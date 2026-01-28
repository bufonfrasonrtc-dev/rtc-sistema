# 🔑 API Participantes - Consulta Simples Nacional

## 📋 Visão Geral

Este módulo integra a **API SERPRO** para consultar se os CNPJs dos fornecedores cadastrados são optantes pelo **Simples Nacional**.

### Objetivo Principal

**Verificar se um CNPJ consultado no banco de FORNECEDORES é optante pelo SIMPLES NACIONAL: SIM ou NÃO**

---

## 🏗️ Arquitetura

### API SERPRO

- **Endpoint Fixo**: `https://gateway.apiserpro.serpro.gov.br`
- **Credenciais**: Variáveis (atualmente usando cadastro COMPLIANCE)
- **Endpoint de Consulta**: `/consulta-cnpj-df/v2/empresa/{cnpj}`
- **Endpoint de Token**: `/token`

### Estrutura de Dados

#### Tabela `suppliers` (Fornecedores)

A tabela `suppliers` foi estendida com a coluna:

```sql
"optanteSimplesNacional" VARCHAR(10)
```

**Valores possíveis:**
- `'SIM'` - É optante pelo Simples Nacional
- `'NÃO'` - Não é optante pelo Simples Nacional
- `NULL` - Ainda não foi consultado
- `'ERRO'` - Erro na consulta

#### Tabela `api_configurations`

Armazena as configurações da API SERPRO:

```sql
CREATE TABLE api_configurations (
  id VARCHAR(255) PRIMARY KEY,
  "apiType" VARCHAR(50) NOT NULL UNIQUE,  -- 'SERPRO'
  "apiName" VARCHAR(255) NOT NULL,
  "consumerKey" VARCHAR(500),
  "consumerSecret" VARCHAR(500),
  "endpoint" VARCHAR(500),                -- Fixo: https://gateway.apiserpro.serpro.gov.br
  "environment" VARCHAR(50),              -- 'homologacao' ou 'producao'
  "isActive" BOOLEAN DEFAULT false,
  "description" TEXT,
  "createdAt" TIMESTAMP,
  "updatedAt" TIMESTAMP
)
```

---

## 🔧 Configuração

### Credenciais Padrão (Homologação)

As credenciais COMPLIANCE são configuradas automaticamente:

- **API Type**: `SERPRO`
- **Consumer Key**: `Vea0wuX2Vf5v6ySUCVyDG1esSIUa`
- **Consumer Secret**: `kSxpqieK1G0YTsUwupPJ4D8Cfhka`
- **Endpoint**: `https://gateway.apiserpro.serpro.gov.br`
- **Ambiente**: `homologacao`

### Gerenciamento de Credenciais

As credenciais podem ser gerenciadas através da interface de **Monitoramento Banco** → **Configuração de API**:

1. Acesse o menu **Monitoramento Banco**
2. Clique na aba **🔑 Configuração de API**
3. Edite a configuração SERPRO ativa
4. Altere as credenciais conforme necessário
5. Salve as alterações

**Importante**: Apenas uma configuração SERPRO pode estar ativa por vez.

---

## 📡 Endpoints da API

### 1. Consultar Simples Nacional (Fornecedor Individual)

**POST** `/api/suppliers/:supplierId/consultar-simples-nacional`

Consulta o Simples Nacional de um fornecedor específico e atualiza o banco.

**Resposta:**
```json
{
  "success": true,
  "supplierId": "supplier-123",
  "cnpj": "11222333000181",
  "optanteSimplesNacional": "SIM",
  "dados": {
    "cnpj": "11222333000181",
    "razaoSocial": "EMPRESA EXEMPLO LTDA",
    "nomeFantasia": "EXEMPLO",
    "situacao": "2",
    "dataConsulta": "2025-01-15T10:30:00.000Z"
  }
}
```

### 2. Consultar Simples Nacional em Lote

**POST** `/api/suppliers/consultar-simples-nacional-lote`

Consulta o Simples Nacional de todos os fornecedores de uma empresa.

**Request:**
```json
{
  "companyId": "company-123"
}
```

**Resposta:**
```json
{
  "success": true,
  "total": 10,
  "processados": 8,
  "atualizados": 8,
  "erros": 2,
  "resultados": [
    {
      "cnpj": "11222333000181",
      "nome": "FORNECEDOR EXEMPLO",
      "optanteSimplesNacional": "SIM",
      "erro": null
    },
    {
      "cnpj": "99888777000199",
      "nome": "OUTRO FORNECEDOR",
      "optanteSimplesNacional": "NÃO",
      "erro": null
    }
  ]
}
```

---

## 🔄 Fluxo de Funcionamento

### Consulta Individual

1. Usuário solicita consulta de um fornecedor
2. Sistema busca configuração SERPRO ativa
3. Obtém token de acesso usando credenciais
4. Consulta CNPJ na API SERPRO
5. Extrai campo `informacoesAdicionais.optanteSimples`
6. Atualiza coluna `optanteSimplesNacional` no banco
7. Retorna resultado

### Consulta em Lote

1. Usuário solicita consulta em lote de uma empresa
2. Sistema busca todos os fornecedores com CNPJ
3. Para cada CNPJ:
   - Obtém token (reutiliza se ainda válido)
   - Consulta API SERPRO
   - Aguarda 2-3 segundos (rate limiting)
   - Atualiza banco
4. Retorna resumo com estatísticas

---

## ⚙️ Serviço Backend

### Arquivo: `backend/services/serproService.js`

#### Funções Principais

- **`obterTokenSERPRO(consumerKey, consumerSecret)`**
  - Obtém token de acesso OAuth2 da API SERPRO

- **`consultarSimplesNacional(cnpj, accessToken)`**
  - Consulta um CNPJ e retorna se é optante pelo Simples Nacional
  - Retorna: `{ optanteSimplesNacional: 'SIM'|'NÃO'|'ERRO', dados?: {...} }`

- **`consultarSimplesNacionalEmLote(cnpjs, accessToken, onProgress)`**
  - Consulta múltiplos CNPJs com rate limiting
  - Callback de progresso opcional

---

## 📊 Estrutura de Resposta da API SERPRO

A API SERPRO retorna dados completos do CNPJ. O campo de Simples Nacional está em:

```json
{
  "nomeEmpresarial": "EMPRESA EXEMPLO LTDA",
  "nomeFantasia": "EXEMPLO",
  "situacaoCadastral": {
    "codigo": "2",
    "data": "2020-01-01"
  },
  "informacoesAdicionais": {
    "optanteSimples": "SIM",  // ← Campo que nos interessa
    "listaPeriodoSimples": [...]
  }
}
```

---

## 🚨 Tratamento de Erros

### Erros Comuns

1. **Token Expirado (401)**
   - Sistema tenta renovar automaticamente
   - Se falhar, retorna erro

2. **Rate Limit (429)**
   - Sistema aguarda antes de tentar novamente
   - Em lote, implementa delay entre consultas

3. **CNPJ Não Encontrado (404)**
   - Retorna `optanteSimplesNacional: 'ERRO'`
   - Não atualiza banco

4. **Timeout (30s)**
   - Retorna `optanteSimplesNacional: 'ERRO'`
   - Loga erro para análise

---

## 🔒 Segurança

- Credenciais armazenadas criptografadas no banco
- Tokens não são armazenados (obtidos sob demanda)
- Rate limiting implementado (2-3s entre consultas)
- Acesso restrito a usuários autenticados
- Validação de permissões por empresa

---

## 📝 Notas Importantes

1. **API SERPRO é Fixa**: O endpoint não muda, apenas as credenciais
2. **Credenciais COMPLIANCE**: Cadastro atual na SERPRO (pode ser alterado)
3. **Ambiente Homologação**: Configuração padrão para testes
4. **Rate Limiting**: Respeitar limites da API (2-3s entre consultas)
5. **Coluna no Banco**: `optanteSimplesNacional` adicionada automaticamente

---

## 🗂️ Estrutura de Pastas

```
01_api_participantes/
├── DADOS BASE/                    # Documentação original
│   └── PROJETO GUANABARA...html  # Exemplo de uso da API
└── DADOS API PARTICIPANTES/       # Documentação desta integração
    └── README.md                  # Este arquivo
```

---

## 🔄 Próximos Passos

- [ ] Interface frontend para consulta em lote
- [ ] Dashboard com estatísticas de Simples Nacional
- [ ] Agendamento de consultas automáticas
- [ ] Cache de consultas (evitar consultas repetidas)
- [ ] Notificações quando status mudar

---

**Última atualização**: 2025-01-15  
**Versão**: 1.0.0

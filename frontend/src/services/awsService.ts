
import { Company } from '../types';
import { getStoredToken } from './authService';

import { API_URL } from '../config';

// Cache simples para evitar requisições repetidas em curto período
interface CacheEntry {
  data: any;
  timestamp: number;
}

const cache = new Map<string, CacheEntry>();
const CACHE_TTL = 5000; // 5 segundos - tempo de vida do cache

// Limpar cache antigo periodicamente
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of cache.entries()) {
    if (now - entry.timestamp > CACHE_TTL) {
      cache.delete(key);
    }
  }
}, 10000); // Limpar a cada 10 segundos

// Função auxiliar para fazer requisições autenticadas com retry
// Timeout reduzido de 45s para 15s para melhor responsividade
export const fetchWithAuth = async (url: string, options: RequestInit = {}, retries = 2, timeoutMs = 15000, useCache = false): Promise<Response> => {
  const token = getStoredToken();
  
  if (!token) {
    throw new Error('Token não fornecido. Faça login novamente.');
  }
  
  // Verificar cache apenas para requisições GET sem body
  if (useCache && (!options.method || options.method === 'GET') && !options.body) {
    const cacheKey = `${url}:${token.substring(0, 10)}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      console.log(`fetchWithAuth: Usando cache para ${url}`);
      // Retornar uma resposta simulada do cache
      return new Response(JSON.stringify(cached.data), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }
  
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
    ...options.headers,
  };

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      // Criar AbortController para timeout (customizável, padrão 15 segundos)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        console.warn(`fetchWithAuth: Timeout na tentativa ${attempt + 1}/${retries + 1} após ${timeoutMs}ms`);
        controller.abort();
      }, timeoutMs);

      console.log(`fetchWithAuth: Tentativa ${attempt + 1}/${retries + 1} para ${url}`);
      const startTime = Date.now();

      const response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const duration = Date.now() - startTime;
      console.log(`fetchWithAuth: Resposta recebida em ${duration}ms (status: ${response.status})`);

      // Verificar se a resposta foi bem-sucedida
      if (response.ok) {
        // Armazenar no cache se for GET e useCache estiver habilitado
        if (useCache && (!options.method || options.method === 'GET') && !options.body) {
          const cacheKey = `${url}:${token.substring(0, 10)}`;
          try {
            const clonedResponse = response.clone();
            const data = await clonedResponse.json();
            cache.set(cacheKey, {
              data,
              timestamp: Date.now()
            });
          } catch (e) {
            // Se não conseguir fazer parse do JSON, não cachear
          }
        }
        return response;
      }

      // Se não foi bem-sucedida, tratar erros
      // Se for 401, pode ser que o token expirou
      if (response.status === 401) {
        // Limpar token inválido
        if (typeof window !== 'undefined') {
          localStorage.removeItem('authToken');
          localStorage.removeItem('user');
        }
        throw new Error('Sessão expirada. Faça login novamente.');
      }

      // Se não foi bem-sucedida mas ainda temos tentativas, aguardar antes de tentar novamente
      if (attempt < retries) {
        const backoffDelay = Math.min(1000 * Math.pow(2, attempt), 5000);
        console.log(`fetchWithAuth: Resposta não OK (${response.status}), aguardando ${backoffDelay}ms antes de tentar novamente...`);
        await new Promise(resolve => setTimeout(resolve, backoffDelay));
        continue;
      }

      // Se chegou aqui, é a última tentativa e ainda não foi bem-sucedida
      // Tratar erro da resposta
      let error;
      try {
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          const text = await response.text();
          error = text ? JSON.parse(text) : { error: `Erro na requisição (${response.status})` };
        } else {
          const text = await response.text();
          error = { error: text || `Erro na requisição (${response.status}: ${response.statusText})` };
        }
      } catch {
        error = { error: `Erro na requisição (${response.status}: ${response.statusText})` };
      }
      throw new Error(error.error || `Erro na requisição (${response.status})`);
    } catch (fetchError: any) {
      if (fetchError.name === 'AbortError') {
        if (attempt < retries) {
          const backoffDelay = Math.min(1000 * Math.pow(2, attempt), 5000);
          console.warn(`fetchWithAuth: Timeout na tentativa ${attempt + 1}, tentando novamente em ${backoffDelay}ms...`);
          await new Promise(resolve => setTimeout(resolve, backoffDelay));
          continue;
        }
        throw new Error('Tempo de espera esgotado após múltiplas tentativas. A conexão com o banco de dados AWS pode estar muito lenta.');
      }
      
      // Se não for timeout e ainda temos tentativas, tentar novamente
      if (attempt < retries) {
        const backoffDelay = Math.min(1000 * Math.pow(2, attempt), 5000);
        console.warn(`fetchWithAuth: Erro na tentativa ${attempt + 1}: ${fetchError.message}, tentando novamente em ${backoffDelay}ms...`);
        await new Promise(resolve => setTimeout(resolve, backoffDelay));
        continue;
      }
      
      throw new Error(`Erro de conexão após ${retries + 1} tentativas: ${fetchError.message || 'Verifique se o servidor está rodando.'}`);
    }
  }

  throw new Error('Erro desconhecido ao fazer requisição');
};

/**
 * Salva uma empresa no DynamoDB via API backend
 */
export const saveCompany = async (company: Company): Promise<Company> => {
  const response = await fetchWithAuth(`${API_URL}/companies`, {
    method: 'POST',
    body: JSON.stringify(company),
  });

  return response.json();
};

/**
 * Busca todas as empresas do DynamoDB via API backend
 * Usa cache para evitar requisições repetidas em curto período
 */
export const getCompanies = async (): Promise<Company[]> => {
  const response = await fetchWithAuth(`${API_URL}/companies`, {}, 2, 15000, true);
  return response.json();
};

/**
 * Busca uma empresa por ID via API backend
 */
export const getCompanyById = async (id: string): Promise<Company | null> => {
  try {
    const response = await fetchWithAuth(`${API_URL}/companies/${id}`);
    return response.json();
  } catch (error: any) {
    if (error.message.includes('404') || error.message.includes('não encontrada')) {
      return null;
    }
    throw error;
  }
};

/**
 * Deleta uma empresa do DynamoDB via API backend
 */
export const deleteCompany = async (id: string): Promise<void> => {
  await fetchWithAuth(`${API_URL}/companies/${id}`, {
    method: 'DELETE',
  });
};

/**
 * Verifica status da configuração do banco de dados via API backend
 */
export const getDatabaseStatus = async () => {
  try {
    const response = await fetch(`${API_URL}/health`);
    const data = await response.json();
    return {
      configured: data.database?.configured || false,
      connected: data.database?.connected || false,
      type: data.database?.type || 'RDS PostgreSQL',
      host: data.host || data.database?.host || 'N/A',
      database: data.databaseName || data.database?.database || 'N/A',
    };
  } catch {
    return {
      configured: false,
      connected: false,
      type: 'RDS PostgreSQL',
      host: 'N/A',
      database: 'N/A',
    };
  }
};

/**
 * Obtém estatísticas do banco de dados
 * Usa cache para evitar requisições repetidas
 * Timeout aumentado para 30 segundos para corresponder ao backend
 */
export const getDatabaseStats = async () => {
  try {
    const response = await fetchWithAuth(`${API_URL}/monitor/stats`, {}, 2, 30000, true);
    if (!response.ok) {
      throw new Error(`Erro ${response.status}: ${response.statusText}`);
    }
    const data = await response.json();
    
    // Calcular total de registros (soma de todas as tabelas)
    const totalRecords = (parseInt(data.total_companies) || 0) + 
                        (parseInt(data.total_products) || 0) + 
                        (parseInt(data.total_suppliers) || 0) + 
                        (parseInt(data.total_users) || 0);
    
    // Determinar fonte de dados baseado na conexão
    const source = data.connected ? 'RDS PostgreSQL (AWS)' : 'Local';
    
    // Garantir que todos os campos necessários estão presentes
    return {
      totalRecords: totalRecords,
      scannedCount: totalRecords,
      source: source,
      tableName: data.database || 'postgres',
      host: data.host || 'N/A',
      database: data.database || 'N/A',
      configured: data.connected !== false,
      connected: data.connected || false,
      region: data.host?.includes('us-east-1') ? 'us-east-1' : 'N/A',
      type: data.type || 'RDS PostgreSQL',
      // Dados detalhados
      total_companies: data.total_companies || 0,
      total_products: data.total_products || 0,
      total_suppliers: data.total_suppliers || 0,
      total_users: data.total_users || 0,
      pg_version: data.pg_version || 'N/A',
      server_address: data.server_address || 'N/A'
    };
  } catch (error: any) {
    console.error('Erro ao obter estatísticas:', error);
    // Retornar dados padrão em caso de erro para não quebrar a UI
    return {
      totalRecords: 0,
      scannedCount: 0,
      source: 'Erro ao conectar',
      tableName: 'N/A',
      host: 'N/A',
      database: 'N/A',
      configured: false,
      connected: false,
      region: 'N/A',
      type: 'RDS PostgreSQL',
      error: error.message || 'Erro desconhecido'
    };
  }
};

/**
 * Lista empresas para monitoramento
 * Usa cache para evitar requisições repetidas
 * Timeout aumentado para 30 segundos para corresponder ao backend
 */
export const getCompaniesForMonitoring = async () => {
  try {
    const response = await fetchWithAuth(`${API_URL}/monitor/companies`, {}, 2, 30000, true);
    if (!response.ok) {
      // Se for 401 ou 403, não logar como erro (é esperado se não for admin)
      if (response.status === 401 || response.status === 403) {
        console.warn('Acesso negado ao monitoramento de empresas (requer permissão de admin)');
        return [];
      }
      // Para outros erros, tentar obter detalhes
      const errorData = await response.json().catch(() => ({ error: `Erro ${response.status}` }));
      console.error('Erro ao listar empresas para monitoramento:', errorData.error || `Erro ${response.status}`);
      return [];
    }
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch (error: any) {
    // Não logar erro se for de autenticação (token não fornecido)
    if (error.message?.includes('Token não fornecido') || error.message?.includes('Sessão expirada')) {
      console.warn('Token não disponível para monitoramento de empresas');
      return [];
    }
    console.error('Erro ao listar empresas para monitoramento:', error.message || error);
    return [];
  }
};

/**
 * Obtém a estrutura do banco de dados (schema)
 * Usa timeout maior (60 segundos) pois queries de schema podem ser lentas no RDS
 * Timeout aumentado para corresponder ao backend (60s)
 */
export const getDatabaseSchema = async () => {
  try {
    const response = await fetchWithAuth(`${API_URL}/monitor/schema`, {}, 2, 60000);
    if (!response.ok) {
      // Se for timeout (504), retornar dados parciais
      if (response.status === 504) {
        const data = await response.json();
        return {
          database: data.database || 'N/A',
          host: data.host || 'N/A',
          server_address: 'N/A',
          pg_version: 'N/A',
          type: data.type || 'RDS PostgreSQL',
          connected: data.connected !== false,
          tables: [],
          schema: {},
          message: data.error || 'Timeout: A consulta de estrutura do banco demorou muito. O banco pode estar lento.'
        };
      }
      throw new Error(`Erro ${response.status}: ${response.statusText}`);
    }
    const data = await response.json();

    // Processar nova estrutura hierárquica por schema (se disponível)
    let tables = [];
    let schemas = null;

    if (data.schemas && Object.keys(data.schemas).length > 0) {
      // Novo formato: estrutura hierárquica por schema
      schemas = data.schemas;
      
      // Converter para formato de lista plana também (compatibilidade)
      Object.entries(data.schemas).forEach(([schemaName, schemaData]: [string, any]) => {
        Object.entries(schemaData.tables).forEach(([tableName, table]: [string, any]) => {
          tables.push({
            name: `${schemaName}.${tableName}`,
            schema: schemaName,
            ...table
          });
        });
      });
    } else if (data.schema && Object.keys(data.schema).length > 0) {
      // Formato antigo: schema plano
      const rawSchema = data.schema;

      tables = Object.keys(rawSchema).map(tableName => {
        const rawTable = rawSchema[tableName];

        // Caso antigo: schema[tableName] é apenas um array de colunas simples
        if (Array.isArray(rawTable)) {
          const columns = (rawTable || []).map((col: any) => {
            const name = col.name || col.column || col.column_name;
            const dataType = col.type || col.data_type;
            const maxLength = col.maxLength ?? col.character_maximum_length ?? null;
            const numericPrecision = col.numericPrecision ?? col.numeric_precision ?? null;
            const numericScale = col.numericScale ?? col.numeric_scale ?? null;

            return {
              name,
              type: dataType || 'text',
              dataType,
              udtName: col.udtName || col.udt_name,
              maxLength,
              numericPrecision,
              numericScale,
              size: col.size ?? maxLength ?? numericPrecision ?? null,
              nullable: col.nullable ?? (col.is_nullable === 'YES'),
              default: col.default ?? col.column_default ?? null,
              isPrimaryKey: !!col.isPrimaryKey,
              foreignKey: col.foreignKey || null
            };
          });

          return {
            name: tableName,
            type: 'table',
            columns,
            indexes: [],
            primaryKeys: [],
            foreignKeys: {}
          };
        }

        // Novo formato: objeto completo vindo do backend
        return {
          name: rawTable.name || tableName,
          type: rawTable.type || 'table',
          columns: rawTable.columns || [],
          indexes: rawTable.indexes || [],
          primaryKeys: rawTable.primaryKeys || [],
          foreignKeys: rawTable.foreignKeys || {}
        };
      });
    }

    // Garantir estrutura correta
    return {
      database: data.database || 'N/A',
      host: data.host || 'N/A',
      server_address: data.server_address || 'N/A',
      pg_version: data.pg_version || 'N/A',
      type: data.type || 'RDS PostgreSQL',
      connected: data.connected !== false,
      tables: tables,
      schemas: schemas || null, // Nova estrutura hierárquica
      schema: data.schema || {}, // Manter schema original também (compatibilidade)
      message: data.error ? `Erro: ${data.error}` : undefined
    };
  } catch (error: any) {
    console.error('Erro ao obter estrutura do banco:', error);
    // Mensagem mais amigável para timeout
    let errorMessage = error.message || 'Erro desconhecido';
    if (errorMessage.includes('Tempo de espera esgotado') || errorMessage.includes('Timeout')) {
      errorMessage = 'Timeout: A consulta de estrutura do banco demorou muito. O banco RDS pode estar lento. Tente novamente mais tarde.';
    }
    return {
      database: 'N/A',
      host: 'N/A',
      server_address: 'N/A',
      pg_version: 'N/A',
      type: 'RDS PostgreSQL',
      connected: false,
      tables: [],
      schema: {},
      message: `Erro ao conectar: ${errorMessage}`
    };
  }
};

/**
 * Lista todas as configurações de API
 */
export const getApiConfigurations = async () => {
  try {
    const response = await fetchWithAuth(`${API_URL}/monitor/api-configurations`);
    if (!response.ok) {
      throw new Error(`Erro ${response.status}: ${response.statusText}`);
    }
    return await response.json();
  } catch (error: any) {
    console.error('Erro ao listar configurações de API:', error);
    throw error;
  }
};

/**
 * Obtém uma configuração de API específica (com secrets completos)
 */
export const getApiConfiguration = async (id: string) => {
  try {
    const response = await fetchWithAuth(`${API_URL}/monitor/api-configurations/${id}`);
    if (!response.ok) {
      throw new Error(`Erro ${response.status}: ${response.statusText}`);
    }
    return await response.json();
  } catch (error: any) {
    console.error('Erro ao obter configuração de API:', error);
    throw error;
  }
};

/**
 * Salva ou atualiza uma configuração de API
 */
export const saveApiConfiguration = async (config: any) => {
  try {
    const response = await fetchWithAuth(`${API_URL}/monitor/api-configurations`, {
      method: 'POST',
      body: JSON.stringify(config),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Erro ${response.status}`);
    }
    return await response.json();
  } catch (error: any) {
    console.error('Erro ao salvar configuração de API:', error);
    throw error;
  }
};

/**
 * Ativa ou desativa uma configuração de API
 */
export const toggleApiConfiguration = async (id: string, isActive: boolean) => {
  try {
    const response = await fetchWithAuth(`${API_URL}/monitor/api-configurations/${id}/activate`, {
      method: 'PUT',
      body: JSON.stringify({ isActive }),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Erro ${response.status}`);
    }
    return await response.json();
  } catch (error: any) {
    console.error('Erro ao ativar/desativar configuração:', error);
    throw error;
  }
};

/**
 * Obtém a configuração ativa de um tipo de API
 */
export const getActiveApiConfiguration = async (apiType: string) => {
  try {
    const response = await fetchWithAuth(`${API_URL}/monitor/api-configurations/active/${apiType}`);
    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      throw new Error(`Erro ${response.status}: ${response.statusText}`);
    }
    return await response.json();
  } catch (error: any) {
    console.error('Erro ao obter configuração ativa:', error);
    return null;
  }
};

/**
 * Obtém informações de diagnóstico do banco de dados
 * Lista schemas e tabelas existentes para debug
 */
export const getDatabaseDiagnostic = async () => {
  try {
    const response = await fetchWithAuth(`${API_URL}/monitor/diagnostic`, {}, 2, 30000);
    if (!response.ok) {
      throw new Error(`Erro ${response.status}: ${response.statusText}`);
    }
    return await response.json();
  } catch (error: any) {
    console.error('Erro ao obter diagnóstico do banco:', error);
    throw error;
  }
};
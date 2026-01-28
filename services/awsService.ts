
import { Company } from '../types';
import { getStoredToken } from './authService';

import { API_URL } from '../config';

// Função auxiliar para fazer requisições autenticadas
const fetchWithAuth = async (url: string, options: RequestInit = {}) => {
  const token = getStoredToken();
  
  if (!token) {
    throw new Error('Token não fornecido. Faça login novamente.');
  }
  
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
    ...options.headers,
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    // Se for 401, pode ser que o token expirou
    if (response.status === 401) {
      // Limpar token inválido
      if (typeof window !== 'undefined') {
        localStorage.removeItem('authToken');
        localStorage.removeItem('user');
      }
      throw new Error('Sessão expirada. Faça login novamente.');
    }
    
    const error = await response.json().catch(() => ({ 
      error: `Erro na requisição (${response.status}: ${response.statusText})` 
    }));
    throw new Error(error.error || `Erro na requisição (${response.status})`);
  }

  return response;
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
 */
export const getCompanies = async (): Promise<Company[]> => {
  const response = await fetchWithAuth(`${API_URL}/companies`);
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
      type: data.database?.type || 'PostgreSQL (Aurora/RDS)',
      host: data.database?.host || 'N/A',
      database: data.database?.database || 'N/A',
    };
  } catch {
    return {
      configured: false,
      connected: false,
      type: 'PostgreSQL (Aurora/RDS)',
      host: 'N/A',
      database: 'N/A',
    };
  }
};

/**
 * Obtém estatísticas do banco de dados
 */
export const getDatabaseStats = async () => {
  try {
    const response = await fetchWithAuth(`${API_URL}/monitor/stats`);
    if (!response.ok) {
      throw new Error(`Erro ${response.status}: ${response.statusText}`);
    }
    const data = await response.json();
    
    // Garantir que todos os campos necessários estão presentes
    return {
      totalRecords: data.totalRecords || 0,
      scannedCount: data.scannedCount || 0,
      source: data.source || 'N/A',
      tableName: data.tableName || 'N/A',
      host: data.host || 'N/A',
      database: data.database || 'N/A',
      configured: data.configured !== undefined ? data.configured : false,
      region: data.host || data.region || 'N/A'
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
      region: 'N/A',
      error: error.message || 'Erro desconhecido'
    };
  }
};

/**
 * Lista empresas para monitoramento
 */
export const getCompaniesForMonitoring = async () => {
  try {
    const response = await fetchWithAuth(`${API_URL}/monitor/companies`);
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
 */
export const getDatabaseSchema = async () => {
  try {
    const response = await fetchWithAuth(`${API_URL}/monitor/schema`);
    if (!response.ok) {
      throw new Error(`Erro ${response.status}: ${response.statusText}`);
    }
    const data = await response.json();
    
    // Garantir estrutura correta
    return {
      database: data.database || 'N/A',
      host: data.host || 'N/A',
      tables: Array.isArray(data.tables) ? data.tables : [],
      message: data.message
    };
  } catch (error: any) {
    console.error('Erro ao obter estrutura do banco:', error);
    return {
      database: 'N/A',
      host: 'N/A',
      tables: [],
      message: `Erro ao conectar: ${error.message || 'Erro desconhecido'}`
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
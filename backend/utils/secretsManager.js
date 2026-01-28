/**
 * Utilitário para buscar secrets do AWS Secrets Manager
 * Com fallback para variáveis de ambiente
 */

import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';

let secretsClient = null;

/**
 * Inicializa cliente do Secrets Manager (lazy initialization)
 */
function getSecretsClient() {
  if (!secretsClient) {
    secretsClient = new SecretsManagerClient({
      region: process.env.AWS_REGION || 'us-east-1'
    });
  }
  return secretsClient;
}

/**
 * Busca secret do AWS Secrets Manager
 */
async function getSecretFromAWS(secretName) {
  try {
    const client = getSecretsClient();
    const command = new GetSecretValueCommand({
      SecretId: secretName
    });
    
    const response = await client.send(command);
    
    // Secrets Manager pode retornar como string ou objeto JSON
    if (response.SecretString) {
      try {
        // Tentar parsear como JSON
        return JSON.parse(response.SecretString);
      } catch {
        // Se não for JSON, retornar como string
        return response.SecretString;
      }
    }
    
    // Se for Binary, decodificar
    if (response.SecretBinary) {
      return Buffer.from(response.SecretBinary, 'base64').toString('utf-8');
    }
    
    return null;
  } catch (error) {
    // Se não conseguir buscar do AWS, retornar null para usar fallback
    console.warn(`[Secrets Manager] Não foi possível buscar secret '${secretName}':`, error.message);
    return null;
  }
}

/**
 * Busca API key da OpenAI
 * Tenta AWS Secrets Manager primeiro, depois variável de ambiente
 */
export async function getOpenAIApiKey() {
  // 1. Tentar buscar do AWS Secrets Manager
  const secretName = process.env.OPENAI_API_KEY_SECRET_NAME;
  
  if (secretName) {
    try {
      const secret = await getSecretFromAWS(secretName);
      
      // Se secret for objeto, pode ter campo específico
      if (typeof secret === 'object' && secret !== null) {
        // Tentar campos comuns
        const apiKey = secret.OPENAI_API_KEY || secret.apiKey || secret.key || secret.value;
        if (apiKey) {
          console.log('[Secrets Manager] API key obtida do AWS Secrets Manager');
          return apiKey;
        }
      }
      
      // Se secret for string, usar diretamente
      if (typeof secret === 'string' && secret.trim()) {
        console.log('[Secrets Manager] API key obtida do AWS Secrets Manager');
        return secret.trim();
      }
    } catch (error) {
      console.warn('[Secrets Manager] Erro ao buscar secret, usando fallback:', error.message);
    }
  }
  
  // 2. Fallback: variável de ambiente
  const envKey = process.env.OPENAI_API_KEY;
  if (envKey && envKey.trim()) {
    console.log('[Secrets Manager] API key obtida de variável de ambiente');
    return envKey.trim();
  }
  
  // 3. Nenhuma fonte encontrada
  throw new Error(
    'OPENAI_API_KEY não configurada. ' +
    'Configure OPENAI_API_KEY_SECRET_NAME (AWS Secrets Manager) ou OPENAI_API_KEY (variável de ambiente)'
  );
}

/**
 * Verifica se AWS está configurado
 */
export function isAWSConfigured() {
  return !!(
    process.env.AWS_REGION && 
    process.env.OPENAI_API_KEY_SECRET_NAME
  );
}

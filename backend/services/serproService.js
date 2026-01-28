/**
 * Serviço para consultar API SERPRO
 * Foco: Verificar se CNPJ é optante pelo Simples Nacional (SIM/NÃO)
 */

// Node.js 18+ tem fetch nativo, caso contrário será necessário instalar node-fetch
// Usar fetch global se disponível, senão tentar importar
const getFetch = () => {
  if (typeof globalThis.fetch === 'function') {
    return globalThis.fetch;
  }
  // Tentar importar node-fetch se não estiver disponível globalmente
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('node-fetch');
  } catch (e) {
    throw new Error('fetch não disponível. Use Node.js 18+ ou instale node-fetch: npm install node-fetch');
  }
};

/**
 * Obtém token de acesso da API SERPRO
 */
export async function obterTokenSERPRO(consumerKey, consumerSecret) {
  console.log('[serproService] Obtendo token SERPRO...');
  try {
    const fetch = getFetch();
    const credentials = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    
    console.log('[serproService] Fazendo requisição para obter token...');
    const response = await fetch('https://gateway.apiserpro.serpro.gov.br/token', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: 'grant_type=client_credentials'
    });

    console.log('[serproService] Resposta do token:', { status: response.status, ok: response.ok });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[serproService] Erro ao obter token:', { status: response.status, error: errorText });
      throw new Error(`Erro ao obter token SERPRO: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    console.log('[serproService] Token obtido com sucesso');
    return data.access_token;
  } catch (error) {
    console.error('[serproService] Erro ao obter token:', error);
    throw error;
  }
}

/**
 * Consulta CNPJ na API SERPRO e retorna se é optante pelo Simples Nacional
 * @param {string} cnpj - CNPJ sem formatação (apenas números)
 * @param {string} accessToken - Token de acesso da API SERPRO
 * @returns {Promise<{optanteSimplesNacional: 'SIM'|'NÃO'|'ERRO', dados?: any}>}
 */
export async function consultarSimplesNacional(cnpj, accessToken) {
  const fetch = getFetch();
  // Limpar CNPJ (remover caracteres não numéricos)
  const cnpjLimpo = cnpj.replace(/\D/g, '');
  
  if (cnpjLimpo.length !== 14) {
    throw new Error('CNPJ inválido. Deve conter 14 dígitos.');
  }

  try {
    // Criar AbortController para timeout manual se AbortSignal.timeout não estiver disponível
    let signal;
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
      signal = AbortSignal.timeout(30000);
    } else {
      // Fallback: criar AbortController manualmente
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 30000);
      signal = controller.signal;
    }

    const response = await fetch(
      `https://gateway.apiserpro.serpro.gov.br/consulta-cnpj-df/v2/empresa/${cnpjLimpo}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        signal
      }
    );

    if (!response.ok) {
      if (response.status === 404) {
        return { optanteSimplesNacional: 'ERRO', erro: 'CNPJ não encontrado' };
      } else if (response.status === 401) {
        throw new Error('Token de acesso inválido ou expirado');
      } else if (response.status === 429) {
        throw new Error('Rate limit excedido. Aguarde antes de tentar novamente.');
      } else {
        const errorText = await response.text();
        throw new Error(`Erro HTTP ${response.status}: ${errorText}`);
      }
    }

    const data = await response.json();
    
    // Extrair informação de Simples Nacional
    // A API SERPRO retorna em: informacoesAdicionais.optanteSimples
    let optanteSimples = 'NÃO';
    
    if (data.informacoesAdicionais) {
      const opt = data.informacoesAdicionais.optanteSimples;
      if (typeof opt === 'string') {
        optanteSimples = opt.toUpperCase() === 'SIM' ? 'SIM' : 'NÃO';
      } else if (opt === true) {
        optanteSimples = 'SIM';
      }
    }

    return {
      optanteSimplesNacional: optanteSimples,
      dados: {
        cnpj: cnpjLimpo,
        razaoSocial: data.nomeEmpresarial || data.razao_social || null,
        nomeFantasia: data.nomeFantasia || data.nome_fantasia || null,
        situacao: data.situacaoCadastral?.codigo || data.situacao || null,
        dataConsulta: new Date().toISOString()
      }
    };
  } catch (error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') {
      return { optanteSimplesNacional: 'ERRO', erro: 'Timeout na consulta' };
    }
    throw error;
  }
}

/**
 * Consulta múltiplos CNPJs em lote (com processamento paralelo otimizado)
 * @param {string[]} cnpjs - Array de CNPJs
 * @param {string} accessToken - Token de acesso
 * @param {Function} onProgress - Callback de progresso (cnpj, resultado, total, atual)
 * @param {number} concurrency - Número de consultas paralelas (padrão: 10)
 * @returns {Promise<Array>} Array de resultados
 */
export async function consultarSimplesNacionalEmLote(cnpjs, accessToken, onProgress = null, concurrency = 10) {
  console.log(`[serproService] Iniciando consulta em lote de ${cnpjs.length} CNPJ(s) com concorrência de ${concurrency}`);
  const total = cnpjs.length;
  const resultados = [];
  let processados = 0;
  
  // Função para processar um CNPJ
  const processarCnpj = async (cnpj, indice) => {
    try {
      const resultado = await consultarSimplesNacional(cnpj, accessToken);
      const resultadoFinal = {
        cnpj,
        ...resultado,
        sucesso: resultado.optanteSimplesNacional !== 'ERRO'
      };
      
      processados++;
      if (onProgress) {
        onProgress(cnpj, resultado, total, processados);
      }
      
      return { indice, resultado: resultadoFinal };
    } catch (error) {
      console.error(`[serproService] Erro ao consultar CNPJ ${cnpj}:`, error.message);
      const resultadoErro = {
        cnpj,
        optanteSimplesNacional: 'ERRO',
        erro: error.message,
        sucesso: false
      };
      
      processados++;
      if (onProgress) {
        onProgress(cnpj, { optanteSimplesNacional: 'ERRO', erro: error.message }, total, processados);
      }
      
      return { indice, resultado: resultadoErro };
    }
  };
  
  // Processar em lotes paralelos
  const processarLote = async (lote, indiceInicial) => {
    const promessas = lote.map((cnpj, offset) => 
      processarCnpj(cnpj, indiceInicial + offset)
    );
    return Promise.all(promessas);
  };
  
  // Dividir em lotes e processar
  for (let i = 0; i < cnpjs.length; i += concurrency) {
    const lote = cnpjs.slice(i, i + concurrency);
    const resultadosLote = await processarLote(lote, i);
    
    // Adicionar resultados na ordem
    resultadosLote.forEach(({ indice, resultado }) => {
      resultados[indice] = resultado;
    });
    
    // Pequeno delay apenas entre lotes (não entre consultas individuais)
    if (i + concurrency < cnpjs.length) {
      await new Promise(resolve => setTimeout(resolve, 100)); // 100ms entre lotes
    }
  }
  
  console.log(`[serproService] Consulta em lote concluída: ${resultados.filter(r => r && r.sucesso).length}/${total} sucesso(s)`);
  return resultados;
}

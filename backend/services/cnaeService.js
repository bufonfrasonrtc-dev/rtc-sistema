/**
 * Serviço para consultar CNAE (Atividade Principal) por CNPJ
 * Usa API CNPJ.ws (gratuita)
 */

// Node.js 18+ tem fetch nativo, caso contrário será necessário instalar node-fetch
const getFetch = () => {
  if (typeof globalThis.fetch === 'function') {
    return globalThis.fetch;
  }
  try {
    return require('node-fetch');
  } catch (e) {
    throw new Error('fetch não disponível. Use Node.js 18+ ou instale node-fetch: npm install node-fetch');
  }
};

/**
 * Consulta CNAE Principal por CNPJ usando API CNPJ.ws
 * @param {string} cnpj - CNPJ com ou sem formatação
 * @returns {Promise<{cnaePrincipal: string, cnaePrincipalDescricao: string, sucesso: boolean, erro?: string}>}
 */
export async function consultarCNAEPorCNPJ(cnpj) {
  const fetch = getFetch();
  // Limpar CNPJ (remover caracteres não numéricos)
  const cnpjLimpo = cnpj.replace(/\D/g, '');
  
  if (cnpjLimpo.length !== 14) {
    return {
      cnaePrincipal: '',
      cnaePrincipalDescricao: '',
      sucesso: false,
      erro: 'CNPJ inválido. Deve conter 14 dígitos.'
    };
  }

  try {
    // Criar AbortController para timeout
    let signal;
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
      signal = AbortSignal.timeout(30000);
    } else {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 30000);
      signal = controller.signal;
    }

    // API CNPJ.ws (gratuita) - mesma API usada no frontend
    const response = await fetch(
      `https://publica.cnpj.ws/cnpj/${cnpjLimpo}`,
      {
        method: 'GET',
        headers: {
          'Accept': 'application/json'
        },
        signal
      }
    );

    if (!response.ok) {
      if (response.status === 404) {
        return {
          cnaePrincipal: '',
          cnaePrincipalDescricao: '',
          sucesso: false,
          erro: 'CNPJ não encontrado'
        };
      } else if (response.status === 429) {
        return {
          cnaePrincipal: '',
          cnaePrincipalDescricao: '',
          sucesso: false,
          erro: 'Rate limit excedido. Aguarde antes de tentar novamente.'
        };
      } else {
        const errorText = await response.text();
        return {
          cnaePrincipal: '',
          cnaePrincipalDescricao: '',
          sucesso: false,
          erro: `Erro HTTP ${response.status}: ${errorText}`
        };
      }
    }

    const data = await response.json();
    
    // Processar CNAE Principal
    let cnaePrincipalCodigo = '';
    let cnaePrincipalDesc = '';
    
    if (data.estabelecimento && data.estabelecimento.atividade_principal) {
      const atividadePrincipal = data.estabelecimento.atividade_principal;
      const codigo = (atividadePrincipal.codigo || atividadePrincipal.id || '').toString();
      const codigoLimpo = codigo.replace(/\D/g, '');
      
      if (codigoLimpo.length === 7) {
        // Formatar CNAE: 0000-0/00
        cnaePrincipalCodigo = codigoLimpo.replace(/^(\d{4})(\d{1})(\d{2})$/, '$1-$2/$3');
        cnaePrincipalDesc = atividadePrincipal.descricao || atividadePrincipal.text || '';
      }
    }

    if (!cnaePrincipalCodigo) {
      return {
        cnaePrincipal: '',
        cnaePrincipalDescricao: '',
        sucesso: false,
        erro: 'CNAE Principal não encontrado na resposta da API'
      };
    }

    return {
      cnaePrincipal: cnaePrincipalCodigo,
      cnaePrincipalDescricao: cnaePrincipalDesc,
      sucesso: true
    };
  } catch (error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') {
      return {
        cnaePrincipal: '',
        cnaePrincipalDescricao: '',
        sucesso: false,
        erro: 'Timeout na consulta'
      };
    }
    
    console.error('[cnaeService] Erro ao consultar CNAE:', error);
    return {
      cnaePrincipal: '',
      cnaePrincipalDescricao: '',
      sucesso: false,
      erro: error.message || 'Erro desconhecido ao consultar CNAE'
    };
  }
}

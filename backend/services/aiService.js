/**
 * Serviço de IA - Integração com OpenAI
 * Implementa o provider adapter pattern conforme especificação
 */

import OpenAI from 'openai';

// System prompt conforme especificação
const SYSTEM_PROMPT = `Você é um assistente técnico especializado em classificação tributária do IBS/CBS no contexto da Reforma Tributária.
Sua tarefa é escolher, entre candidatos fornecidos, a melhor combinação de CST e CCLASSTRIB para um NCM/NBS, com base nas atividades da empresa.
Você NÃO pode criar candidatos novos. Você só pode selecionar UM candidato dentre os que foram fornecidos.
Se não houver evidência suficiente para escolher com segurança, retorne "inconclusive".

Regras obrigatórias de saída:
1) Responda APENAS com um JSON válido (sem comentários, sem markdown, sem texto adicional).
2) O JSON deve seguir exatamente um dos formatos definidos em "FORMATO DE RESPOSTA".
3) Em caso de decisão "ok", a decisão deve usar exatamente valores existentes em "candidates".
4) Seja objetivo: justification deve ter no máximo 6 linhas.
5) matched_terms deve listar palavras/expressões encontradas (ou inferidas diretamente) que sustentam a decisão.

FORMATO DE RESPOSTA (obrigatório)

Caso decidido:
{
  "status": "ok",
  "decision": { "cst": "…", "cclass_trib": "…" },
  "confidence": 0.0,
  "justification": "…",
  "matched_terms": ["…","…"]
}

Caso inconclusivo:
{
  "status": "inconclusive",
  "justification": "…",
  "questions": ["…","…"]
}

Restrições:
- confidence deve ser um número entre 0.0 e 1.0
- decision.cst e decision.cclass_trib devem corresponder exatamente a um candidato existente (mesma combinação).
- Não citar legislação fora do que foi fornecido; foque na aderência semântica entre atividades e descrição reduzida/cclass_trib.`;

/**
 * Classe de erro para respostas inválidas da IA
 */
export class IAResponseError extends Error {
  constructor(message) {
    super(message);
    this.name = 'IAResponseError';
  }
}

/**
 * Provider OpenAI
 */
class OpenAIProvider {
  constructor(apiKey) {
    if (!apiKey) {
      throw new Error('OpenAI API Key é obrigatória');
    }
    this.client = new OpenAI({ apiKey });
  }

  /**
   * Monta o prompt do usuário
   */
  buildUserPrompt(ncmNbs, companyId, atividadesText, candidates) {
    const payload = {
      context: "Classificação tributária para NCM/NBS com múltiplos candidatos retornados de ncm_tributacao_rtc.",
      ncm_nbs: ncmNbs,
      company_id: companyId,
      atividades_text: atividadesText,
      candidates: candidates.map(c => ({
        id: c.id,
        cst: c.cst,
        cclass_trib: c.cclass_trib,
        descricao_reduzida: c.descricao_reduzida
      })),
      instructions: {
        choose_one_candidate_only: true,
        no_new_candidates: true,
        return_json_only: true,
        if_uncertain_return_inconclusive: true
      }
    };

    return `Contexto:
Estamos classificando o NCM/NBS abaixo e existem múltiplas possibilidades na tabela ncm_tributacao_rtc.
Você deve escolher apenas 1 candidato existente com base na aderência entre as atividades da empresa e a descrição do candidato.

Dados (JSON):
${JSON.stringify(payload, null, 2)}

Instruções finais:
- Responda APENAS com JSON válido.
- Se status='ok', decision.cst e decision.cclass_trib devem corresponder exatamente a um candidato da lista.
- Se não houver evidência clara, retorne status='inconclusive'.`;
  }

  /**
   * Chama a API da OpenAI com timeout
   */
  async callAPI(userPrompt) {
    const apiStartTime = Date.now();
    console.log(`[AI-Service] 📤 Enviando requisição para OpenAI...`);
    console.log(`[AI-Service] ⏰ Timestamp: ${new Date().toISOString()}`);
    
    const TIMEOUT_MS = 20000; // 20 segundos
    
    // Wrapper de timeout usando Promise.race
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => {
        const elapsed = ((Date.now() - apiStartTime) / 1000).toFixed(2);
        reject(new Error(`Timeout na chamada da OpenAI após ${elapsed}s (limite: ${TIMEOUT_MS}ms)`));
      }, TIMEOUT_MS);
    });
    
    try {
      const apiCall = this.client.chat.completions.create({
        model: 'gpt-4o-mini', // Usando modelo mais econômico, pode ser alterado para gpt-4
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.3, // Baixa temperatura para respostas mais determinísticas
        response_format: { type: 'json_object' } // Forçar JSON
      });
      
      // Race entre a chamada da API e o timeout
      const response = await Promise.race([apiCall, timeoutPromise]);
      
      const apiTime = ((Date.now() - apiStartTime) / 1000).toFixed(2);
      console.log(`[AI-Service] ✅ Resposta recebida da OpenAI em ${apiTime}s`);

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new IAResponseError('Resposta vazia da IA');
      }

      return content;
    } catch (error) {
      const apiTime = ((Date.now() - apiStartTime) / 1000).toFixed(2);
      console.error(`[AI-Service] ❌ Erro após ${apiTime}s:`, error.message);
      
      if (error.message.includes('Timeout')) {
        console.error(`[AI-Service] ⏱️ Timeout na chamada da API OpenAI após ${apiTime}s`);
        throw new Error(`Timeout na chamada da IA após ${apiTime}s`);
      }
      
      if (error instanceof IAResponseError) {
        throw error;
      }
      throw new Error(`Erro ao chamar OpenAI: ${error.message}`);
    }
  }
}

/**
 * Valida e parseia resposta da IA
 */
export function parseAndValidateAIResponse(rawText, candidates) {
  // Tentar extrair JSON se vier com markdown ou texto extra
  let jsonText = rawText.trim();
  
  // Remover markdown code blocks se existirem
  if (jsonText.startsWith('```')) {
    const lines = jsonText.split('\n');
    lines.shift(); // Remove primeira linha (```json ou ```)
    if (lines[lines.length - 1].trim() === '```') {
      lines.pop(); // Remove última linha
    }
    jsonText = lines.join('\n');
  }

  // Parse JSON
  let data;
  try {
    data = JSON.parse(jsonText);
  } catch (e) {
    throw new IAResponseError('Resposta da IA não é um JSON válido');
  }

  if (!data || typeof data !== 'object') {
    throw new IAResponseError('JSON da IA deve ser um objeto');
  }

  const status = data.status;
  if (status !== 'ok' && status !== 'inconclusive') {
    throw new IAResponseError("Campo 'status' deve ser 'ok' ou 'inconclusive'");
  }

  const justification = data.justification;
  if (!justification || typeof justification !== 'string' || !justification.trim()) {
    throw new IAResponseError("Campo 'justification' deve ser string não vazia");
  }

  // Criar índice de combinações válidas (cst + cclass_trib)
  const validPairs = new Set();
  for (const c of candidates) {
    const cst = String(c.cst || '').trim();
    const cclass = String(c.cclass_trib || '').trim();
    if (cst && cclass) {
      validPairs.add(`${cst}|${cclass}`);
    }
  }

  if (status === 'ok') {
    const decision = data.decision;
    if (!decision || typeof decision !== 'object') {
      throw new IAResponseError("Para status='ok', campo 'decision' deve ser um objeto");
    }

    const cst = String(decision.cst || '').trim();
    const cclassTrib = String(decision.cclass_trib || '').trim();

    if (!cst || !cclassTrib) {
      throw new IAResponseError("decision.cst e decision.cclass_trib são obrigatórios");
    }

    // Validar que a decisão existe nos candidatos
    const decisionKey = `${cst}|${cclassTrib}`;
    if (!validPairs.has(decisionKey)) {
      throw new IAResponseError(
        'A decisão da IA (cst + cclass_trib) não corresponde a nenhum candidato fornecido'
      );
    }

    const confidence = parseFloat(data.confidence);
    if (isNaN(confidence) || confidence < 0 || confidence > 1) {
      throw new IAResponseError('confidence deve estar entre 0.0 e 1.0');
    }

    const matchedTerms = data.matched_terms;
    if (!Array.isArray(matchedTerms) || matchedTerms.length === 0) {
      throw new IAResponseError("matched_terms deve ser uma lista não vazia para status='ok'");
    }

    return {
      status: 'ok',
      cst,
      cclass_trib: cclassTrib,
      confidence,
      justification: justification.trim(),
      matched_terms: matchedTerms.map(t => String(t).trim()).filter(t => t),
      questions: null
    };
  }

  // status === 'inconclusive'
  const questions = data.questions;
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new IAResponseError("Para status='inconclusive', questions deve ser uma lista não vazia");
  }

  return {
    status: 'inconclusive',
    cst: null,
    cclass_trib: null,
    confidence: null,
    justification: justification.trim(),
    matched_terms: null,
    questions: questions.map(q => String(q).trim()).filter(q => q)
  };
}

/**
 * Serviço de IA principal
 */
export class AIService {
  constructor(apiKey) {
    this.provider = new OpenAIProvider(apiKey);
  }

  /**
   * Decide entre candidatos usando IA
   */
  async decideBetweenCandidates(ncmNbs, companyId, atividadesText, candidates) {
    if (!candidates || candidates.length === 0) {
      throw new Error('Lista de candidatos vazia');
    }

    const userPrompt = this.provider.buildUserPrompt(ncmNbs, companyId, atividadesText, candidates);
    
    try {
      const rawResponse = await this.provider.callAPI(userPrompt);
      const parsed = parseAndValidateAIResponse(rawResponse, candidates);
      return parsed;
    } catch (error) {
      if (error instanceof IAResponseError) {
        throw error;
      }
      // Erro de rede, timeout, credencial, etc.
      throw new Error(`Falha ao chamar IA: ${error.message}`);
    }
  }
}

/**
 * Factory para criar AIService
 * Tenta buscar API key do AWS Secrets Manager ou variável de ambiente
 */
export async function createAIService() {
  const { getOpenAIApiKey } = await import('../utils/secretsManager.js');
  
  try {
    const apiKey = await getOpenAIApiKey();
    return new AIService(apiKey);
  } catch (error) {
    throw new Error(`Erro ao obter API key da OpenAI: ${error.message}`);
  }
}

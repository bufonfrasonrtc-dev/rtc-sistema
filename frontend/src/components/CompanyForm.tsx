
import React, { useState, useEffect } from 'react';
import { Company, CNAESecundario } from '../types';
import { saveCompany, getCompanies, deleteCompany } from '../services/awsService';

interface CompanyFormProps {
  onSave?: (company: Company) => void;
  onCancel?: () => void;
  initialData?: Company;
}

const CompanyForm: React.FC<CompanyFormProps> = ({ onSave, onCancel, initialData }) => {
  const [formData, setFormData] = useState<Company>(initialData || {
    nomeEmpresa: '',
    cnpj: '',
    cnaePrincipal: '',
    cnaePrincipalDescricao: '',
    cnaeSecundarios: [],
    endereco: {
      municipio: '',
      estado: '',
    },
    regimeTributario: 'Simples Nacional',
    atividadePrincipal: '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [cnpjBuscado, setCnpjBuscado] = useState(false); // Feedback quando CNPJ for buscado
  const [loadingCNAEPrincipal, setLoadingCNAEPrincipal] = useState(false);
  const [loadingCNAESecundarios, setLoadingCNAESecundarios] = useState<{ [key: number]: boolean }>({});
  const [loadingCNPJ, setLoadingCNPJ] = useState(false);
  const [cnpjDebounceTimer, setCnpjDebounceTimer] = useState<NodeJS.Timeout | null>(null);
  const [municipios, setMunicipios] = useState<Array<{ id: string; nome: string }>>([]);
  const [loadingMunicipios, setLoadingMunicipios] = useState(false);

  // Converter dados antigos para novo formato
  useEffect(() => {
    if (initialData) {
      const newData = { ...initialData };
      // Se tem cnaeSecundario antigo, converter para array
      if (initialData.cnaeSecundario && !initialData.cnaeSecundarios) {
        newData.cnaeSecundarios = [{
          codigo: initialData.cnaeSecundario,
          descricao: initialData.cnaeSecundarioDescricao || ''
        }];
      }
      setFormData(newData);
    }
  }, [initialData]);

  // Buscar municípios do IBGE quando o estado for selecionado
  const buscarMunicipios = async (uf: string) => {
    if (!uf || uf.length !== 2) {
      setMunicipios([]);
      return;
    }

    setLoadingMunicipios(true);
    try {
      // API do IBGE - buscar municípios por estado
      const response = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        // Ordenar municípios por nome
        const municipiosOrdenados = data
          .map((m: any) => ({ id: m.id, nome: m.nome }))
          .sort((a: any, b: any) => a.nome.localeCompare(b.nome));
        setMunicipios(municipiosOrdenados);
      } else {
        setMunicipios([]);
      }
    } catch (error) {
      console.error('Erro ao buscar municípios:', error);
      setMunicipios([]);
    } finally {
      setLoadingMunicipios(false);
    }
  };

  // Carregar municípios quando o estado mudar
  useEffect(() => {
    if (formData.endereco.estado) {
      buscarMunicipios(formData.endereco.estado);
    } else {
      setMunicipios([]);
      // Limpar município se estado for removido
      setFormData(prev => ({
        ...prev,
        endereco: {
          ...prev.endereco,
          municipio: ''
        }
      }));
    }
  }, [formData.endereco.estado]);

  // Tentar selecionar município automaticamente quando a lista for carregada
  useEffect(() => {
    if (municipios.length > 0 && formData.endereco.municipio) {
      // Verificar se o município atual está na lista (busca por nome exato ou similar)
      const municipioEncontrado = municipios.find(
        m => m.nome.toLowerCase() === formData.endereco.municipio.toLowerCase() ||
             m.nome.toLowerCase().includes(formData.endereco.municipio.toLowerCase()) ||
             formData.endereco.municipio.toLowerCase().includes(m.nome.toLowerCase())
      );
      
      if (municipioEncontrado && municipioEncontrado.nome !== formData.endereco.municipio) {
        // Atualizar para o nome exato do município da lista
        setFormData(prev => ({
          ...prev,
          endereco: {
            ...prev.endereco,
            municipio: municipioEncontrado.nome
          }
        }));
      }
    }
  }, [municipios]);

  const formatCNPJ = (value: string) => {
    const numbers = value.replace(/\D/g, '');
    if (numbers.length <= 14) {
      return numbers.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
    }
    return value;
  };

  const formatCNAE = (value: string) => {
    const numbers = value.replace(/\D/g, '');
    if (numbers.length <= 7) {
      return numbers.replace(/^(\d{4})(\d{1})(\d{2})$/, '$1-$2/$3');
    }
    return value;
  };

  // Função para buscar dados do CNPJ usando API gratuita (OpenCNPJ)
  const buscarDadosCNPJ = async (cnpj?: string) => {
    const cnpjParaBuscar = cnpj || formData.cnpj;
    const cnpjLimpo = cnpjParaBuscar.replace(/\D/g, '');
    
    if (cnpjLimpo.length !== 14) {
      setError('CNPJ inválido. Por favor, digite um CNPJ com 14 dígitos.');
      return;
    }

    setLoadingCNPJ(true);
    setError(null);
    try {
      // Usando CNPJ.ws (API gratuita) - primeira tentativa
      const response = await fetch(`https://publica.cnpj.ws/cnpj/${cnpjLimpo}`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        
        // ✅ SEGURANÇA: Removidos logs que expõem dados sensíveis (CNPJ, CPF, nomes)
        // Log apenas informações não sensíveis para debug (apenas em desenvolvimento)
        if (import.meta.env.DEV) {
          console.log('[CNPJ API] Dados recebidos com sucesso');
        }
        
        // Mapear dados da API CNPJ.ws para nosso formato
        if (data.estabelecimento) {
          const estabelecimento = data.estabelecimento;
          const empresa = data.raiz_social || data.empresa || {};
          
          // Atividades CNAE Secundárias
          const atividadesSecundarias: CNAESecundario[] = [];
          
          if (estabelecimento.atividades_secundarias && Array.isArray(estabelecimento.atividades_secundarias)) {
            estabelecimento.atividades_secundarias.forEach((atividade: any) => {
              if (atividade.codigo || atividade.id) {
                const codigo = (atividade.codigo || atividade.id || '').toString();
                const codigoLimpo = codigo.replace(/\D/g, '');
                if (codigoLimpo.length === 7) {
                  atividadesSecundarias.push({
                    codigo: codigoLimpo.replace(/^(\d{4})(\d{1})(\d{2})$/, '$1-$2/$3'),
                    descricao: atividade.descricao || atividade.text || ''
                  });
                }
              }
            });
          }

          // Processar CNAE Principal
          let cnaePrincipalCodigo = '';
          let cnaePrincipalDesc = '';
          
          if (estabelecimento.atividade_principal) {
            const codigo = (estabelecimento.atividade_principal.codigo || estabelecimento.atividade_principal.id || '').toString();
            const codigoLimpo = codigo.replace(/\D/g, '');
            if (codigoLimpo.length === 7) {
              cnaePrincipalCodigo = codigoLimpo.replace(/^(\d{4})(\d{1})(\d{2})$/, '$1-$2/$3');
              cnaePrincipalDesc = estabelecimento.atividade_principal.descricao || estabelecimento.atividade_principal.text || '';
            }
          }

          // Processar Município - tentar todas as possibilidades
          let municipio = '';
          
          // Tentar diferentes caminhos na estrutura
          if (estabelecimento.municipio) {
            if (typeof estabelecimento.municipio === 'string') {
              municipio = estabelecimento.municipio;
            } else if (typeof estabelecimento.municipio === 'object') {
              municipio = estabelecimento.municipio.nome || 
                         estabelecimento.municipio.name || 
                         estabelecimento.municipio.descricao ||
                         estabelecimento.municipio.descricao_completa ||
                         '';
            }
          }
          
          // Se ainda não encontrou, tentar outros campos
          if (!municipio) {
            municipio = estabelecimento.cidade || 
                       estabelecimento.municipio_nome ||
                       estabelecimento.localidade ||
                       '';
          }
          
          // Tentar na raiz da empresa também
          if (!municipio && empresa) {
            if (empresa.municipio) {
              if (typeof empresa.municipio === 'string') {
                municipio = empresa.municipio;
              } else if (typeof empresa.municipio === 'object') {
                municipio = empresa.municipio.nome || empresa.municipio.name || '';
              }
            }
            if (!municipio) {
              municipio = empresa.cidade || '';
            }
          }
          
          // ✅ SEGURANÇA: Log removido para não expor dados sensíveis
          
          // Se ainda não encontrou município, logar estrutura completa para debug
          if (!municipio) {
            console.warn('⚠️ Município não encontrado na API CNPJ.ws');
            console.log('Estrutura completa do estabelecimento:', JSON.stringify(estabelecimento, null, 2));
            console.log('Estrutura completa da empresa:', JSON.stringify(empresa, null, 2));
          }

          // Processar Estado - tentar todas as possibilidades
          let estado = '';
          
          if (estabelecimento.estado) {
            if (typeof estabelecimento.estado === 'string') {
              estado = estabelecimento.estado;
            } else if (typeof estabelecimento.estado === 'object') {
              estado = estabelecimento.estado.sigla || 
                      estabelecimento.estado.uf || 
                      estabelecimento.estado.codigo ||
                      '';
            }
          }
          
          if (!estado) {
            estado = estabelecimento.uf || 
                    estabelecimento.estado_sigla ||
                    '';
          }
          
          // Tentar na raiz da empresa também
          if (!estado && empresa) {
            if (empresa.estado) {
              if (typeof empresa.estado === 'string') {
                estado = empresa.estado;
              } else if (typeof empresa.estado === 'object') {
                estado = empresa.estado.sigla || empresa.estado.uf || '';
              }
            }
            if (!estado) {
              estado = empresa.uf || '';
            }
          }
          
          console.log('Estado extraído:', estado);

          // Regime Tributário - NÃO disponível na API, usuário deve preencher manualmente
          // Não tentar inferir, manter o valor atual ou padrão

          // Processar Data de Abertura
          let dataAbertura = '';
          if (estabelecimento.data_inicio_atividade) {
            const data = new Date(estabelecimento.data_inicio_atividade);
            if (!isNaN(data.getTime())) {
              dataAbertura = data.toISOString().split('T')[0];
            }
          } else if (empresa.data_inicio_atividade) {
            const data = new Date(empresa.data_inicio_atividade);
            if (!isNaN(data.getTime())) {
              dataAbertura = data.toISOString().split('T')[0];
            }
          }

          // Atualizar formulário com dados da API
          setFormData(prev => ({
            ...prev,
            nomeEmpresa: estabelecimento.nome_fantasia || empresa.razao_social || empresa.nome || prev.nomeEmpresa,
            razaoSocial: empresa.razao_social || empresa.nome || estabelecimento.nome_fantasia || prev.nomeEmpresa,
            nomeFantasia: estabelecimento.nome_fantasia || '',
            cnaePrincipal: cnaePrincipalCodigo || prev.cnaePrincipal,
            cnaePrincipalDescricao: cnaePrincipalDesc || prev.cnaePrincipalDescricao,
            cnaeSecundarios: atividadesSecundarias.length > 0 ? atividadesSecundarias : prev.cnaeSecundarios,
            endereco: {
              municipio: (typeof municipio === 'string' ? municipio : '') || prev.endereco.municipio,
              estado: (typeof estado === 'string' ? estado : '') || prev.endereco.estado,
              logradouro: estabelecimento.logradouro || estabelecimento.endereco?.logradouro || prev.endereco.logradouro,
              numero: estabelecimento.numero || estabelecimento.endereco?.numero || prev.endereco.numero,
              complemento: estabelecimento.complemento || estabelecimento.endereco?.complemento || prev.endereco.complemento,
              bairro: estabelecimento.bairro || estabelecimento.endereco?.bairro || prev.endereco.bairro,
              cep: (estabelecimento.cep || estabelecimento.endereco?.cep || '').replace(/\D/g, '').replace(/^(\d{5})(\d{3})$/, '$1-$2') || prev.endereco.cep,
            },
            // Regime tributário não é alterado - usuário deve preencher manualmente
            regimeTributario: prev.regimeTributario,
            dataAbertura: dataAbertura || prev.dataAbertura,
            atividadePrincipal: cnaePrincipalDesc || prev.atividadePrincipal,
          }));
          
          // Mostrar feedback de sucesso
          setCnpjBuscado(true);
          setTimeout(() => setCnpjBuscado(false), 5000);
        }
      } else if (response.status === 429) {
        // Rate limit - tentar API alternativa
        await buscarDadosCNPJAlternativo(cnpjLimpo);
      } else {
        // Se não encontrou, tentar API alternativa
        await buscarDadosCNPJAlternativo(cnpjLimpo);
      }
    } catch (error) {
      console.error('Erro ao buscar dados do CNPJ:', error);
      // Tentar API alternativa em caso de erro
      try {
        await buscarDadosCNPJAlternativo(cnpjLimpo);
      } catch (altError) {
        console.error('Erro na API alternativa:', altError);
        setError('Não foi possível buscar os dados do CNPJ. Verifique se o CNPJ está correto ou tente novamente mais tarde.');
      }
    } finally {
      setLoadingCNPJ(false);
    }
  };

  // API alternativa: ReceitaWS (gratuita, mas com rate limit)
  const buscarDadosCNPJAlternativo = async (cnpjLimpo: string) => {
    try {
      const response = await fetch(`https://www.receitaws.com.br/v1/cnpj/${cnpjLimpo}`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        
        // Debug: ver estrutura da API ReceitaWS
        console.log('=== DEBUG: Dados da API ReceitaWS ===');
        console.log('data.municipio:', data.municipio);
        console.log('data.cidade:', data.cidade);
        console.log('data.uf:', data.uf);
        console.log('data.estado:', data.estado);
        
        if (data.status === 'ERROR') {
          return; // CNPJ inválido ou não encontrado
        }

        // Processar CNAE Secundárias (ReceitaWS)
        const atividadesSecundarias: CNAESecundario[] = [];
        if (data.atividades_secundarias && Array.isArray(data.atividades_secundarias)) {
          data.atividades_secundarias.forEach((atividade: any) => {
            if (atividade.code || atividade.codigo) {
              const codigo = (atividade.code || atividade.codigo || '').toString();
              const codigoLimpo = codigo.replace(/\D/g, '');
              if (codigoLimpo.length === 7) {
                atividadesSecundarias.push({
                  codigo: codigoLimpo.replace(/^(\d{4})(\d{1})(\d{2})$/, '$1-$2/$3'),
                  descricao: atividade.text || atividade.descricao || ''
                });
              }
            }
          });
        }

        // Processar CNAE Principal (ReceitaWS)
        let cnaePrincipalCodigo = '';
        let cnaePrincipalDesc = '';
        
        if (data.atividade_principal && Array.isArray(data.atividade_principal) && data.atividade_principal.length > 0) {
          const atividade = data.atividade_principal[0];
          const codigo = (atividade.code || atividade.codigo || '').toString();
          const codigoLimpo = codigo.replace(/\D/g, '');
          if (codigoLimpo.length === 7) {
            cnaePrincipalCodigo = codigoLimpo.replace(/^(\d{4})(\d{1})(\d{2})$/, '$1-$2/$3');
            cnaePrincipalDesc = atividade.text || atividade.descricao || '';
          }
        }

        // Regime Tributário - NÃO disponível na API, usuário deve preencher manualmente
        // Não tentar inferir, manter o valor atual ou padrão

        // Processar Data de Abertura (ReceitaWS)
        let dataAbertura = '';
        if (data.abertura) {
          // Formato da ReceitaWS: "01/01/2020"
          const partes = data.abertura.split('/');
          if (partes.length === 3) {
            const data = new Date(`${partes[2]}-${partes[1]}-${partes[0]}`);
            if (!isNaN(data.getTime())) {
              dataAbertura = data.toISOString().split('T')[0];
            }
          }
        }

        // Processar CEP (formatar)
        let cepFormatado = '';
        if (data.cep) {
          const cepLimpo = data.cep.replace(/\D/g, '');
          if (cepLimpo.length === 8) {
            cepFormatado = cepLimpo.replace(/^(\d{5})(\d{3})$/, '$1-$2');
          } else {
            cepFormatado = data.cep;
          }
        }

        setFormData(prev => ({
          ...prev,
          nomeEmpresa: data.fantasia || data.nome || prev.nomeEmpresa,
          razaoSocial: data.nome || prev.nomeEmpresa,
          nomeFantasia: data.fantasia || '',
          cnaePrincipal: cnaePrincipalCodigo || prev.cnaePrincipal,
          cnaePrincipalDescricao: cnaePrincipalDesc || prev.cnaePrincipalDescricao,
          cnaeSecundarios: atividadesSecundarias.length > 0 ? atividadesSecundarias : prev.cnaeSecundarios,
          endereco: {
            municipio: (typeof data.municipio === 'string' ? data.municipio : '') || 
                      (data.municipio_nome || '') ||
                      (data.cidade || '') ||
                      prev.endereco.municipio,
            estado: (typeof data.uf === 'string' ? data.uf : '') || 
                   (typeof data.estado === 'string' ? data.estado : '') ||
                   prev.endereco.estado,
            logradouro: data.logradouro || prev.endereco.logradouro,
            numero: data.numero || prev.endereco.numero,
            complemento: data.complemento || prev.endereco.complemento,
            bairro: data.bairro || prev.endereco.bairro,
            cep: cepFormatado || prev.endereco.cep,
          },
            // Regime tributário não é alterado - usuário deve preencher manualmente
            regimeTributario: prev.regimeTributario,
          dataAbertura: dataAbertura || prev.dataAbertura,
          atividadePrincipal: cnaePrincipalDesc || prev.atividadePrincipal,
        }));
        
        // Mostrar feedback de sucesso
        setCnpjBuscado(true);
        setTimeout(() => setCnpjBuscado(false), 5000);
      } else {
        setError('CNPJ não encontrado ou inválido. Verifique o número digitado.');
      }
    } catch (error) {
      console.error('Erro na API alternativa:', error);
      throw error; // Re-lançar para ser tratado na função principal
    }
  };

  // Função para buscar descrição do CNAE usando API do IBGE
  const buscarDescricaoCNAE = async (codigo: string): Promise<string> => {
    const codigoLimpo = codigo.replace(/\D/g, '');
    if (codigoLimpo.length !== 7) return '';
    
    try {
      const classe = codigoLimpo.substring(0, 4);
      const divisor = codigoLimpo.substring(4, 5);
      const subclasse = codigoLimpo.substring(5, 7);
      
      const codigoSubclasse = `${classe}-${divisor}-${subclasse}`;
      let response = await fetch(`https://servicodados.ibge.gov.br/api/v2/cnae/subclasses/${codigoSubclasse}`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      });
      
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data) && data.length > 0) {
          return data[0].descricao || data[0].nome || '';
        } else if (data && typeof data === 'object') {
          return data.descricao || data.nome || '';
        }
      }
      
      const codigoClasse = `${classe}-${divisor}`;
      response = await fetch(`https://servicodados.ibge.gov.br/api/v2/cnae/classes/${codigoClasse}`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      });
      
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data) && data.length > 0) {
          return data[0].descricao || data[0].nome || '';
        } else if (data && typeof data === 'object') {
          return data.descricao || data.nome || '';
        }
      }
      
      return '';
    } catch (error) {
      console.error('Erro ao buscar descrição do CNAE:', error);
      return '';
    }
  };

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;

    if (name.startsWith('endereco.')) {
      const field = name.split('.')[1];
      setFormData(prev => ({
        ...prev,
        endereco: {
          ...prev.endereco,
          [field]: value
        }
      }));
    } else if (type === 'checkbox') {
      setFormData(prev => ({ ...prev, [name]: checked }));
    } else if (name === 'cnpj') {
      const formatted = formatCNPJ(value);
      setFormData(prev => ({ ...prev, [name]: formatted }));
      
      // Buscar dados do CNPJ após 1 segundo de inatividade (debounce)
      if (cnpjDebounceTimer) {
        clearTimeout(cnpjDebounceTimer);
      }
      
      const cnpjLimpo = formatted.replace(/\D/g, '');
      if (cnpjLimpo.length === 14) {
        const timer = setTimeout(() => {
          buscarDadosCNPJ(formatted);
        }, 1000);
        setCnpjDebounceTimer(timer);
      }
    } else if (name === 'cnaePrincipal') {
      const formatted = formatCNAE(value);
      setFormData(prev => ({ ...prev, [name]: formatted }));
      
      if (formatted.replace(/\D/g, '').length === 7) {
        setLoadingCNAEPrincipal(true);
        try {
          const descricao = await buscarDescricaoCNAE(formatted);
          setFormData(prev => ({ ...prev, cnaePrincipalDescricao: descricao }));
        } catch (error) {
          console.error('Erro ao buscar descrição do CNAE Principal:', error);
        } finally {
          setLoadingCNAEPrincipal(false);
        }
      } else {
        setFormData(prev => ({ ...prev, cnaePrincipalDescricao: '' }));
      }
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  // Funções para gerenciar atividades secundárias
  const adicionarCNAESecundario = () => {
    setFormData(prev => ({
      ...prev,
      cnaeSecundarios: [
        ...(prev.cnaeSecundarios || []),
        { codigo: '', descricao: '' }
      ]
    }));
  };

  const removerCNAESecundario = (index: number) => {
    setFormData(prev => ({
      ...prev,
      cnaeSecundarios: (prev.cnaeSecundarios || []).filter((_, i) => i !== index)
    }));
  };

  const atualizarCNAESecundario = async (index: number, codigo: string) => {
    const formatted = formatCNAE(codigo);
    const novosSecundarios = [...(formData.cnaeSecundarios || [])];
    novosSecundarios[index] = { ...novosSecundarios[index], codigo: formatted };
    
    setFormData(prev => ({
      ...prev,
      cnaeSecundarios: novosSecundarios
    }));

    // Buscar descrição se o código estiver completo
    if (formatted.replace(/\D/g, '').length === 7) {
      setLoadingCNAESecundarios(prev => ({ ...prev, [index]: true }));
      try {
        const descricao = await buscarDescricaoCNAE(formatted);
        novosSecundarios[index] = { ...novosSecundarios[index], descricao };
        setFormData(prev => ({
          ...prev,
          cnaeSecundarios: novosSecundarios
        }));
      } catch (error) {
        console.error('Erro ao buscar descrição do CNAE Secundário:', error);
      } finally {
        setLoadingCNAESecundarios(prev => ({ ...prev, [index]: false }));
      }
    } else {
      novosSecundarios[index] = { ...novosSecundarios[index], descricao: '' };
      setFormData(prev => ({
        ...prev,
        cnaeSecundarios: novosSecundarios
      }));
    }
  };

  const validateForm = (): boolean => {
    if (!formData.nomeEmpresa.trim()) {
      setError('Nome da Empresa é obrigatório');
      return false;
    }
    if (!formData.cnpj.replace(/\D/g, '').match(/^\d{14}$/)) {
      setError('CNPJ inválido (deve conter 14 dígitos)');
      return false;
    }
    if (!formData.cnaePrincipal.replace(/\D/g, '').match(/^\d{7}$/)) {
      setError('CNAE Principal inválido (deve conter 7 dígitos)');
      return false;
    }
    if (!formData.endereco.municipio.trim()) {
      setError('Município é obrigatório');
      return false;
    }
    if (!formData.endereco.estado) {
      setError('Estado é obrigatório');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const companyToSave: Company = {
        ...formData,
        id: initialData?.id || `company-${Date.now()}`,
        updatedAt: new Date().toISOString(),
        createdAt: initialData?.createdAt || new Date().toISOString(),
      };

      await saveCompany(companyToSave);
      setSuccess(true);
      
      if (onSave) {
        onSave(companyToSave);
      }

      // Limpar formulário se for novo cadastro
      if (!initialData) {
        setFormData({
          nomeEmpresa: '',
          cnpj: '',
          cnaePrincipal: '',
          cnaePrincipalDescricao: '',
          cnaeSecundarios: [],
          endereco: {
            municipio: '',
            estado: '',
          },
          regimeTributario: 'Simples Nacional',
          atividadePrincipal: '',
        });
      }
    } catch (err: any) {
      setError(err.message || 'Erro ao salvar empresa. Verifique a configuração do banco de dados.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-900 mb-2">
          {initialData ? 'Editar Empresa' : 'Cadastrar Nova Empresa'}
        </h2>
        <p className="text-slate-500">Preencha os dados da empresa para cadastro no sistema</p>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-xl text-green-700">
          Empresa salva com sucesso!
        </div>
      )}

      {cnpjBuscado && (
        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-xl text-blue-700">
          ✓ Dados do CNPJ carregados com sucesso! Verifique e ajuste os campos se necessário.
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Dados Básicos */}
        <div className="border-b border-slate-200 pb-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">Dados Básicos</h3>
          <div className="space-y-6">
            {/* CNPJ - Campo Principal (vem primeiro) */}
            <div className="bg-blue-50 rounded-lg p-4 border-2 border-blue-200">
              <label className="block text-sm font-semibold text-slate-900 mb-2">
                CNPJ <span className="text-red-500">*</span>
                {loadingCNPJ && (
                  <span className="ml-2 text-xs text-blue-600 font-normal">Buscando dados...</span>
                )}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  name="cnpj"
                  value={formData.cnpj}
                  onChange={handleChange}
                  placeholder="00.000.000/0000-00"
                  maxLength={18}
                  className="flex-1 px-4 py-2.5 border-2 border-blue-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] text-base font-medium"
                  required
                />
                <button
                  type="button"
                  onClick={() => {
                    const cnpjLimpo = formData.cnpj.replace(/\D/g, '');
                    if (cnpjLimpo.length === 14) {
                      buscarDadosCNPJ(formData.cnpj);
                    } else {
                      setError('Por favor, digite um CNPJ válido (14 dígitos) antes de buscar');
                    }
                  }}
                  disabled={loadingCNPJ || formData.cnpj.replace(/\D/g, '').length !== 14}
                  className="px-6 py-2.5 bg-[#2c5282] text-white rounded-lg font-semibold hover:bg-[#2a4f7a] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 whitespace-nowrap"
                >
                  {loadingCNPJ ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      <span>Buscando...</span>
                    </>
                  ) : (
                    <>
                      <span>🔍</span>
                      <span>Buscar</span>
                    </>
                  )}
                </button>
              </div>
              <p className="mt-2 text-xs text-blue-700 font-medium">
                💡 Digite o CNPJ e clique em "Buscar", aguarde todos os dados serão preenchidos automaticamente, exceto o REGIME TRIBUTÁRIO.
              </p>
            </div>

            {/* Nome da Empresa - Preenchido automaticamente após buscar CNPJ */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Nome da Empresa <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="nomeEmpresa"
                value={formData.nomeEmpresa}
                onChange={handleChange}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282]"
                required
              />
              {formData.razaoSocial && formData.razaoSocial !== formData.nomeEmpresa && (
                <p className="mt-1 text-xs text-slate-500">
                  Razão Social: {formData.razaoSocial}
                </p>
              )}
            </div>

            {/* CNAE Principal e Descrição */}
            <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    CNAE Principal <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="cnaePrincipal"
                    value={formData.cnaePrincipal}
                    onChange={handleChange}
                    placeholder="0000-0/00"
                    maxLength={10}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Descrição do CNAE Principal
                  </label>
                  <div className="w-full px-4 py-2 border border-slate-300 rounded-lg bg-white min-h-[42px] flex items-center">
                    {loadingCNAEPrincipal ? (
                      <div className="flex items-center gap-2 text-slate-500">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-[#2c5282]"></div>
                        <span className="text-sm">Buscando descrição...</span>
                      </div>
                    ) : (
                      <span className={`text-sm ${formData.cnaePrincipalDescricao ? 'text-slate-700' : 'text-slate-400 italic'}`}>
                        {formData.cnaePrincipalDescricao || 'A descrição aparecerá automaticamente ao preencher o código'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* CNAE Secundários - Múltiplos */}
            <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-sm font-semibold text-slate-700">Atividades Secundárias</h4>
                <button
                  type="button"
                  onClick={adicionarCNAESecundario}
                  className="flex items-center gap-2 px-3 py-1.5 bg-[#2c5282] text-white rounded-lg text-sm font-medium hover:bg-[#2a4f7a] transition-colors"
                >
                  <span className="text-lg">+</span>
                  <span>Adicionar</span>
                </button>
              </div>

              {(formData.cnaeSecundarios || []).length === 0 ? (
                <p className="text-sm text-slate-500 italic text-center py-4">
                  Nenhuma atividade secundária cadastrada. Clique em "+ Adicionar" para incluir.
                </p>
              ) : (
                <div className="space-y-4">
                  {formData.cnaeSecundarios?.map((cnae, index) => (
                    <div key={index} className="bg-white rounded-lg p-4 border border-slate-200">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-2">
                            CNAE Secundário {index + 1}
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={cnae.codigo}
                              onChange={(e) => atualizarCNAESecundario(index, e.target.value)}
                              placeholder="0000-0/00"
                              maxLength={10}
                              className="flex-1 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282]"
                            />
                            {(formData.cnaeSecundarios || []).length > 0 && (
                              <button
                                type="button"
                                onClick={() => removerCNAESecundario(index)}
                                className="px-3 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors"
                                title="Remover atividade"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-2">
                            Descrição do CNAE Secundário {index + 1}
                          </label>
                          <div className="w-full px-4 py-2 border border-slate-300 rounded-lg bg-white min-h-[42px] flex items-center">
                            {loadingCNAESecundarios[index] ? (
                              <div className="flex items-center gap-2 text-slate-500">
                                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-[#2c5282]"></div>
                                <span className="text-sm">Buscando descrição...</span>
                              </div>
                            ) : (
                              <span className={`text-sm ${cnae.descricao ? 'text-slate-700' : 'text-slate-400 italic'}`}>
                                {cnae.descricao || 'A descrição aparecerá automaticamente ao preencher o código'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Regime Tributário */}
        <div className="border-b border-slate-200 pb-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">Regime Tributário</h3>
          
          {/* Alerta sobre regime tributário */}
          <div className="mb-4 p-3 bg-yellow-50 border-l-4 border-yellow-400 rounded-r-lg">
            <div className="flex items-start gap-2">
              <span className="text-yellow-600 text-lg">⚠️</span>
              <div className="flex-1">
                <p className="text-sm font-semibold text-yellow-800 mb-1">
                  Atenção: Regime Tributário não possui integração automática
                </p>
                <p className="text-xs text-yellow-700">
                  O regime tributário não está disponível nas APIs públicas. Por favor, selecione manualmente o regime correto da empresa.
                </p>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Regime Tributário <span className="text-red-500">*</span>
            </label>
            <select
              name="regimeTributario"
              value={formData.regimeTributario}
              onChange={handleChange}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282]"
              required
            >
              <option value="Simples Nacional">Simples Nacional</option>
              <option value="Lucro Presumido">Lucro Presumido</option>
              <option value="Lucro Real">Lucro Real</option>
              <option value="MEI">MEI</option>
            </select>
          </div>
        </div>

        {/* Localização */}
        <div className="border-b border-slate-200 pb-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">Localização</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Município <span className="text-red-500">*</span>
                {loadingMunicipios && (
                  <span className="ml-2 text-xs text-blue-600 font-normal">Carregando municípios...</span>
                )}
              </label>
              {formData.endereco.estado ? (
                <select
                  name="endereco.municipio"
                  value={formData.endereco.municipio}
                  onChange={handleChange}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282]"
                  required
                  disabled={loadingMunicipios}
                >
                  <option value="">
                    {loadingMunicipios ? 'Carregando municípios...' : 'Selecione o município'}
                  </option>
                  {municipios.map((municipio) => (
                    <option key={municipio.id} value={municipio.nome}>
                      {municipio.nome}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  name="endereco.municipio"
                  value={formData.endereco.municipio}
                  onChange={handleChange}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] bg-slate-100"
                  placeholder="Selecione o estado primeiro"
                  required
                  disabled
                />
              )}
              {!formData.endereco.estado && (
                <p className="mt-1 text-xs text-slate-500">
                  Selecione o estado para carregar os municípios
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Estado <span className="text-red-500">*</span>
              </label>
              <select
                name="endereco.estado"
                value={formData.endereco.estado}
                onChange={handleChange}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282]"
                required
              >
                <option value="">Selecione</option>
                <option value="AC">Acre</option>
                <option value="AL">Alagoas</option>
                <option value="AP">Amapá</option>
                <option value="AM">Amazonas</option>
                <option value="BA">Bahia</option>
                <option value="CE">Ceará</option>
                <option value="DF">Distrito Federal</option>
                <option value="ES">Espírito Santo</option>
                <option value="GO">Goiás</option>
                <option value="MA">Maranhão</option>
                <option value="MT">Mato Grosso</option>
                <option value="MS">Mato Grosso do Sul</option>
                <option value="MG">Minas Gerais</option>
                <option value="PA">Pará</option>
                <option value="PB">Paraíba</option>
                <option value="PR">Paraná</option>
                <option value="PE">Pernambuco</option>
                <option value="PI">Piauí</option>
                <option value="RJ">Rio de Janeiro</option>
                <option value="RN">Rio Grande do Norte</option>
                <option value="RS">Rio Grande do Sul</option>
                <option value="RO">Rondônia</option>
                <option value="RR">Roraima</option>
                <option value="SC">Santa Catarina</option>
                <option value="SP">São Paulo</option>
                <option value="SE">Sergipe</option>
                <option value="TO">Tocantins</option>
              </select>
            </div>
          </div>
        </div>

        {/* Botões */}
        <div className="flex justify-end gap-4 pt-4">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-6 py-2 border border-slate-300 text-slate-700 rounded-lg font-medium hover:bg-slate-50 transition-colors"
            >
              Cancelar
            </button>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-6 py-2 bg-[#2c5282] text-white rounded-lg font-medium hover:bg-[#2a4f7a] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? 'Salvando...' : initialData ? 'Atualizar' : 'Cadastrar'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CompanyForm;

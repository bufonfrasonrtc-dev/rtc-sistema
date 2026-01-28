import React, { useState, useEffect } from 'react';
import DataTable from './DataTable';
import SuppliersDashboard from './SuppliersDashboard';
import { Column } from '../types';
import { getStoredToken } from '../services/authService';
import { useCompany } from '../contexts/CompanyContext';
import { API_URL } from '../config';

const SuppliersTable: React.FC = () => {
  const { selectedCompany, loading: companiesLoading } = useCompany();
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validationProgress, setValidationProgress] = useState<{ atual: number; total: number } | null>(null);
  const [consultingCNAE, setConsultingCNAE] = useState(false);
  const [cnaeProgress, setCnaeProgress] = useState<{ atual: number; total: number } | null>(null);
  const [showDashboard, setShowDashboard] = useState(false);

  const columns: Column[] = [
    { key: 'nome', label: 'Nome do Fornecedor', type: 'text' },
    { key: 'cnpj', label: 'CNPJ', type: 'text' },
    { key: 'cpf', label: 'CPF', type: 'text' },
    { key: 'cnaePrincipalDescricao', label: 'Atividade Principal', type: 'text' },
    { key: 'optanteSimplesNacional', label: 'Simples Nacional', type: 'status' },
  ];

  useEffect(() => {
    if (selectedCompany) {
      loadSuppliers();
    } else {
      setSuppliers([]);
      setLoading(false);
    }
  }, [selectedCompany]);

  const loadSuppliers = async () => {
    if (!selectedCompany) return;

    setLoading(true);
    setError('');

    try {
      const token = getStoredToken();
      if (!token) {
        setError('Você precisa estar autenticado');
        setLoading(false);
        return;
      }

      const response = await fetch(`${API_URL}/suppliers?companyId=${selectedCompany.id}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao carregar fornecedores');
      }

      const data = await response.json();
      
      // Transformar dados do banco para formato da tabela
      const formattedData = data.map((supplier: any, index: number) => {
        try {
          return {
            id: supplier.id,
            nome: supplier.nome || '-',
            cnpj: supplier.cnpj || '-',
            cpf: supplier.cpf || '-',
            cnaePrincipal: supplier.cnaePrincipal || null,
            cnaePrincipalDescricao: supplier.cnaePrincipalDescricao || '-',
            optanteSimplesNacional: supplier.optanteSimplesNacional || null,
          };
        } catch (mapError: any) {
          console.error(`Erro ao formatar fornecedor ${index}:`, mapError, supplier);
          return null;
        }
      }).filter((item: any) => item !== null); // Remover itens nulos

      setSuppliers(formattedData);
    } catch (err: any) {
      console.error('❌ Erro ao carregar fornecedores:', err);
      setError('Erro ao carregar fornecedores: ' + err.message);
      setSuppliers([]);
    } finally {
      setLoading(false);
    }
  };

  const handleValidateSimplesNacional = async () => {
    if (!selectedCompany) {
      console.error('[Validar Simples] Nenhuma empresa selecionada');
      return;
    }

    const suppliersComCnpj = suppliers.filter(s => s.cnpj && s.cnpj !== '-');
    
    if (suppliersComCnpj.length === 0) {
      alert('Nenhum fornecedor com CNPJ encontrado para validar.');
      return;
    }

    if (!window.confirm(`Deseja validar o Simples Nacional de ${suppliersComCnpj.length} fornecedor(es) com CNPJ?\n\nEsta operação pode levar alguns minutos devido ao rate limiting da API SERPRO.`)) {
      return;
    }

    console.log('[Validar Simples] Iniciando validação...', {
      companyId: selectedCompany.id,
      totalFornecedores: suppliersComCnpj.length
    });

    setValidating(true);
    setError('');
    setValidationProgress({ atual: 0, total: suppliersComCnpj.length });

    try {
      const token = getStoredToken();
      if (!token) {
        console.error('[Validar Simples] Token não encontrado');
        setError('Você precisa estar autenticado');
        setValidating(false);
        setValidationProgress(null);
        return;
      }

      console.log('[Validar Simples] Iniciando validação com job tracking...', {
        url: `${API_URL}/suppliers/consultar-simples-nacional-lote`,
        companyId: selectedCompany.id
      });

      // Iniciar validação (retorna jobId)
      const response = await fetch(`${API_URL}/suppliers/consultar-simples-nacional-lote`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ companyId: selectedCompany.id })
      });

      if (!response.ok) {
        let errorData;
        try {
          errorData = await response.json();
        } catch (e) {
          const textError = await response.text();
          throw new Error(`Erro HTTP ${response.status}: ${textError || response.statusText}`);
        }
        console.error('[Validar Simples] Erro na resposta:', errorData);
        throw new Error(errorData.error || errorData.message || 'Erro ao validar Simples Nacional');
      }

      const { jobId } = await response.json();
      console.log(`[Validar Simples] Validação iniciada. Job ID: ${jobId}`);

      // Polling do status com cache busting
      const pollInterval = setInterval(async () => {
        try {
          const statusResponse = await fetch(`${API_URL}/suppliers/consultar-simples-nacional-lote/status/${jobId}?_t=${Date.now()}`, {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Cache-Control': 'no-cache, no-store, must-revalidate',
              'Pragma': 'no-cache'
            }
          });

          if (!statusResponse.ok) {
            throw new Error('Erro ao consultar status');
          }

          const status = await statusResponse.json();
          console.log('[Validar Simples] Status atualizado:', status);
          
          // Atualizar progresso
          setValidationProgress({
            atual: status.atual || 0,
            total: status.total || suppliersComCnpj.length
          });

          // Se concluído ou erro, parar polling
          if (status.status === 'completed' || status.status === 'error') {
            clearInterval(pollInterval);
            setValidating(false);
            
            if (status.status === 'completed') {
              console.log(`[Validar Simples] Validação concluída: ${status.processados} processados, ${status.atualizados} atualizados, ${status.erros} erros`);
              
              // Recarregar lista
              await loadSuppliers();
              
              alert(`✓ Validação concluída!\n\n✅ Processados com sucesso: ${status.processados}\n📝 Atualizados no banco: ${status.atualizados}\n❌ Erros: ${status.erros}\n📊 Total consultado: ${status.total}`);
            } else {
              throw new Error(status.error || 'Erro na validação');
            }
          }
        } catch (pollError: any) {
          console.error('[Validar Simples] Erro ao consultar status:', pollError);
          clearInterval(pollInterval);
          setValidating(false);
          setError('Erro ao consultar progresso: ' + pollError.message);
          alert('Erro ao consultar progresso: ' + pollError.message);
        }
      }, 1000); // Polling a cada 1 segundo (mais rápido que ProductsTable)
    } catch (err: any) {
      console.error('[Validar Simples] Erro capturado:', err);
      
      let errorMessage = 'Erro desconhecido';
      if (err.name === 'AbortError') {
        errorMessage = 'Timeout: A validação demorou mais de 5 minutos. Tente novamente com menos fornecedores.';
      } else if (err.message) {
        errorMessage = err.message;
      } else if (typeof err === 'string') {
        errorMessage = err;
      }
      
      setError('Erro ao validar Simples Nacional: ' + errorMessage);
      alert('Erro ao validar Simples Nacional: ' + errorMessage);
    } finally {
      console.log('[Validar Simples] Finalizando validação');
      setValidating(false);
      setValidationProgress(null);
    }
  };

  const handleConsultarCNAE = async () => {
    if (!selectedCompany) {
      console.error('[Consultar CNAE] Nenhuma empresa selecionada');
      return;
    }

    const suppliersSemCNAE = suppliers.filter(s => 
      s.cnpj && 
      s.cnpj !== '-' && 
      (!s.cnaePrincipal || s.cnaePrincipal === '-')
    );
    
    if (suppliersSemCNAE.length === 0) {
      alert('Todos os fornecedores com CNPJ já possuem Atividade Principal cadastrada.');
      return;
    }

    if (!window.confirm(`Deseja consultar a Atividade Principal (CNAE) de ${suppliersSemCNAE.length} fornecedor(es) com CNPJ?\n\nEsta operação pode levar alguns minutos devido ao rate limiting da API.`)) {
      return;
    }

    console.log('[Consultar CNAE] Iniciando consulta...', {
      companyId: selectedCompany.id,
      totalFornecedores: suppliersSemCNAE.length
    });

    setConsultingCNAE(true);
    setError('');
    setCnaeProgress({ atual: 0, total: suppliersSemCNAE.length });

    try {
      const token = getStoredToken();
      if (!token) {
        console.error('[Consultar CNAE] Token não encontrado');
        setError('Você precisa estar autenticado');
        setConsultingCNAE(false);
        setCnaeProgress(null);
        return;
      }

      console.log('[Consultar CNAE] Iniciando consulta com job tracking...', {
        url: `${API_URL}/suppliers/consultar-cnae-lote`,
        companyId: selectedCompany.id
      });

      // Iniciar consulta (retorna jobId)
      const response = await fetch(`${API_URL}/suppliers/consultar-cnae-lote`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ companyId: selectedCompany.id })
      });

      if (!response.ok) {
        let errorData;
        try {
          errorData = await response.json();
        } catch (e) {
          const textError = await response.text();
          throw new Error(`Erro HTTP ${response.status}: ${textError || response.statusText}`);
        }
        console.error('[Consultar CNAE] Erro na resposta:', errorData);
        throw new Error(errorData.error || errorData.message || 'Erro ao consultar CNAE');
      }

      const { jobId } = await response.json();
      console.log(`[Consultar CNAE] Consulta iniciada. Job ID: ${jobId}`);

      // Polling do status
      const pollInterval = setInterval(async () => {
        try {
          const statusResponse = await fetch(`${API_URL}/suppliers/consultar-cnae-lote/status/${jobId}?_t=${Date.now()}`, {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Cache-Control': 'no-cache, no-store, must-revalidate',
              'Pragma': 'no-cache'
            }
          });

          if (!statusResponse.ok) {
            throw new Error('Erro ao consultar status');
          }

          const status = await statusResponse.json();
          console.log('[Consultar CNAE] Status atualizado:', status);
          
          // Atualizar progresso
          setCnaeProgress({
            atual: status.atual || 0,
            total: status.total || suppliersSemCNAE.length
          });

          // Se concluído ou erro, parar polling
          if (status.status === 'completed' || status.status === 'error') {
            clearInterval(pollInterval);
            setConsultingCNAE(false);
            
            if (status.status === 'completed') {
              console.log(`[Consultar CNAE] Consulta concluída: ${status.processados} processados, ${status.atualizados} atualizados, ${status.erros} erros`);
              
              // Recarregar lista
              await loadSuppliers();
              
              alert(`✓ Consulta de CNAE concluída!\n\n✅ Processados com sucesso: ${status.processados}\n📝 Atualizados no banco: ${status.atualizados}\n❌ Erros: ${status.erros}\n📊 Total consultado: ${status.total}`);
            } else {
              throw new Error(status.error || 'Erro na consulta');
            }
          }
        } catch (pollError: any) {
          console.error('[Consultar CNAE] Erro ao consultar status:', pollError);
          clearInterval(pollInterval);
          setConsultingCNAE(false);
          setError('Erro ao consultar progresso: ' + pollError.message);
          alert('Erro ao consultar progresso: ' + pollError.message);
        }
      }, 1000); // Polling a cada 1 segundo
    } catch (err: any) {
      console.error('[Consultar CNAE] Erro capturado:', err);
      
      let errorMessage = 'Erro desconhecido';
      if (err.name === 'AbortError') {
        errorMessage = 'Timeout: A consulta demorou mais de 5 minutos. Tente novamente com menos fornecedores.';
      } else if (err.message) {
        errorMessage = err.message;
      } else if (typeof err === 'string') {
        errorMessage = err;
      }
      
      setError('Erro ao consultar CNAE: ' + errorMessage);
      alert('Erro ao consultar CNAE: ' + errorMessage);
    } finally {
      console.log('[Consultar CNAE] Finalizando consulta');
      setConsultingCNAE(false);
      setCnaeProgress(null);
    }
  };

  const handleDeleteSuppliers = async () => {
    if (!selectedCompany) return;

    if (!window.confirm(`Tem certeza que deseja apagar TODOS os fornecedores desta empresa?\n\nEsta ação não pode ser desfeita e irá deletar ${suppliers.length} fornecedor(es).`)) {
      return;
    }

    setDeleting(true);
    setError('');

    try {
      const token = getStoredToken();
      if (!token) {
        setError('Você precisa estar autenticado');
        return;
      }

      const response = await fetch(`${API_URL}/suppliers?companyId=${selectedCompany.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao deletar fornecedores');
      }

      const data = await response.json();
      
      // Recarregar lista (vai estar vazia agora)
      await loadSuppliers();
      
      alert(`✓ ${data.deleted} fornecedor(es) deletado(s) com sucesso!`);
    } catch (err: any) {
      setError('Erro ao deletar fornecedores: ' + err.message);
      alert('Erro ao deletar fornecedores: ' + err.message);
    } finally {
      setDeleting(false);
    }
  };

  if (companiesLoading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2c5282]"></div>
        <p className="mt-4 text-slate-500">Carregando empresas...</p>
      </div>
    );
  }

  if (!selectedCompany) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
        <p className="text-slate-500 text-lg mb-2">Nenhuma empresa selecionada.</p>
        <p className="text-slate-400 text-sm">
          Selecione uma empresa no seletor acima para visualizar os fornecedores.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Informação da Empresa */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <p className="text-sm font-semibold text-blue-900 mb-1">Empresa Ativa:</p>
        <p className="text-lg font-bold text-blue-700">
          {selectedCompany.nomeEmpresa || selectedCompany.razaoSocial || 'N/A'}
        </p>
        <p className="text-sm text-blue-600">CNPJ: {selectedCompany.cnpj}</p>
      </div>

      {/* Mensagem de erro */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          {error}
        </div>
      )}

      {/* Tabela de Fornecedores */}
      {selectedCompany && (
        loading ? (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2c5282]"></div>
            <p className="mt-4 text-slate-500">Carregando fornecedores...</p>
          </div>
        ) : suppliers.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
            <p className="text-slate-500 text-lg mb-2">Nenhum fornecedor importado ainda.</p>
            <p className="text-slate-400 text-sm">
              Vá em <strong>Processamento → Input de Dados</strong> para importar fornecedores do SPED Fiscal (Registro 0150).
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm font-semibold text-slate-700">
                    Total de fornecedores: <span className="text-[#2c5282] font-bold">{suppliers.length}</span>
                  </p>
                  {suppliers.filter(s => s.cnpj && s.cnpj !== '-').length > 0 && (
                    <p className="text-xs text-slate-500 mt-1">
                      {suppliers.filter(s => s.cnpj && s.cnpj !== '-').length} com CNPJ para validar
                    </p>
                  )}
                </div>
                <div className="flex gap-3 flex-wrap">
                  <button
                    onClick={() => setShowDashboard(true)}
                    disabled={loading || suppliers.length === 0}
                    className="px-6 py-2 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg flex items-center gap-2"
                    title="Visualizar dashboard com gráficos e estatísticas"
                  >
                    📊 Visualizar Dashboard
                  </button>
                  <button
                    onClick={handleValidateSimplesNacional}
                    disabled={validating || loading || suppliers.filter(s => s.cnpj && s.cnpj !== '-').length === 0}
                    className="px-6 py-2 bg-green-600 text-white rounded-lg font-bold hover:bg-green-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg flex items-center gap-2"
                  >
                    {validating ? (
                      <>
                        <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        {validationProgress ? `Validando... ${validationProgress.atual}/${validationProgress.total}` : 'Validando...'}
                      </>
                    ) : (
                      <>
                        ✅ Validar Simples Nacional
                      </>
                    )}
                  </button>
                  <button
                    onClick={handleConsultarCNAE}
                    disabled={consultingCNAE || loading || suppliers.filter(s => s.cnpj && s.cnpj !== '-' && (!s.cnaePrincipal || s.cnaePrincipal === '-')).length === 0}
                    className="px-6 py-2 bg-purple-600 text-white rounded-lg font-bold hover:bg-purple-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg flex items-center gap-2"
                    title="Consultar Atividade Principal (CNAE) dos fornecedores com CNPJ"
                  >
                    {consultingCNAE ? (
                      <>
                        <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        {cnaeProgress ? `Consultando... ${cnaeProgress.atual}/${cnaeProgress.total}` : 'Consultando...'}
                      </>
                    ) : (
                      <>
                        🔍 Consultar Atividade Principal
                      </>
                    )}
                  </button>
                  <button
                    onClick={handleDeleteSuppliers}
                    disabled={deleting || loading || validating || consultingCNAE}
                    className="px-6 py-2 bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg flex items-center gap-2"
                  >
                    {deleting ? (
                      <>
                        <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        Deletando...
                      </>
                    ) : (
                      <>
                        🗑️ Apagar Todos os Fornecedores
                      </>
                    )}
                  </button>
                </div>
              </div>
              {validationProgress && (
                <div className="mt-3">
                  <div className="w-full bg-slate-200 rounded-full h-2">
                    <div 
                      className="bg-green-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${(validationProgress.atual / validationProgress.total) * 100}%` }}
                    ></div>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 text-center">
                    Processando {validationProgress.atual} de {validationProgress.total} fornecedores...
                  </p>
                </div>
              )}
              {cnaeProgress && (
                <div className="mt-3">
                  <div className="w-full bg-slate-200 rounded-full h-2">
                    <div 
                      className="bg-purple-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${(cnaeProgress.atual / cnaeProgress.total) * 100}%` }}
                    ></div>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 text-center">
                    Consultando CNAE: {cnaeProgress.atual} de {cnaeProgress.total} fornecedores...
                  </p>
                </div>
              )}
            </div>
            <DataTable 
              columns={columns} 
              data={suppliers} 
              moduleTitle="Regimes Tributários dos Fornecedores"
            />
          </div>
        )
        )
      }

      {/* Modal do Dashboard */}
      {showDashboard && (
        <SuppliersDashboard 
          suppliers={suppliers}
          onClose={() => setShowDashboard(false)}
        />
      )}
    </div>
  );
};

export default SuppliersTable;

import React, { useState, useEffect, useRef } from 'react';
import DataTable from './DataTable';
import { Column } from '../types';
import { getStoredToken } from '../services/authService';
import { useCompany } from '../contexts/CompanyContext';
import DescricaoReduzidaPreferencesModal from './DescricaoReduzidaPreferencesModal';
import { API_URL } from '../config';

const ProductsTable: React.FC = () => {
  const { selectedCompany, loading: companiesLoading } = useCompany();
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [validating, setValidating] = useState(false);
  // ✅ OTIMIZAÇÃO: Controlar requisições duplicadas
  const loadingRef = useRef(false);
  const lastCompanyIdRef = useRef<string | null>(null);
  const [validationProgress, setValidationProgress] = useState<{
    progress: number;
    total: number;
    validated: number;
    errors: number;
    processedNcms: number;
    elapsedTime?: number;
    estimatedRemaining?: number;
  } | null>(null);
  const [showPreferencesModal, setShowPreferencesModal] = useState(false);
  const [preferencesData, setPreferencesData] = useState<{
    descricoes_reduzidas: Array<{ descricao_reduzida: string; count: number }>;
    pendingNcmsCount: number;
  } | null>(null);

  const columns: Column[] = [
    { key: 'cod_item', label: 'Código Item', type: 'text' },      // #02
    { key: 'descr_item', label: 'Produto', type: 'text' },         // #03
    { key: 'unid_inv', label: 'Unidade', type: 'text' },           // #06
    { key: 'cod_ncm', label: 'NCM', type: 'text' },                // #08
    { key: 'aliq_icms', label: 'Alíq. ICMS', type: 'percent' },    // #12
    // Campos de Tributação RTC
    { key: 'cst', label: 'CST', type: 'text' },
    { key: 'cclass_trib', label: 'CClass Trib', type: 'text' },
    { key: 'descricao_reduzida', label: 'Descrição Tributária', type: 'text' },
    { key: 'reducao_ibs', label: 'Redução IBS %', type: 'percent' },
    { key: 'reducao_cbs', label: 'Redução CBS %', type: 'percent' },
    { key: 'anexo', label: 'Anexo', type: 'text' },
    { key: 'tipo', label: 'Tipo', type: 'text' },
    { key: 'legislacao', label: 'Legislação', type: 'text' },
    { key: 'hiperlink', label: 'Hiperlink', type: 'text' },
  ];

  useEffect(() => {
    const companyId = selectedCompany?.id;
    
    // ✅ OTIMIZAÇÃO: Só recarregar se o ID realmente mudou e não está carregando
    if (companyId && companyId !== lastCompanyIdRef.current && !loadingRef.current) {
      lastCompanyIdRef.current = companyId;
      loadProducts();
    } else if (!companyId) {
      setProducts([]);
      setLoading(false);
      lastCompanyIdRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompany?.id]);

  const loadProducts = async (forceRefresh = false) => {
    if (!selectedCompany) return;
    
    // ✅ OTIMIZAÇÃO: Evitar requisições duplicadas
    if (loadingRef.current && !forceRefresh) {
      console.log('[ProductsTable] ⚠️ Requisição já em andamento, ignorando...');
      return;
    }

    loadingRef.current = true;
    setLoading(true);
    setError('');

    try {
      const token = getStoredToken();
      if (!token) {
        setError('Você precisa estar autenticado');
        setLoading(false);
        loadingRef.current = false;
        return;
      }

      // ✅ OTIMIZAÇÃO: Cache busting para evitar cache do navegador
      const cacheBuster = forceRefresh ? `&_t=${Date.now()}` : '';
      const response = await fetch(`${API_URL}/products?companyId=${selectedCompany.id}${cacheBuster}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao carregar produtos');
      }

      const data = await response.json();
      
      // ✅ OTIMIZAÇÃO: Logs reduzidos (apenas quando forçar refresh)
      if (forceRefresh) {
        console.log('[ProductsTable] Produtos recebidos:', data.length, 'produtos');
      }
      
      // Transformar dados do banco para formato da tabela
      const formattedData = data.map((product: any) => ({
        id: product.id,
        cod_item: product.cod_item || '-',      // #02
        descr_item: product.descr_item || '-', // #03
        unid_inv: product.unid_inv || '-',      // #06
        cod_ncm: product.cod_ncm || '-',        // #08
        aliq_icms: product.aliq_icms || 0,      // #12
        // Campos de Tributação RTC - TODOS OS CAMPOS
        cst: product.cst || '-',
        cclass_trib: product.cclass_trib || '-',
        descricao_reduzida: product.descricao_reduzida || '-',
        reducao_ibs: product.reducao_ibs !== null && product.reducao_ibs !== undefined ? product.reducao_ibs : null,
        reducao_cbs: product.reducao_cbs !== null && product.reducao_cbs !== undefined ? product.reducao_cbs : null,
        anexo: product.anexo || '-',
        tipo: product.tipo || '-',
        legislacao: product.legislacao || '-',
        hiperlink: product.hiperlink || '-',
      }));

      if (forceRefresh) {
        console.log('[ProductsTable] Produtos formatados:', formattedData.length, 'produtos');
      }
      
      setProducts(formattedData);
    } catch (err: any) {
      setError('Erro ao carregar produtos: ' + err.message);
      setProducts([]);
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  };
  
  // ✅ Função para recarregar forçando cache bust
  const handleRefresh = async () => {
    console.log('[ProductsTable] 🔄 Recarregando produtos (forçando atualização)...');
    await loadProducts(true);
  };

  const handleValidateAllProducts = async () => {
    if (!selectedCompany) return;

    if (!window.confirm(`Deseja validar TODOS os produtos desta empresa que têm NCM mas não têm dados de tributação?\n\nEsta operação será processada em paralelo para maior velocidade.\n\n⚠️ ATENÇÃO: Esta operação pode levar vários minutos dependendo da quantidade de produtos.`)) {
      return;
    }

    setValidating(true);
    setError('');
    setValidationProgress(null);

    try {
      const token = getStoredToken();
      if (!token) {
        setError('Você precisa estar autenticado');
        return;
      }

      console.log('🔄 Iniciando validação em lote...');
      console.log(`📅 Timestamp: ${new Date().toISOString()}`);
      console.log(`🏢 Empresa: ${selectedCompany.name} (ID: ${selectedCompany.id})`);
      console.log('📤 Enviando requisição para /api/products/validate-all...');

      // Iniciar validação
      const response = await fetch(`${API_URL}/products/validate-all`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ companyId: selectedCompany.id })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao iniciar validação');
      }

      const { jobId } = await response.json();
      console.log(`✅ Validação iniciada. Job ID: ${jobId}`);

      // ✅ OTIMIZAÇÃO: Polling do status com cache busting e headers de no-cache
      const pollInterval = setInterval(async () => {
        try {
          const statusResponse = await fetch(`${API_URL}/products/validate-all/status/${jobId}?_t=${Date.now()}`, {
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
          
          // Atualizar progresso
          setValidationProgress({
            progress: status.progress || 0,
            total: status.total || 0,
            validated: status.validated || 0,
            errors: status.errors || 0,
            processedNcms: status.processedNcms || 0,
            elapsedTime: status.elapsedTime,
            estimatedRemaining: status.estimatedRemaining
          });

          // Se concluído, erro ou pendente popup global, parar polling
          if (status.status === 'completed' || status.status === 'error' || status.status === 'PENDENTE_POPUP_GLOBAL') {
            clearInterval(pollInterval);
            setValidating(false);
            
            if (status.status === 'completed') {
              console.log(`✅ Validação concluída: ${status.validated} produtos validados, ${status.errors} erros`);
              alert(`✓ ${status.validated} produto(s) validado(s) com sucesso!\n${status.errors > 0 ? `⚠ ${status.errors} produto(s) com erro.` : ''}`);
              
              // Recarregar lista (forçar atualização)
              await loadProducts(true);
            } else if (status.status === 'PENDENTE_POPUP_GLOBAL') {
              // Abrir modal de preferências
              console.log(`📋 Validação pendente: ${status.pendingNcmsCount} NCM(s) requerem escolha de preferências`);
              setPreferencesData({
                descricoes_reduzidas: status.descricoes_reduzidas || [],
                pendingNcmsCount: status.pendingNcmsCount || 0
              });
              setShowPreferencesModal(true);
            } else {
              throw new Error(status.error || 'Erro na validação');
            }
          }
        } catch (pollError: any) {
          console.error('Erro ao consultar status:', pollError);
          clearInterval(pollInterval);
          setValidating(false);
          setError('Erro ao consultar progresso: ' + pollError.message);
        }
      }, 2000); // Polling a cada 2 segundos

      // Timeout de segurança (15 minutos)
      setTimeout(() => {
        clearInterval(pollInterval);
        if (validating) {
          setValidating(false);
          setError('Timeout: A validação demorou mais de 15 minutos');
        }
      }, 15 * 60 * 1000);

    } catch (err: any) {
      console.error(`❌ Erro:`, err);
      setError('Erro ao validar produtos: ' + err.message);
      alert('Erro ao validar produtos: ' + err.message);
      setValidating(false);
      setValidationProgress(null);
    }
  };

  const handleDeleteProducts = async () => {
    if (!selectedCompany) return;

    if (!window.confirm(`Tem certeza que deseja apagar TODOS os produtos desta empresa?\n\nEsta ação não pode ser desfeita e irá deletar ${products.length} produto(s).`)) {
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

      const response = await fetch(`${API_URL}/products?companyId=${selectedCompany.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao deletar produtos');
      }

      const data = await response.json();
      
      // Recarregar lista (vai estar vazia agora)
      await loadProducts();
      
      alert(`✓ ${data.deleted} produto(s) deletado(s) com sucesso!`);
    } catch (err: any) {
      setError('Erro ao deletar produtos: ' + err.message);
      alert('Erro ao deletar produtos: ' + err.message);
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
          Selecione uma empresa no seletor acima para visualizar os produtos.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 w-full max-w-full overflow-hidden">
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

      {/* Tabela de Produtos */}
      {loading ? (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2c5282]"></div>
            <p className="mt-4 text-slate-500">Carregando produtos...</p>
          </div>
        ) : products.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
            <p className="text-slate-500 text-lg mb-2">Nenhum produto importado ainda.</p>
            <p className="text-slate-400 text-sm">
              Vá em <strong>Processamento → Input de Dados</strong> para importar produtos do SPED Fiscal (Registro 0200).
            </p>
          </div>
        ) : (
          <div className="flex flex-col xl:flex-row gap-4">
            {/* Botões à esquerda em coluna vertical */}
            <div className="flex-shrink-0 w-full xl:w-64 space-y-3">
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 xl:sticky xl:top-4">
                <p className="text-sm font-semibold text-slate-700 mb-4">
                  Total de produtos: <span className="text-[#2c5282] font-bold">{products.length}</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-1 gap-2">
                  <button
                    onClick={handleRefresh}
                    disabled={loading}
                    className="w-full px-4 py-3 bg-slate-500 text-white rounded-lg font-semibold hover:bg-slate-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg flex items-center justify-center gap-2 text-sm"
                    title="Recarregar produtos (limpar cache)"
                  >
                    {loading ? (
                      <>
                        <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        <span className="hidden sm:inline">Carregando...</span>
                      </>
                    ) : (
                      <>
                        🔄 <span className="hidden sm:inline">Recarregar</span>
                      </>
                    )}
                  </button>
                  <button
                    onClick={handleValidateAllProducts}
                    disabled={validating || loading}
                    className="w-full px-4 py-3 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg flex items-center justify-center gap-2 text-sm"
                  >
                    {validating ? (
                      <>
                        <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        <span className="hidden sm:inline">Validando...</span>
                      </>
                    ) : (
                      <>
                        ✅ <span className="hidden sm:inline">Validar Todos</span>
                      </>
                    )}
                  </button>
                  <button
                    onClick={handleDeleteProducts}
                    disabled={deleting || loading}
                    className="w-full px-4 py-3 bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg flex items-center justify-center gap-2 text-sm"
                  >
                    {deleting ? (
                      <>
                        <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        <span className="hidden sm:inline">Deletando...</span>
                      </>
                    ) : (
                      <>
                        🗑️ <span className="hidden sm:inline">Apagar Todos</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
            
            {/* Conteúdo principal com tabela */}
            <div className="flex-1 min-w-0 space-y-4" style={{ width: '100%', maxWidth: '100%' }}>
            
            {/* Barra de Progresso da Validação */}
            {validating && validationProgress && (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-700">
                      Validando produtos...
                    </span>
                    <span className="text-slate-600">
                      {validationProgress.progress}%
                    </span>
                  </div>
                  
                  {/* Barra de progresso */}
                  <div className="w-full bg-slate-200 rounded-full h-3">
                    <div 
                      className="bg-blue-600 h-3 rounded-full transition-all duration-300"
                      style={{ width: `${validationProgress.progress}%` }}
                    ></div>
                  </div>
                  
                  {/* Estatísticas */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <p className="text-slate-500">NCMs Processados</p>
                      <p className="font-bold text-slate-700">
                        {validationProgress.processedNcms} / {validationProgress.total}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Produtos Validados</p>
                      <p className="font-bold text-green-600">
                        {validationProgress.validated}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Erros</p>
                      <p className="font-bold text-red-600">
                        {validationProgress.errors}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Tempo</p>
                      <p className="font-bold text-slate-700">
                        {validationProgress.elapsedTime ? `${validationProgress.elapsedTime.toFixed(0)}s` : '-'}
                        {validationProgress.estimatedRemaining && validationProgress.estimatedRemaining > 0 && (
                          <span className="text-slate-500 text-xs ml-1">
                            (~{validationProgress.estimatedRemaining.toFixed(0)}s restantes)
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
            
            {validating && !validationProgress && (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 text-center">
                <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                <p className="mt-2 text-slate-500">Iniciando validação...</p>
              </div>
            )}
            <DataTable 
              columns={columns} 
              data={products} 
              moduleTitle="Produtos"
              fixedColumns={4}
            />
            </div>
          </div>
        )}
      
      {/* Modal de Preferências de Descrições Reduzidas */}
      {selectedCompany && preferencesData && (
        <DescricaoReduzidaPreferencesModal
          isOpen={showPreferencesModal}
          onClose={() => {
            setShowPreferencesModal(false);
            setPreferencesData(null);
          }}
          companyId={selectedCompany.id}
          descricoesReduzidas={preferencesData.descricoes_reduzidas}
          pendingNcmsCount={preferencesData.pendingNcmsCount}
          onSave={async () => {
            // Recarregar produtos após salvar preferências
            await loadProducts();
            setShowPreferencesModal(false);
            setPreferencesData(null);
          }}
        />
      )}
    </div>
  );
};

export default ProductsTable;

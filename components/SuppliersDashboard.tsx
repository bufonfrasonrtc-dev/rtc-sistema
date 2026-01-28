import React, { useMemo, useState } from 'react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

interface SuppliersDashboardProps {
  suppliers: any[];
  onClose: () => void;
}

const SuppliersDashboard: React.FC<SuppliersDashboardProps> = ({ suppliers, onClose }) => {
  const [showPopup, setShowPopup] = useState<string | null>(null);
  const [filteredSuppliers, setFilteredSuppliers] = useState<any[]>([]);
  // Calcular estatísticas
  const stats = useMemo(() => {
    const total = suppliers.length;
    const comCnpj = suppliers.filter(s => s.cnpj && s.cnpj !== '-').length;
    const semCnpj = total - comCnpj;
    
    // Simples Nacional
    const optantesSim = suppliers.filter(s => s.optanteSimplesNacional === 'SIM').length;
    const optantesNao = suppliers.filter(s => s.optanteSimplesNacional === 'NÃO').length;
    const naoValidados = suppliers.filter(s => !s.optanteSimplesNacional || s.optanteSimplesNacional === '-' || s.optanteSimplesNacional === 'ERRO').length;
    const comErro = suppliers.filter(s => s.optanteSimplesNacional === 'ERRO').length;
    
    // Percentuais
    const percentualSim = total > 0 ? ((optantesSim / total) * 100).toFixed(1) : '0.0';
    const percentualNao = total > 0 ? ((optantesNao / total) * 100).toFixed(1) : '0.0';
    const percentualNaoValidado = total > 0 ? ((naoValidados / total) * 100).toFixed(1) : '0.0';
    
    return {
      total,
      comCnpj,
      semCnpj,
      optantesSim,
      optantesNao,
      naoValidados,
      comErro,
      percentualSim,
      percentualNao,
      percentualNaoValidado
    };
  }, [suppliers]);

  // Dados para gráfico de pizza (Simples Nacional)
  const pieData = [
    { name: 'Optantes SIM', value: stats.optantesSim, color: '#10b981' },
    { name: 'Optantes NÃO', value: stats.optantesNao, color: '#ef4444' },
    { name: 'Não Validados', value: stats.naoValidados, color: '#94a3b8' },
  ].filter(item => item.value > 0);

  // Dados para gráfico de barras
  const barData = [
    {
      categoria: 'Optantes SIM',
      quantidade: stats.optantesSim,
      percentual: parseFloat(stats.percentualSim)
    },
    {
      categoria: 'Optantes NÃO',
      quantidade: stats.optantesNao,
      percentual: parseFloat(stats.percentualNao)
    },
    {
      categoria: 'Não Validados',
      quantidade: stats.naoValidados,
      percentual: parseFloat(stats.percentualNaoValidado)
    }
  ];

  // Dados para gráfico de distribuição CNPJ
  const cnpjData = [
    { name: 'Com CNPJ', value: stats.comCnpj, color: '#3b82f6' },
    { name: 'Sem CNPJ', value: stats.semCnpj, color: '#94a3b8' },
  ].filter(item => item.value > 0);

  // Função para abrir popup com fornecedores filtrados
  const handleCardClick = (filterType: string) => {
    let filtered: any[] = [];
    
    switch (filterType) {
      case 'optantesSim':
        filtered = suppliers.filter(s => s.optanteSimplesNacional === 'SIM');
        break;
      case 'optantesNao':
        filtered = suppliers.filter(s => s.optanteSimplesNacional === 'NÃO');
        break;
      case 'naoValidados':
        filtered = suppliers.filter(s => !s.optanteSimplesNacional || s.optanteSimplesNacional === '-' || s.optanteSimplesNacional === 'ERRO');
        break;
      case 'total':
        filtered = suppliers;
        break;
      default:
        filtered = [];
    }
    
    setFilteredSuppliers(filtered);
    setShowPopup(filterType);
  };

  // Função para fechar popup
  const handleClosePopup = () => {
    setShowPopup(null);
    setFilteredSuppliers([]);
  };

  // Formatar CNPJ
  const formatCNPJ = (cnpj: string) => {
    if (!cnpj || cnpj === '-') return '-';
    const cleaned = cnpj.replace(/\D/g, '');
    if (cleaned.length === 14) {
      return cleaned.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
    }
    return cnpj;
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div 
        className="bg-white rounded-2xl shadow-2xl max-w-7xl w-full max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-gradient-to-r from-blue-600 to-blue-700 text-white p-6 rounded-t-2xl flex items-center justify-between z-10">
          <div>
            <h2 className="text-2xl font-bold">📊 Dashboard - Regimes Tributários dos Fornecedores</h2>
            <p className="text-blue-100 text-sm mt-1">Análise quantitativa de optantes pelo Simples Nacional</p>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:bg-blue-800 rounded-lg p-2 transition-colors"
            title="Fechar"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Cards de Resumo */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div 
              className="bg-gradient-to-br from-green-50 to-green-100 border border-green-200 rounded-xl p-5 cursor-pointer hover:shadow-lg transition-all duration-200 hover:scale-105"
              onClick={() => handleCardClick('optantesSim')}
              title="Clique para ver detalhes"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-green-600 text-sm font-semibold mb-1">Optantes SIM</p>
                  <p className="text-3xl font-bold text-green-700">{stats.optantesSim}</p>
                  <p className="text-green-600 text-xs mt-1">{stats.percentualSim}% do total</p>
                </div>
                <div className="text-4xl">✅</div>
              </div>
            </div>

            <div 
              className="bg-gradient-to-br from-red-50 to-red-100 border border-red-200 rounded-xl p-5 cursor-pointer hover:shadow-lg transition-all duration-200 hover:scale-105"
              onClick={() => handleCardClick('optantesNao')}
              title="Clique para ver detalhes"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-red-600 text-sm font-semibold mb-1">Optantes NÃO</p>
                  <p className="text-3xl font-bold text-red-700">{stats.optantesNao}</p>
                  <p className="text-red-600 text-xs mt-1">{stats.percentualNao}% do total</p>
                </div>
                <div className="text-4xl">❌</div>
              </div>
            </div>

            <div 
              className="bg-gradient-to-br from-slate-50 to-slate-100 border border-slate-200 rounded-xl p-5 cursor-pointer hover:shadow-lg transition-all duration-200 hover:scale-105"
              onClick={() => handleCardClick('naoValidados')}
              title="Clique para ver detalhes"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-600 text-sm font-semibold mb-1">Não Validados</p>
                  <p className="text-3xl font-bold text-slate-700">{stats.naoValidados}</p>
                  <p className="text-slate-600 text-xs mt-1">{stats.percentualNaoValidado}% do total</p>
                </div>
                <div className="text-4xl">⏳</div>
              </div>
            </div>

            <div 
              className="bg-gradient-to-br from-blue-50 to-blue-100 border border-blue-200 rounded-xl p-5 cursor-pointer hover:shadow-lg transition-all duration-200 hover:scale-105"
              onClick={() => handleCardClick('total')}
              title="Clique para ver detalhes"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-600 text-sm font-semibold mb-1">Total de Fornecedores</p>
                  <p className="text-3xl font-bold text-blue-700">{stats.total}</p>
                  <p className="text-blue-600 text-xs mt-1">{stats.comCnpj} com CNPJ</p>
                </div>
                <div className="text-4xl">📋</div>
              </div>
            </div>
          </div>

          {/* Gráficos */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Gráfico de Pizza - Simples Nacional */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
              <h3 className="text-lg font-bold text-slate-800 mb-4">Distribuição: Simples Nacional</h3>
              {pieData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(1)}%`}
                      outerRadius={100}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[300px] flex items-center justify-center text-slate-400">
                  <p>Nenhum dado disponível</p>
                </div>
              )}
            </div>

            {/* Gráfico de Barras - Comparativo */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
              <h3 className="text-lg font-bold text-slate-800 mb-4">Comparativo Quantitativo</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={barData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="categoria" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="quantidade" fill="#3b82f6" name="Quantidade" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Gráfico de Pizza - CNPJ */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <h3 className="text-lg font-bold text-slate-800 mb-4">Distribuição: Fornecedores com CNPJ</h3>
            {cnpjData.length > 0 ? (
              <div className="flex items-center justify-center">
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={cnpjData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent, value }) => `${name}: ${value} (${(percent * 100).toFixed(1)}%)`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {cnpjData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[250px] flex items-center justify-center text-slate-400">
                <p>Nenhum dado disponível</p>
              </div>
            )}
          </div>

          {/* Tabela de Detalhes */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <h3 className="text-lg font-bold text-slate-800 mb-4">Resumo Detalhado</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold text-slate-700">Categoria</th>
                    <th className="px-4 py-3 text-right font-semibold text-slate-700">Quantidade</th>
                    <th className="px-4 py-3 text-right font-semibold text-slate-700">Percentual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="px-4 py-3 text-slate-700">✅ Optantes pelo Simples Nacional (SIM)</td>
                    <td className="px-4 py-3 text-right font-semibold text-green-600">{stats.optantesSim}</td>
                    <td className="px-4 py-3 text-right text-slate-600">{stats.percentualSim}%</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-slate-700">❌ Contribuintes Regulares (NÃO)</td>
                    <td className="px-4 py-3 text-right font-semibold text-red-600">{stats.optantesNao}</td>
                    <td className="px-4 py-3 text-right text-slate-600">{stats.percentualNao}%</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-slate-700">⏳ Não Validados</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-600">{stats.naoValidados}</td>
                    <td className="px-4 py-3 text-right text-slate-600">{stats.percentualNaoValidado}%</td>
                  </tr>
                  {stats.comErro > 0 && (
                    <tr className="bg-red-50">
                      <td className="px-4 py-3 text-slate-700">⚠️ Com Erro na Validação</td>
                      <td className="px-4 py-3 text-right font-semibold text-red-600">{stats.comErro}</td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {stats.total > 0 ? ((stats.comErro / stats.total) * 100).toFixed(1) : '0.0'}%
                      </td>
                    </tr>
                  )}
                  <tr className="bg-blue-50 font-bold">
                    <td className="px-4 py-3 text-slate-800">📊 Total de Fornecedores</td>
                    <td className="px-4 py-3 text-right text-blue-700">{stats.total}</td>
                    <td className="px-4 py-3 text-right text-blue-700">100%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 bg-slate-50 border-t border-slate-200 p-4 rounded-b-2xl flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors"
          >
            Fechar Dashboard
          </button>
        </div>
      </div>

      {/* Popup de Detalhes dos Fornecedores */}
      {showPopup && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-[60] p-4" onClick={handleClosePopup}>
          <div 
            className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[85vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header do Popup */}
            <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white p-6 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold">
                  {showPopup === 'optantesSim' && '✅ Optantes pelo Simples Nacional (SIM)'}
                  {showPopup === 'optantesNao' && '❌ Contribuintes Regulares (NÃO)'}
                  {showPopup === 'naoValidados' && '⏳ Fornecedores Não Validados'}
                  {showPopup === 'total' && '📋 Todos os Fornecedores'}
                </h3>
                <p className="text-blue-100 text-sm mt-1">
                  Total: {filteredSuppliers.length} fornecedor{filteredSuppliers.length !== 1 ? 'es' : ''}
                </p>
              </div>
              <button
                onClick={handleClosePopup}
                className="text-white hover:bg-blue-800 rounded-lg p-2 transition-colors"
                title="Fechar"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Lista de Fornecedores */}
            <div className="flex-1 overflow-y-auto p-6">
              {filteredSuppliers.length > 0 ? (
                <div className="space-y-3">
                  {filteredSuppliers.map((supplier, index) => (
                    <div 
                      key={index}
                      className="border border-slate-200 rounded-lg p-4 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <p className="font-semibold text-slate-900 text-lg mb-1">
                            {supplier.nome || 'Nome não informado'}
                          </p>
                          <div className="flex items-center gap-2 text-slate-600">
                            <span className="font-medium">CNPJ:</span>
                            <span className="font-mono">{formatCNPJ(supplier.cnpj || '-')}</span>
                          </div>
                          {supplier.optanteSimplesNacional && (
                            <div className="mt-2">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                supplier.optanteSimplesNacional === 'SIM' 
                                  ? 'bg-green-100 text-green-800' 
                                  : supplier.optanteSimplesNacional === 'NÃO'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-slate-100 text-slate-800'
                              }`}>
                                {supplier.optanteSimplesNacional === 'SIM' && '✅ SIM'}
                                {supplier.optanteSimplesNacional === 'NÃO' && '❌ NÃO'}
                                {supplier.optanteSimplesNacional !== 'SIM' && supplier.optanteSimplesNacional !== 'NÃO' && `⏳ ${supplier.optanteSimplesNacional}`}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 text-slate-400">
                  <p className="text-lg">Nenhum fornecedor encontrado nesta categoria.</p>
                </div>
              )}
            </div>

            {/* Footer do Popup */}
            <div className="border-t border-slate-200 p-4 bg-slate-50 flex justify-end">
              <button
                onClick={handleClosePopup}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuppliersDashboard;

import React from 'react';
import { useCompany } from '../contexts/CompanyContext';

const CompanySelector: React.FC = () => {
  const { selectedCompany, companies, setSelectedCompany, loading, loadCompanies } = useCompany();

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-lg border border-slate-200">
        <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-[#2c5282]"></div>
        <span className="text-sm text-slate-500">Carregando empresas...</span>
      </div>
    );
  }

  if (companies.length === 0) {
    return (
      <div className="px-4 py-2 bg-yellow-50 rounded-lg border border-yellow-200">
        <span className="text-sm text-yellow-700">Nenhuma empresa cadastrada</span>
      </div>
    );
  }

  if (companies.length === 1) {
    return (
      <div className="px-4 py-2 bg-blue-50 rounded-lg border border-blue-200">
        <p className="text-xs text-blue-600 font-semibold mb-1">EMPRESA ATIVA</p>
        <p className="text-sm font-bold text-blue-900">
          {companies[0].nomeEmpresa || companies[0].razaoSocial || 'N/A'}
        </p>
        <p className="text-xs text-blue-600">{companies[0].cnpj}</p>
      </div>
    );
  }

  // Quando há múltiplas empresas, mostrar dropdown
  return (
    <div className="flex items-center gap-3 bg-white px-4 py-2 rounded-lg border border-slate-200 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="text-lg">🏢</span>
        <label className="text-sm font-semibold text-slate-700 whitespace-nowrap">
          Empresa Ativa:
        </label>
      </div>
      <select
        value={selectedCompany?.id || ''}
        onChange={(e) => {
          const company = companies.find(c => c.id === e.target.value);
          setSelectedCompany(company || null);
        }}
        className="px-4 py-2 bg-white border-2 border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282] transition-all text-sm font-medium min-w-[300px] hover:border-[#2c5282] cursor-pointer"
      >
        <option value="">-- Selecione uma empresa --</option>
        {companies.map((company) => (
          <option key={company.id} value={company.id}>
            {(company.nomeEmpresa || company.razaoSocial || 'N/A')} - {company.cnpj}
          </option>
        ))}
      </select>
      {selectedCompany && (
        <div className="px-3 py-1.5 bg-green-50 border border-green-200 rounded-lg flex items-center gap-1">
          <span className="text-green-600">✓</span>
          <p className="text-xs text-green-600 font-semibold">Ativa</p>
        </div>
      )}
      <button
        onClick={() => loadCompanies()}
        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors"
        title="Atualizar lista de empresas"
      >
        <span className="text-sm">🔄</span>
      </button>
    </div>
  );
};

export default CompanySelector;

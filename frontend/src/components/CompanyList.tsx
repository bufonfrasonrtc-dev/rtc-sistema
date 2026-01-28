
import React, { useState, useEffect } from 'react';
import { Company } from '../types';
import { getCompanies, deleteCompany } from '../services/awsService';
import CompanyForm from './CompanyForm';
import { useCompany } from '../contexts/CompanyContext';

const CompanyList: React.FC = () => {
  const { companies, loadCompanies: loadCompaniesGlobal } = useCompany();
  const [localCompanies, setLocalCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | undefined>(undefined);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    // Só carregar se o contexto ainda não tiver empresas carregadas
    if (companies.length === 0 && !loading) {
      loadCompanies();
    } else if (companies.length > 0) {
      // Se já temos empresas no contexto, usar elas diretamente
      setLocalCompanies(companies);
      setLoading(false);
    }
  }, [companies.length]);

  const loadCompanies = async () => {
    setLoading(true);
    setError(null);
    try {
      console.log('CompanyList: Carregando empresas...');
      // Usar apenas o contexto global para evitar requisições duplicadas
      await loadCompaniesGlobal();
      // Usar empresas do contexto em vez de fazer outra requisição
      console.log('CompanyList: Empresas carregadas do contexto:', companies.length);
      setLocalCompanies(companies);
    } catch (error: any) {
      console.error('Erro ao carregar empresas:', error);
      const errorMessage = error.message || 'Erro ao carregar empresas';
      setError(errorMessage);
      
      // Se for timeout, mostrar mensagem mais clara
      if (errorMessage.includes('Tempo de espera esgotado') || errorMessage.includes('timeout')) {
        setError('A conexão com o banco de dados está lenta. Tente recarregar a página.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Tem certeza que deseja excluir esta empresa?')) {
      try {
        await deleteCompany(id);
        await loadCompanies();
      } catch (error) {
        console.error('Erro ao excluir empresa:', error);
        alert('Erro ao excluir empresa');
      }
    }
  };

  const handleEdit = (company: Company) => {
    setEditingCompany(company);
    setShowForm(true);
  };

  const handleFormClose = () => {
    setShowForm(false);
    setEditingCompany(undefined);
    loadCompanies();
  };

  // Usar empresas do contexto global se disponível, senão usar lista local
  const companiesToDisplay = localCompanies.length > 0 ? localCompanies : companies;
  
  const filteredCompanies = companiesToDisplay.filter(company => {
    const nomeEmpresa = company.nomeEmpresa || company.razaoSocial || '';
    return (
      nomeEmpresa.toLowerCase().includes(searchTerm.toLowerCase()) ||
      company.cnpj.replace(/\D/g, '').includes(searchTerm.replace(/\D/g, ''))
    );
  });

  if (showForm) {
    return (
      <div>
        <button
          onClick={() => handleFormClose()}
          className="mb-4 px-4 py-2 text-slate-600 hover:text-slate-900 flex items-center gap-2"
        >
          ← Voltar para lista
        </button>
        <CompanyForm
          initialData={editingCompany}
          onSave={handleFormClose}
          onCancel={() => handleFormClose()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Empresas Cadastradas</h2>
            <p className="text-slate-500">Gerencie as empresas do sistema</p>
          </div>
          <button
            onClick={() => setShowForm(true)}
            className="px-6 py-2 bg-[#2c5282] text-white rounded-lg font-medium hover:bg-[#2a4f7a] transition-colors"
          >
            + Nova Empresa
          </button>
        </div>

        <div className="mb-4">
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
            <input
              type="text"
              placeholder="Pesquisar por nome da empresa ou CNPJ..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-[#2c5282]"
            />
          </div>
        </div>

        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2c5282] mb-4"></div>
            <p className="text-slate-500">Carregando empresas...</p>
            <p className="text-xs text-slate-400 mt-2">Isso pode levar alguns segundos devido à conexão com AWS RDS</p>
          </div>
        ) : error ? (
          <div className="text-center py-12 border-2 border-dashed border-red-200 rounded-xl bg-red-50">
            <p className="text-red-700 font-semibold mb-2">Erro ao carregar empresas</p>
            <p className="text-red-600 text-sm mb-4">{error}</p>
            <button
              onClick={loadCompanies}
              className="px-6 py-2 bg-[#2c5282] text-white rounded-lg font-medium hover:bg-[#2a4f7a] transition-colors"
            >
              Tentar Novamente
            </button>
          </div>
        ) : filteredCompanies.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-xl">
            <p className="text-slate-500 mb-4">
              {companiesToDisplay.length === 0
                ? 'Nenhuma empresa cadastrada ainda.'
                : 'Nenhuma empresa encontrada com o termo pesquisado.'}
            </p>
            {companiesToDisplay.length === 0 && (
              <button
                onClick={() => setShowForm(true)}
                className="px-6 py-2 bg-[#2c5282] text-white rounded-lg font-medium hover:bg-[#2a4f7a] transition-colors"
              >
                Cadastrar Primeira Empresa
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Nome da Empresa</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">CNPJ</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">CNAE Principal</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Regime</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Município/UF</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-slate-700">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredCompanies.map((company) => {
                  const nomeEmpresa = company.nomeEmpresa || company.razaoSocial || 'N/A';
                  const municipio = company.endereco?.municipio || company.endereco?.cidade || 'N/A';
                  return (
                  <tr
                    key={company.id}
                    className="border-b border-slate-100 hover:bg-slate-50 transition-colors"
                  >
                    <td className="py-3 px-4 text-sm text-slate-900 font-medium">
                      {nomeEmpresa}
                    </td>
                    <td className="py-3 px-4 text-sm text-slate-600 font-mono">
                      {company.cnpj}
                    </td>
                    <td className="py-3 px-4 text-sm text-slate-600">
                      {company.cnaePrincipal || '-'}
                    </td>
                    <td className="py-3 px-4 text-sm text-slate-600">
                      <span className="px-2 py-1 bg-slate-100 rounded text-xs">
                        {company.regimeTributario}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-sm text-slate-600">
                      {municipio}/{company.endereco?.estado || 'N/A'}
                    </td>
                    <td className="py-3 px-4 text-sm">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => handleEdit(company)}
                          className="px-3 py-1 text-[#2c5282] hover:bg-[#2c5282]/10 rounded transition-colors"
                        >
                          Editar
                        </button>
                        <button
                          onClick={() => company.id && handleDelete(company.id)}
                          className="px-3 py-1 text-red-600 hover:bg-red-50 rounded transition-colors"
                        >
                          Excluir
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {companiesToDisplay.length > 0 && (
          <div className="mt-4 text-sm text-slate-500">
            Total: {filteredCompanies.length} {filteredCompanies.length === 1 ? 'empresa' : 'empresas'}
            {searchTerm && ` (de ${companiesToDisplay.length} cadastradas)`}
          </div>
        )}
      </div>
    </div>
  );
};

export default CompanyList;


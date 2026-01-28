import React, { useState, useEffect } from 'react';
import { 
  getDatabaseStats, 
  getCompaniesForMonitoring, 
  getDatabaseSchema,
  getApiConfigurations,
  getApiConfiguration,
  saveApiConfiguration,
  toggleApiConfiguration
} from '../services/awsService';

interface DatabaseStats {
  totalRecords: number;
  scannedCount: number;
  source: string;
  tableName: string;
  region: string;
  configured: boolean;
}

interface CompanySummary {
  id: string;
  razaoSocial: string;
  cnpj: string;
  cidade: string;
  estado: string;
  regimeTributario: string;
  createdAt: string;
  updatedAt: string;
}

interface TableColumn {
  name: string;
  type: string;
  dataType?: string;
  udtName?: string;
  maxLength: number | null;
  numericPrecision?: number | null;
  numericScale?: number | null;
  size?: number | string | null;
  nullable: boolean;
  default: string | null;
  isPrimaryKey?: boolean;
  foreignKey?: {
    schema?: string;
    table: string;
    column: string;
    constraint: string;
  } | null;
}

interface TableIndex {
  name: string;
  definition: string;
}

interface Table {
  name: string;
  type: string;
  schema?: string;
  columns: TableColumn[];
  indexes: TableIndex[];
  primaryKeys?: string[];
  foreignKeys?: { [key: string]: { schema?: string; table: string; column: string; constraint: string } } | null;
}

interface DatabaseSchema {
  database: string;
  host: string;
  tables: Table[];
  schemas?: { [schemaName: string]: { name: string; tables: { [tableName: string]: Table } } };
  schema?: { [tableName: string]: Table }; // Compatibilidade com formato antigo
  message?: string;
}

const DatabaseMonitor: React.FC = () => {
  const [stats, setStats] = useState<DatabaseStats | null>(null);
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [schema, setSchema] = useState<DatabaseSchema | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [activeTab, setActiveTab] = useState<'stats' | 'companies' | 'schema' | 'api-config'>('stats');
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async (showRefreshing = false) => {
    if (showRefreshing) {
      setRefreshing(true);
    }
    setErrors({});
    try {
      // Carregar dados em paralelo, mas tratar erros individualmente
      const results = await Promise.allSettled([
        getDatabaseStats(),
        getCompaniesForMonitoring(),
        getDatabaseSchema(),
      ]);

      // Processar resultados
      if (results[0].status === 'fulfilled') {
        const statsData = results[0].value;
        setStats(statsData);
        if (statsData?.error) {
          setErrors(prev => ({ ...prev, stats: statsData.error }));
        }
      } else {
        setErrors(prev => ({ ...prev, stats: results[0].reason?.message || 'Erro ao carregar estatísticas' }));
      }

      if (results[1].status === 'fulfilled') {
        setCompanies(results[1].value || []);
      } else {
        setErrors(prev => ({ ...prev, companies: results[1].reason?.message || 'Erro ao carregar empresas' }));
      }

      if (results[2].status === 'fulfilled') {
        setSchema(results[2].value);
        if (results[2].value?.message && results[2].value.message.includes('Erro')) {
          setErrors(prev => ({ ...prev, schema: results[2].value.message }));
        }
      } else {
        setErrors(prev => ({ ...prev, schema: results[2].reason?.message || 'Erro ao carregar estrutura' }));
      }

      setLastUpdate(new Date());
    } catch (error: any) {
      console.error('Erro ao carregar dados:', error);
      setErrors(prev => ({ ...prev, general: error.message || 'Erro desconhecido ao carregar dados' }));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (autoRefresh) {
      const interval = setInterval(() => {
        loadData();
      }, 10000); // Atualizar a cada 10 segundos
      return () => clearInterval(interval);
    }
  }, [autoRefresh]);

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleString('pt-BR');
    } catch {
      return dateString;
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <div className="text-center py-12">
          <p className="text-slate-500">Carregando dados do banco...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Estatísticas */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Monitoramento do Banco de Dados</h2>
            <p className="text-slate-500">Acompanhe os dados armazenados no RDS PostgreSQL</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => loadData(true)}
              disabled={refreshing}
              className={`px-4 py-2 bg-[#2c5282] text-white rounded-lg font-medium hover:bg-[#2a4f7a] transition-colors ${
                refreshing ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              {refreshing ? '🔄 Atualizando...' : '🔄 Atualizar'}
            </button>
            <button
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                autoRefresh
                  ? 'bg-green-600 text-white hover:bg-green-700'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {autoRefresh ? '⏸️ Pausar' : '▶️ Auto-refresh'}
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-slate-200 mb-6">
          <button
            onClick={() => setActiveTab('stats')}
            className={`px-4 py-2 font-medium transition-colors border-b-2 ${
              activeTab === 'stats'
                ? 'border-[#2c5282] text-[#2c5282]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            📊 Estatísticas
          </button>
          <button
            onClick={() => setActiveTab('companies')}
            className={`px-4 py-2 font-medium transition-colors border-b-2 ${
              activeTab === 'companies'
                ? 'border-[#2c5282] text-[#2c5282]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            🏢 Empresas
          </button>
          <button
            onClick={() => setActiveTab('schema')}
            className={`px-4 py-2 font-medium transition-colors border-b-2 ${
              activeTab === 'schema'
                ? 'border-[#2c5282] text-[#2c5282]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            🗄️ Estrutura do Banco
          </button>
          <button
            onClick={() => setActiveTab('api-config')}
            className={`px-4 py-2 font-medium transition-colors border-b-2 ${
              activeTab === 'api-config'
                ? 'border-[#2c5282] text-[#2c5282]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            🔑 Configuração de API
          </button>
        </div>

        <div className="mb-4 flex items-center justify-between">
          {lastUpdate && (
            <div className="text-sm text-slate-500 flex items-center gap-2">
              <span>Última atualização: {lastUpdate.toLocaleString('pt-BR')}</span>
              {refreshing && (
                <span className="inline-block animate-spin text-[#2c5282]">🔄</span>
              )}
            </div>
          )}
          {Object.keys(errors).length > 0 && (
            <div className="text-xs text-red-600 bg-red-50 px-3 py-1 rounded">
              ⚠️ {Object.keys(errors).length} erro(s) detectado(s)
            </div>
          )}
        </div>

        {/* Mensagens de erro */}
        {Object.keys(errors).length > 0 && (
          <div className="mb-4 space-y-2">
            {Object.entries(errors).map(([key, message]) => (
              <div key={key} className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                <strong>{key === 'stats' ? 'Estatísticas' : key === 'companies' ? 'Empresas' : key === 'schema' ? 'Estrutura' : 'Geral'}:</strong> {message}
              </div>
            ))}
          </div>
        )}

        {/* Conteúdo das Tabs */}
        {activeTab === 'stats' && (
          <>
            {stats ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                  <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-4 border border-blue-200">
                    <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider mb-1">
                      Total de Registros
                    </p>
                    <p className="text-3xl font-black text-blue-900">
                      {stats.totalRecords !== undefined ? stats.totalRecords : 'N/A'}
                    </p>
                  </div>
                  <div className="bg-gradient-to-br from-indigo-50 to-indigo-100 rounded-xl p-4 border border-indigo-200">
                    <p className="text-xs font-semibold text-indigo-600 uppercase tracking-wider mb-1">
                      Fonte de Dados
                    </p>
                    <p className="text-lg font-bold text-indigo-900">
                      {stats.source || 'N/A'}
                    </p>
                  </div>
                  <div className={`bg-gradient-to-br rounded-xl p-4 border ${
                    stats.connected 
                      ? 'from-emerald-50 to-emerald-100 border-emerald-200' 
                      : 'from-yellow-50 to-yellow-100 border-yellow-200'
                  }`}>
                    <p className={`text-xs font-semibold uppercase tracking-wider mb-1 ${
                      stats.connected ? 'text-emerald-600' : 'text-yellow-600'
                    }`}>
                      Status
                    </p>
                    <p className={`text-lg font-bold ${
                      stats.connected ? 'text-emerald-900' : 'text-yellow-900'
                    }`}>
                      {stats.connected ? `✓ ${stats.type || 'RDS PostgreSQL'}` : '⚠ Local'}
                    </p>
                  </div>
                  <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl p-4 border border-purple-200">
                    <p className="text-xs font-semibold text-purple-600 uppercase tracking-wider mb-1">
                      Tabela
                    </p>
                    <p className="text-lg font-bold text-purple-900">
                      {stats.tableName || 'N/A'}
                    </p>
                  </div>
                </div>

                <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                  <p className="text-sm font-semibold text-slate-700 mb-2">Informações do Banco</p>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-slate-500">Tabela:</span>{' '}
                      <span className="font-mono font-semibold">{stats.tableName || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Host:</span>{' '}
                      <span className="font-semibold font-mono text-xs break-all">
                        {stats.host && stats.host !== 'N/A' 
                          ? stats.host 
                          : (stats.region && stats.region !== 'N/A' 
                            ? stats.region 
                            : 'N/A')}
                      </span>
                    </div>
                    {stats.pg_version && stats.pg_version !== 'N/A' && (
                      <div>
                        <span className="text-slate-500">PostgreSQL:</span>{' '}
                        <span className="font-semibold text-xs">{stats.pg_version}</span>
                      </div>
                    )}
                    {stats.database && stats.database !== 'N/A' && (
                      <div>
                        <span className="text-slate-500">Database:</span>{' '}
                        <span className="font-semibold">{stats.database}</span>
                      </div>
                    )}
                    {stats.error && (
                      <div className="col-span-2">
                        <span className="text-red-600 font-semibold">Erro:</span>{' '}
                        <span className="text-red-700">{stats.error}</span>
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-xl">
                <p className="text-slate-500">
                  {errors.stats || 'Carregando estatísticas...'}
                </p>
              </div>
            )}
          </>
        )}

        {activeTab === 'companies' && (
          <>
            <h3 className="text-xl font-bold text-slate-900 mb-4">
              Empresas Cadastradas ({companies.length})
            </h3>

            {companies.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-xl">
                <p className="text-slate-500">Nenhuma empresa cadastrada no banco de dados.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Razão Social</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">CNPJ</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Cidade/UF</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Regime</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Criado em</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Atualizado em</th>
                    </tr>
                  </thead>
                  <tbody>
                    {companies.map((company) => (
                      <tr
                        key={company.id}
                        className="border-b border-slate-100 hover:bg-slate-50 transition-colors"
                      >
                        <td className="py-3 px-4 text-sm text-slate-900 font-medium">
                          {company.razaoSocial}
                        </td>
                        <td className="py-3 px-4 text-sm text-slate-600 font-mono">
                          {company.cnpj}
                        </td>
                        <td className="py-3 px-4 text-sm text-slate-600">
                          {company.cidade}/{company.estado}
                        </td>
                        <td className="py-3 px-4 text-sm text-slate-600">
                          <span className="px-2 py-1 bg-slate-100 rounded text-xs">
                            {company.regimeTributario}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-sm text-slate-500">
                          {formatDate(company.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-sm text-slate-500">
                          {formatDate(company.updatedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {companies.length > 0 && (
              <div className="mt-6 bg-slate-50 rounded-lg p-4 border border-slate-200">
                <h4 className="text-lg font-bold text-slate-900 mb-4">Exportar Dados</h4>
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      const dataStr = JSON.stringify(companies, null, 2);
                      const dataBlob = new Blob([dataStr], { type: 'application/json' });
                      const url = URL.createObjectURL(dataBlob);
                      const link = document.createElement('a');
                      link.href = url;
                      link.download = `empresas-${new Date().toISOString().split('T')[0]}.json`;
                      link.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="px-4 py-2 bg-[#2c5282] text-white rounded-lg font-medium hover:bg-[#2a4f7a] transition-colors"
                  >
                    📥 Exportar JSON
                  </button>
                  <button
                    onClick={() => {
                      const csv = [
                        ['Razão Social', 'CNPJ', 'Cidade', 'Estado', 'Regime Tributário', 'Criado em', 'Atualizado em'],
                        ...companies.map(c => [
                          c.razaoSocial,
                          c.cnpj,
                          c.cidade,
                          c.estado,
                          c.regimeTributario,
                          formatDate(c.createdAt),
                          formatDate(c.updatedAt)
                        ])
                      ].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
                      
                      const dataBlob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                      const url = URL.createObjectURL(dataBlob);
                      const link = document.createElement('a');
                      link.href = url;
                      link.download = `empresas-${new Date().toISOString().split('T')[0]}.csv`;
                      link.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
                  >
                    📊 Exportar CSV
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'schema' && (
          <div>
            {schema ? (
              <div className="space-y-6">
                <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                  <p className="text-sm font-semibold text-slate-700 mb-2">Informações do Banco</p>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-slate-500">Database:</span>{' '}
                      <span className="font-mono font-semibold">
                        {schema.database && schema.database !== 'N/A' ? schema.database : 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Host:</span>{' '}
                      <span className="font-semibold font-mono text-xs">
                        {schema.host && schema.host !== 'N/A' ? schema.host : 'N/A'}
                      </span>
                    </div>
                    {schema.message && schema.message.includes('Erro') && (
                      <div className="col-span-2">
                        <span className="text-red-600 font-semibold">Erro:</span>{' '}
                        <span className="text-red-700">{schema.message}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Renderizar por schema se disponível, senão usar formato antigo */}
                {schema.schemas && Object.keys(schema.schemas).length > 0 ? (
                  // Novo formato: agrupado por schema
                  Object.entries(schema.schemas).map(([schemaName, schemaData]) => {
                    const tables = Object.values(schemaData.tables);
                    return (
                      <div key={schemaName} className="space-y-4">
                        <div className="bg-gradient-to-r from-indigo-600 to-indigo-800 text-white p-4 rounded-t-lg">
                          <h2 className="text-xl font-bold flex items-center gap-2">
                            🗂️ Schema: {schemaName}
                            <span className="text-sm font-normal bg-white/20 px-3 py-1 rounded">
                              {tables.length} {tables.length === 1 ? 'tabela' : 'tabelas'}
                            </span>
                          </h2>
                        </div>
                        {tables.map((table) => (
                          <div key={`${schemaName}.${table.name}`} className="bg-white rounded-lg border border-slate-200 overflow-hidden ml-4">
                            <div className="bg-gradient-to-r from-[#2c5282] to-[#2a4f7a] text-white p-4">
                              <h3 className="text-lg font-bold flex items-center gap-2">
                                📋 {table.name}
                                <span className="text-xs font-normal bg-white/20 px-2 py-1 rounded">
                                  {table.type}
                                </span>
                              </h3>
                            </div>

                            {/* Colunas */}
                            <div className="p-4">
                              <h4 className="font-semibold text-slate-700 mb-3">Colunas</h4>
                              <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                  <thead>
                                    <tr className="border-b border-slate-200">
                                      <th className="text-left py-2 px-3 font-semibold text-slate-700">Nome</th>
                                      <th className="text-left py-2 px-3 font-semibold text-slate-700">Tipo</th>
                                      <th className="text-left py-2 px-3 font-semibold text-slate-700">Tamanho</th>
                                      <th className="text-left py-2 px-3 font-semibold text-slate-700">Nullable</th>
                                      <th className="text-left py-2 px-3 font-semibold text-slate-700">Default</th>
                                      <th className="text-left py-2 px-3 font-semibold text-slate-700">Constraints</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {table.columns.map((column, idx) => (
                                      <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
                                        <td className="py-2 px-3 font-mono font-medium text-slate-900">
                                          {column.name}
                                          {column.isPrimaryKey && (
                                            <span className="ml-2 px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded text-xs font-semibold">
                                              PK
                                            </span>
                                          )}
                                        </td>
                                        <td className="py-2 px-3 text-slate-600 font-mono text-xs">
                                          {column.type}
                                        </td>
                                        <td className="py-2 px-3 text-slate-600">
                                          {column.size ? column.size : '-'}
                                        </td>
                                        <td className="py-2 px-3">
                                          <span
                                            className={`px-2 py-1 rounded text-xs ${
                                              column.nullable
                                                ? 'bg-yellow-100 text-yellow-800'
                                                : 'bg-red-100 text-red-800'
                                            }`}
                                          >
                                            {column.nullable ? 'SIM' : 'NÃO'}
                                          </span>
                                        </td>
                                        <td className="py-2 px-3 text-slate-600 font-mono text-xs">
                                          {column.default ? (
                                            <span className="truncate max-w-xs block" title={column.default}>
                                              {column.default.length > 30 
                                                ? column.default.substring(0, 30) + '...' 
                                                : column.default}
                                            </span>
                                          ) : '-'}
                                        </td>
                                        <td className="py-2 px-3">
                                          <div className="flex flex-col gap-1">
                                            {column.foreignKey && (
                                              <span 
                                                className="px-2 py-1 bg-purple-100 text-purple-800 rounded text-xs font-semibold"
                                                title={`FK: ${(column.foreignKey as any).schema || schemaName}.${column.foreignKey.table}.${column.foreignKey.column}`}
                                              >
                                                FK → {(column.foreignKey as any).schema || schemaName}.{column.foreignKey.table}
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>

                              {/* Chaves Primárias */}
                              {table.primaryKeys && table.primaryKeys.length > 0 && (
                                <div className="mt-6">
                                  <h4 className="font-semibold text-slate-700 mb-3">Chaves Primárias</h4>
                                  <div className="flex flex-wrap gap-2">
                                    {table.primaryKeys.map((pk, idx) => (
                                      <span
                                        key={idx}
                                        className="px-3 py-1 bg-blue-100 text-blue-800 rounded-lg text-sm font-semibold font-mono"
                                      >
                                        {pk}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Chaves Estrangeiras */}
                              {table.foreignKeys && Object.keys(table.foreignKeys).length > 0 && (
                                <div className="mt-6">
                                  <h4 className="font-semibold text-slate-700 mb-3">Chaves Estrangeiras</h4>
                                  <div className="space-y-2">
                                    {Object.entries(table.foreignKeys).map(([column, fk], idx) => (
                                      <div
                                        key={idx}
                                        className="bg-purple-50 rounded p-3 border border-purple-200"
                                      >
                                        <div className="font-mono text-sm text-slate-900 mb-1">
                                          <span className="font-semibold">{column}</span>
                                          <span className="text-purple-600 mx-2">→</span>
                                          <span className="text-purple-700">
                                            {(fk as any).schema || schemaName}.{fk.table}.{fk.column}
                                          </span>
                                        </div>
                                        <div className="text-xs text-slate-600 font-mono">
                                          Constraint: {fk.constraint}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Índices */}
                              {table.indexes && table.indexes.length > 0 && (
                                <div className="mt-6">
                                  <h4 className="font-semibold text-slate-700 mb-3">Índices</h4>
                                  <div className="space-y-2">
                                    {table.indexes.map((index, idx) => (
                                      <div
                                        key={idx}
                                        className="bg-slate-50 rounded p-3 border border-slate-200"
                                      >
                                        <div className="font-mono text-sm text-slate-900 mb-1">
                                          {index.name}
                                        </div>
                                        <div className="text-xs text-slate-600 font-mono">{index.definition}</div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })
                ) : schema.tables && schema.tables.length > 0 ? (
                  // Formato antigo: lista plana de tabelas (compatibilidade)
                  schema.tables.map((table) => (
                    <div key={table.name} className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                      <div className="bg-gradient-to-r from-[#2c5282] to-[#2a4f7a] text-white p-4">
                        <h3 className="text-lg font-bold flex items-center gap-2">
                          📋 {table.name}
                          <span className="text-xs font-normal bg-white/20 px-2 py-1 rounded">
                            {table.type}
                          </span>
                        </h3>
                      </div>

                      {/* Colunas */}
                      <div className="p-4">
                        <h4 className="font-semibold text-slate-700 mb-3">Colunas</h4>
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b border-slate-200">
                                <th className="text-left py-2 px-3 font-semibold text-slate-700">Nome</th>
                                <th className="text-left py-2 px-3 font-semibold text-slate-700">Tipo</th>
                                <th className="text-left py-2 px-3 font-semibold text-slate-700">Tamanho</th>
                                <th className="text-left py-2 px-3 font-semibold text-slate-700">Nullable</th>
                                <th className="text-left py-2 px-3 font-semibold text-slate-700">Default</th>
                                <th className="text-left py-2 px-3 font-semibold text-slate-700">Constraints</th>
                              </tr>
                            </thead>
                            <tbody>
                              {table.columns.map((column, idx) => (
                                <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
                                  <td className="py-2 px-3 font-mono font-medium text-slate-900">
                                    {column.name}
                                    {column.isPrimaryKey && (
                                      <span className="ml-2 px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded text-xs font-semibold">
                                        PK
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 text-slate-600 font-mono text-xs">
                                    {column.type}
                                  </td>
                                  <td className="py-2 px-3 text-slate-600">
                                    {column.size ? column.size : '-'}
                                  </td>
                                  <td className="py-2 px-3">
                                    <span
                                      className={`px-2 py-1 rounded text-xs ${
                                        column.nullable
                                          ? 'bg-yellow-100 text-yellow-800'
                                          : 'bg-red-100 text-red-800'
                                      }`}
                                    >
                                      {column.nullable ? 'SIM' : 'NÃO'}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-slate-600 font-mono text-xs">
                                    {column.default ? (
                                      <span className="truncate max-w-xs block" title={column.default}>
                                        {column.default.length > 30 
                                          ? column.default.substring(0, 30) + '...' 
                                          : column.default}
                                      </span>
                                    ) : '-'}
                                  </td>
                                  <td className="py-2 px-3">
                                    <div className="flex flex-col gap-1">
                                      {column.foreignKey && (
                                        <span 
                                          className="px-2 py-1 bg-purple-100 text-purple-800 rounded text-xs font-semibold"
                                          title={`FK: ${column.foreignKey.table}.${column.foreignKey.column}`}
                                        >
                                          FK → {column.foreignKey.table}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Chaves Primárias */}
                        {table.primaryKeys && table.primaryKeys.length > 0 && (
                          <div className="mt-6">
                            <h4 className="font-semibold text-slate-700 mb-3">Chaves Primárias</h4>
                            <div className="flex flex-wrap gap-2">
                              {table.primaryKeys.map((pk, idx) => (
                                <span
                                  key={idx}
                                  className="px-3 py-1 bg-blue-100 text-blue-800 rounded-lg text-sm font-semibold font-mono"
                                >
                                  {pk}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Chaves Estrangeiras */}
                        {table.foreignKeys && Object.keys(table.foreignKeys).length > 0 && (
                          <div className="mt-6">
                            <h4 className="font-semibold text-slate-700 mb-3">Chaves Estrangeiras</h4>
                            <div className="space-y-2">
                              {Object.entries(table.foreignKeys).map(([column, fk], idx) => (
                                <div
                                  key={idx}
                                  className="bg-purple-50 rounded p-3 border border-purple-200"
                                >
                                  <div className="font-mono text-sm text-slate-900 mb-1">
                                    <span className="font-semibold">{column}</span>
                                    <span className="text-purple-600 mx-2">→</span>
                                    <span className="text-purple-700">
                                      {fk.table}.{fk.column}
                                    </span>
                                  </div>
                                  <div className="text-xs text-slate-600 font-mono">
                                    Constraint: {fk.constraint}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Índices */}
                        {table.indexes && table.indexes.length > 0 && (
                          <div className="mt-6">
                            <h4 className="font-semibold text-slate-700 mb-3">Índices</h4>
                            <div className="space-y-2">
                              {table.indexes.map((index, idx) => (
                                <div
                                  key={idx}
                                  className="bg-slate-50 rounded p-3 border border-slate-200"
                                >
                                  <div className="font-mono text-sm text-slate-900 mb-1">
                                    {index.name}
                                  </div>
                                  <div className="text-xs text-slate-600 font-mono">{index.definition}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-xl">
                    <p className="text-slate-500">
                      {schema.message || 'Nenhuma tabela encontrada no banco de dados.'}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-xl">
                <p className="text-slate-500">Carregando estrutura do banco...</p>
              </div>
            )}
          </div>
        )}

        {/* Aba: Configuração de API */}
        {activeTab === 'api-config' && (
          <ApiConfigurationTab />
        )}
      </div>
    </div>
  );
};

// Componente para a aba de Configuração de API
const ApiConfigurationTab: React.FC = () => {
  const [configs, setConfigs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingConfig, setEditingConfig] = useState<any | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    loadConfigurations();
  }, []);

  const loadConfigurations = async () => {
    try {
      setLoading(true);
      const data = await getApiConfigurations();
      setConfigs(data);
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar configurações');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = async (config: any) => {
    try {
      const fullConfig = await getApiConfiguration(config.id);
      setEditingConfig(fullConfig);
      setShowForm(true);
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar configuração');
    }
  };

  const handleSave = async (formData: any) => {
    try {
      setError('');
      setSuccess('');
      await saveApiConfiguration(formData);
      setSuccess('Configuração salva com sucesso!');
      setShowForm(false);
      setEditingConfig(null);
      await loadConfigurations();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Erro ao salvar configuração');
    }
  };

  const handleToggle = async (id: string, currentStatus: boolean) => {
    try {
      setError('');
      await toggleApiConfiguration(id, !currentStatus);
      setSuccess(`Configuração ${!currentStatus ? 'ativada' : 'desativada'} com sucesso!`);
      await loadConfigurations();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Erro ao alterar status');
    }
  };

  const handleNew = () => {
    setEditingConfig({
      apiType: '',
      apiName: '',
      consumerKey: '',
      consumerSecret: '',
      endpoint: 'https://gateway.apiserpro.serpro.gov.br',
      environment: 'homologacao',
      isActive: false,
      description: ''
    });
    setShowForm(true);
  };

  if (loading) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-500">Carregando configurações...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          {error}
        </div>
      )}
      {success && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg">
          {success}
        </div>
      )}

      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold text-slate-900">Configurações de API</h3>
          <p className="text-slate-500 text-sm mt-1">
            Gerencie as credenciais das APIs (COMPLIANCE, SERPRO, etc.)
          </p>
        </div>
        <button
          onClick={handleNew}
          className="px-4 py-2 bg-[#2c5282] text-white rounded-lg font-medium hover:bg-[#2a4f7a] transition-colors"
        >
          + Nova Configuração
        </button>
      </div>

      {showForm && (
        <ApiConfigForm
          config={editingConfig}
          onSave={handleSave}
          onCancel={() => {
            setShowForm(false);
            setEditingConfig(null);
          }}
        />
      )}

      <div className="grid gap-4">
        {configs.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-xl">
            <p className="text-slate-500">Nenhuma configuração encontrada</p>
          </div>
        ) : (
          configs.map((config) => (
            <div
              key={config.id}
              className={`bg-white rounded-xl border-2 p-6 ${
                config.isActive ? 'border-green-300 bg-green-50' : 'border-slate-200'
              }`}
            >
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h4 className="text-lg font-bold text-slate-900">{config.apiName}</h4>
                    {config.isActive && (
                      <span className="px-2 py-1 bg-green-100 text-green-800 rounded text-xs font-semibold">
                        ATIVA
                      </span>
                    )}
                    <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs font-semibold">
                      {config.apiType}
                    </span>
                    <span className="px-2 py-1 bg-purple-100 text-purple-800 rounded text-xs font-semibold">
                      {config.environment}
                    </span>
                  </div>
                  {config.description && (
                    <p className="text-sm text-slate-600 mb-3">{config.description}</p>
                  )}
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="font-semibold text-slate-700">Consumer Key:</span>
                      <span className="ml-2 font-mono text-slate-600">{config.consumerKey}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-700">Consumer Secret:</span>
                      <span className="ml-2 font-mono text-slate-600">{config.consumerSecret}</span>
                    </div>
                    {config.endpoint && (
                      <div className="col-span-2">
                        <span className="font-semibold text-slate-700">Endpoint:</span>
                        <span className="ml-2 font-mono text-slate-600 text-xs">{config.endpoint}</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex gap-2 ml-4">
                  <button
                    onClick={() => handleToggle(config.id, config.isActive)}
                    className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                      config.isActive
                        ? 'bg-yellow-100 text-yellow-800 hover:bg-yellow-200'
                        : 'bg-green-100 text-green-800 hover:bg-green-200'
                    }`}
                  >
                    {config.isActive ? 'Desativar' : 'Ativar'}
                  </button>
                  <button
                    onClick={() => handleEdit(config)}
                    className="px-3 py-1 bg-blue-100 text-blue-800 rounded text-sm font-medium hover:bg-blue-200 transition-colors"
                  >
                    Editar
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// Formulário para criar/editar configuração
const ApiConfigForm: React.FC<{
  config: any;
  onSave: (data: any) => void;
  onCancel: () => void;
}> = ({ config, onSave, onCancel }) => {
  const [formData, setFormData] = useState(config);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...formData,
      id: config.id
    });
  };

  return (
    <div className="bg-white rounded-xl border-2 border-slate-200 p-6">
      <h4 className="text-lg font-bold text-slate-900 mb-4">
        {config.id ? 'Editar Configuração' : 'Nova Configuração'}
      </h4>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Tipo de API *
            </label>
            <select
              value={formData.apiType}
              onChange={(e) => setFormData({ ...formData, apiType: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-transparent"
              required
            >
              <option value="">Selecione...</option>
              <option value="COMPLIANCE">COMPLIANCE</option>
              <option value="SERPRO">SERPRO</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Nome da API *
            </label>
            <input
              type="text"
              value={formData.apiName}
              onChange={(e) => setFormData({ ...formData, apiName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-transparent"
              required
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1">
            Consumer Key
          </label>
          <input
            type="text"
            value={formData.consumerKey}
            onChange={(e) => setFormData({ ...formData, consumerKey: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-transparent font-mono"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1">
            Consumer Secret
          </label>
          <input
            type="password"
            value={formData.consumerSecret}
            onChange={(e) => setFormData({ ...formData, consumerSecret: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-transparent font-mono"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1">
            Endpoint
          </label>
          <input
            type="text"
            value={formData.endpoint}
            onChange={(e) => setFormData({ ...formData, endpoint: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-transparent font-mono text-sm"
            placeholder="https://gateway.apiserpro.serpro.gov.br"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Ambiente
            </label>
            <select
              value={formData.environment}
              onChange={(e) => setFormData({ ...formData, environment: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-transparent"
            >
              <option value="homologacao">Homologação</option>
              <option value="producao">Produção</option>
            </select>
          </div>
          <div className="flex items-center pt-6">
            <label className="flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isActive}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                className="w-4 h-4 text-[#2c5282] border-slate-300 rounded focus:ring-[#2c5282]"
              />
              <span className="ml-2 text-sm font-semibold text-slate-700">Ativa</span>
            </label>
          </div>
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1">
            Descrição
          </label>
          <textarea
            value={formData.description || ''}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2c5282] focus:border-transparent"
            rows={3}
          />
        </div>
        <div className="flex gap-3 justify-end pt-4">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-medium hover:bg-slate-200 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-4 py-2 bg-[#2c5282] text-white rounded-lg font-medium hover:bg-[#2a4f7a] transition-colors"
          >
            Salvar
          </button>
        </div>
      </form>
    </div>
  );
};

export default DatabaseMonitor;

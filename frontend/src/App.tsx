
import React, { useState, useEffect, useMemo } from 'react';
import Sidebar from './components/Sidebar';
import DataTable from './components/DataTable';
import DashboardCharts from './components/DashboardCharts';
import CompanyList from './components/CompanyList';
import Login from './components/Login';
import DatabaseMonitor from './components/DatabaseMonitor';
import UserManagement from './components/UserManagement';
import InputDados from './components/InputDados';
import ProductsTable from './components/ProductsTable';
import SuppliersTable from './components/SuppliersTable';
import CompanySelector from './components/CompanySelector';
import { ModuleId } from './types';
import { MODULES, COLUMNS } from './constants';
import { generateMockData } from './utils/mockData';
import { isAuthenticated, getStoredUser, logout } from './services/authService';
import { CompanyProvider } from './contexts/CompanyContext';

const App: React.FC = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(isAuthenticated());
  const [user, setUser] = useState(getStoredUser());
  const [activeModuleId, setActiveModuleId] = useState<ModuleId>(ModuleId.DATABASE_MONITOR);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'chart'>('table');

  // Gerar dados mock apenas para módulos que não são produtos ou fornecedores
  const moduleData = useMemo(() => {
    // Produtos e Fornecedores agora usam dados reais do banco
    if (activeModuleId === ModuleId.PRODUCTS || activeModuleId === ModuleId.SUPPLIERS) {
      return [];
    }
    return generateMockData(activeModuleId, 150);
  }, [activeModuleId]);

  const activeModule = useMemo(() => {
    // Buscar no módulo principal
    let module = MODULES.find(m => m.id === activeModuleId);
    
    // Se não encontrar, buscar nos submenus
    if (!module) {
      for (const m of MODULES) {
        if (m.submenu) {
          const sub = m.submenu.find(s => s.id === activeModuleId);
          if (sub) {
            module = sub;
            break;
          }
        }
      }
    }
    
    return module || MODULES[0];
  }, [activeModuleId]);

  const handleLogin = (token: string, userData: any) => {
    setIsLoggedIn(true);
    setUser(userData);
  };

  const handleLogout = () => {
    logout();
    setIsLoggedIn(false);
    setUser(null);
  };

  useEffect(() => {
    if (activeModuleId !== ModuleId.TAX_COMPARISON && activeModuleId !== ModuleId.TRANSITION_RATES) {
      setViewMode('table');
    }
  }, [activeModuleId]);

  if (!isLoggedIn) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar 
        activeModule={activeModuleId} 
        onModuleChange={setActiveModuleId}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
        user={user}
        onLogout={handleLogout}
      />

      <main className={`flex-1 transition-all duration-300 ${isSidebarCollapsed ? 'ml-20' : 'ml-72'} p-8`}>
        <header className="mb-8">
          {/* Seletor Global de Empresa */}
          <div className="mb-4 flex justify-end">
            <CompanySelector />
          </div>
          
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <span className="text-3xl">{activeModule.icon}</span>
                <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">{activeModule.title}</h1>
              </div>
              <p className="text-slate-500 font-medium">Reforma Tributária - Planejamento Tributário</p>
            </div>
            
            {/* Botões de visualização apenas para módulos que suportam gráfico */}
            {(activeModuleId === ModuleId.TAX_COMPARISON || activeModuleId === ModuleId.TRANSITION_RATES) && (
            <div className="flex items-center gap-2 bg-white p-1 rounded-xl shadow-sm border border-slate-200">
              <button
                onClick={() => setViewMode('table')}
                className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${viewMode === 'table' ? 'bg-[#2c5282] text-white shadow-md' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                Tabela
              </button>
              <button
                onClick={() => setViewMode('chart')}
                className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${viewMode === 'chart' ? 'bg-[#2c5282] text-white shadow-md' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                Gráfico
              </button>
            </div>
            )}
          </div>
        </header>

        {/* Não mostrar cards de estatísticas para módulos de cadastro, processamento e menus pais */}
        {activeModuleId !== ModuleId.COMPANIES_DB && activeModuleId !== ModuleId.USERS && 
         activeModuleId !== ModuleId.CADASTROS && activeModuleId !== ModuleId.PROCESSAMENTO && 
         activeModuleId !== ModuleId.DADOS_GERADOS && activeModuleId !== ModuleId.REPORTS && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          {[
            { label: 'Registros', value: moduleData.length, icon: '📊', color: 'blue' },
            { label: 'Impacto Médio', value: '+4.2%', icon: '📈', color: 'indigo' },
            { label: 'Ambiente', value: 'Homologação', icon: '🛠️', color: 'emerald' }
          ].map((stat, i) => (
            <div key={i} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition-shadow">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-slate-50 flex items-center justify-center text-xl">
                  {stat.icon}
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">{stat.label}</p>
                  <p className="text-lg font-black text-slate-900">{stat.value}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
        )}

        <div className="space-y-6">
          {activeModuleId === ModuleId.COMPANIES_DB || activeModuleId === ModuleId.COMPANIES_PROCESS ? (
            <CompanyList />
          ) : activeModuleId === ModuleId.DATABASE_MONITOR ? (
            <DatabaseMonitor />
          ) : activeModuleId === ModuleId.USER_MANAGEMENT || activeModuleId === ModuleId.USERS ? (
            <UserManagement />
          ) : activeModuleId === ModuleId.INPUT_DADOS ? (
            <InputDados />
          ) : activeModuleId === ModuleId.PRODUCTS ? (
            <ProductsTable />
          ) : activeModuleId === ModuleId.SUPPLIERS ? (
            <SuppliersTable />
          ) : activeModuleId === ModuleId.CADASTROS || activeModuleId === ModuleId.PROCESSAMENTO || activeModuleId === ModuleId.DADOS_GERADOS || activeModuleId === ModuleId.REPORTS ? (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
              <p className="text-slate-500 text-lg">Selecione um submenu para começar</p>
            </div>
          ) : viewMode === 'table' ? (
            <DataTable 
              columns={COLUMNS[activeModuleId] || []} 
              data={moduleData} 
              moduleTitle={activeModule.title}
            />
          ) : (
            <DashboardCharts moduleId={activeModuleId} data={moduleData} />
          )}
        </div>

        <footer className="mt-12 pt-8 border-t border-slate-200">
          <div className="flex flex-col md:flex-row justify-center items-center gap-4 text-slate-400 text-xs font-semibold">
            <p>PROJETO BUFON & FRASSON - RTC &copy; 2024</p>
          </div>
        </footer>
      </main>
    </div>
  );
};

export default App;

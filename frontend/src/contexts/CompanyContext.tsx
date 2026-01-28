import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { Company } from '../types';
import { getCompanies } from '../services/awsService';

interface CompanyContextType {
  selectedCompany: Company | null;
  companies: Company[];
  setSelectedCompany: (company: Company | null) => void;
  loadCompanies: () => Promise<void>;
  loading: boolean;
}

const CompanyContext = createContext<CompanyContextType | undefined>(undefined);

export const CompanyProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [selectedCompany, setSelectedCompanyState] = useState<Company | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);

  const loadCompanies = async () => {
    setLoading(true);
    try {
      // Verificar se há token antes de tentar carregar
      const token = localStorage.getItem('authToken');
      if (!token) {
        // Não é um erro - é esperado quando o usuário ainda não fez login
        setCompanies([]);
        setLoading(false);
        return;
      }
      
      console.log('Carregando empresas...');
      const data = await getCompanies();
      console.log('Empresas carregadas:', data.length);
      setCompanies(data);
      
      // Carregar empresa salva do localStorage
      const savedCompanyId = localStorage.getItem('selected_company_id');
      if (savedCompanyId && data.length > 0) {
        const savedCompany = data.find(c => c.id === savedCompanyId);
        if (savedCompany) {
          setSelectedCompanyState(savedCompany);
        } else if (data.length === 1) {
          // Se só tem uma empresa, selecionar automaticamente
          setSelectedCompanyState(data[0]);
        }
      } else if (data.length === 1) {
        // Se só tem uma empresa, selecionar automaticamente
        setSelectedCompanyState(data[0]);
      }
    } catch (error: any) {
      console.error('Erro ao carregar empresas:', error);
      console.error('Detalhes do erro:', error.message, error.stack);
      
      // Se o erro for de autenticação, limpar dados e não tentar novamente
      if (error.message?.includes('Token não fornecido') || 
          error.message?.includes('Sessão expirada') ||
          error.message?.includes('401')) {
        localStorage.removeItem('authToken');
        localStorage.removeItem('user');
        setCompanies([]);
      } else if (error.message?.includes('Tempo de espera esgotado') || 
                 error.message?.includes('timeout') ||
                 error.message?.includes('AbortError')) {
        // Timeout - manter empresas vazias mas mostrar erro
        console.warn('Timeout ao carregar empresas. A conexão com o banco pode estar lenta.');
        setCompanies([]);
      } else {
        // Outro erro - limpar empresas
        setCompanies([]);
      }
    } finally {
      setLoading(false);
    }
  };

  const setSelectedCompany = (company: Company | null) => {
    setSelectedCompanyState(company);
    if (company) {
      localStorage.setItem('selected_company_id', company.id || '');
    } else {
      localStorage.removeItem('selected_company_id');
    }
  };

  useEffect(() => {
    // Só tentar carregar empresas se houver token
    const token = localStorage.getItem('authToken');
    if (token) {
      hasLoadedRef.current = true;
      loadCompanies();
    } else {
      // Não é um erro - é esperado quando o usuário ainda não fez login
      hasLoadedRef.current = false;
      setLoading(false);
    }
  }, []);

  // Recarregar empresas quando o token for salvo (após login)
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'authToken' && e.newValue) {
        // Token foi salvo, recarregar empresas
        hasLoadedRef.current = false;
        loadCompanies();
      } else if (e.key === 'authToken' && !e.newValue) {
        // Token foi removido, limpar empresas
        setCompanies([]);
        setSelectedCompanyState(null);
        hasLoadedRef.current = false;
      }
    };

    // Escutar mudanças no localStorage (de outras abas/janelas)
    window.addEventListener('storage', handleStorageChange);

    // Verificar se o token foi adicionado na mesma janela (após login)
    const checkToken = () => {
      const token = localStorage.getItem('authToken');
      if (token && !hasLoadedRef.current && !loading) {
        hasLoadedRef.current = true;
        loadCompanies();
      }
    };

    // Verificar periodicamente se o token foi adicionado (para a mesma janela)
    const interval = setInterval(checkToken, 500);
    
    // Limpar após 5 segundos (tempo suficiente para o login)
    setTimeout(() => clearInterval(interval), 5000);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      clearInterval(interval);
    };
  }, [loading]);

  return (
    <CompanyContext.Provider value={{
      selectedCompany,
      companies,
      setSelectedCompany,
      loadCompanies,
      loading
    }}>
      {children}
    </CompanyContext.Provider>
  );
};

export const useCompany = () => {
  const context = useContext(CompanyContext);
  if (context === undefined) {
    throw new Error('useCompany deve ser usado dentro de um CompanyProvider');
  }
  return context;
};

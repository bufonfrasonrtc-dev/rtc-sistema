
export enum ModuleId {
  // Itens principais fora da hierarquia
  COMPANIES = 'companies',
  DATABASE_MONITOR = 'database-monitor',
  
  // MENU 1 - CADASTROS
  CADASTROS = 'cadastros',
  COMPANIES_DB = 'companies-db', // Cadastro de Empresas
  USERS = 'users',
  
  // MENU 2 - PROCESSAMENTO
  PROCESSAMENTO = 'processamento',
  COMPANIES_PROCESS = 'companies-process', // Cadastro das Empresas (processamento)
  INPUT_DADOS = 'input-dados', // Input de Dados
  
  // MENU 3 - DADOS GERADOS
  DADOS_GERADOS = 'dados-gerados',
  PRODUCTS = 'products',
  SUPPLIERS = 'suppliers', // Regimes Tributários dos Fornecedores
  REVENUES = 'revenues', // Receitas Consolidadas
  INCOMES = 'incomes', // Aquisições (Dados Fiscais de Entradas)
  EXPENSES = 'expenses', // Despesas Contábeis
  
  // MENU 4 - REPORTS DOS DADOS
  REPORTS = 'reports',
  TAX_COMPARISON = 'tax-comparison', // Comparação da Carga Tributária
  TRANSITION_RATES = 'transition-rates', // Alíquotas de Transição (2027 a 2033)
  ASSISTED_SETTLEMENT = 'assisted-settlement', // Apuração Assistida
  NFE_REFORM = 'nfe-reform', // NF-e – Reforma Tributária
  NFSE_REFORM = 'nfse-reform', // NFS-e – Reforma Tributária
  PROJECTED_DRE = 'projected-dre', // Projeção de DRE Simulada
  
  // Módulos legados (manter para compatibilidade)
  USER_MANAGEMENT = 'user-management',
  NCM_MAPPING = 'ncm-mapping',
}

export interface ModuleDefinition {
  id: ModuleId;
  title: string;
  icon: string;
  submenu?: ModuleDefinition[]; // Submenus opcionais
  parentId?: ModuleId; // ID do menu pai (se for submenu)
}

export interface DataRow {
  [key: string]: string | number | boolean;
}

export interface Column {
  key: string;
  label: string;
  type: 'text' | 'number' | 'currency' | 'status' | 'percent';
}

export interface CNAESecundario {
  codigo: string; // Código sem formatação (apenas números) - usado para correlações
  codigoFormatado?: string; // Código formatado (0000-0/00) - usado para exibição
  descricao: string;
}

export interface Company {
  id?: string;
  nomeEmpresa: string; // Substitui razaoSocial e nomeFantasia
  cnpj: string;
  cnaePrincipal: string; // Código CNAE principal
  cnaePrincipalDescricao?: string; // Descrição do CNAE principal
  cnaeSecundario?: string; // DEPRECATED: Use cnaeSecundarios array
  cnaeSecundarioDescricao?: string; // DEPRECATED: Use cnaeSecundarios array
  cnaeSecundarios?: CNAESecundario[]; // Array de atividades secundárias
  endereco: {
    municipio: string; // Substitui cidade
    estado: string;
    logradouro?: string;
    numero?: string;
    complemento?: string;
    bairro?: string;
    cep?: string;
  };
  regimeTributario: 'Simples Nacional' | 'Lucro Presumido' | 'Lucro Real' | 'MEI';
  dataAbertura?: string;
  atividadePrincipal?: string; // Mantido para compatibilidade
  razaoSocial?: string; // Para compatibilidade com API de CNPJ
  nomeFantasia?: string; // Para compatibilidade com API de CNPJ
  createdAt?: string;
  updatedAt?: string;
}

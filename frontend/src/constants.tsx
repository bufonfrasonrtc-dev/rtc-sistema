
import React from 'react';
import { ModuleId, ModuleDefinition, Column } from './types';

export const MODULES: ModuleDefinition[] = [
  // Primeiro item - Monitoramento Banco
  { id: ModuleId.DATABASE_MONITOR, title: 'MONITORAMENTO BANCO', icon: '📊' },
  
  // MENU 1 - CADASTROS
  { 
    id: ModuleId.CADASTROS, 
    title: 'CADASTROS', 
    icon: '📝',
    submenu: [
      { id: ModuleId.COMPANIES_DB, title: 'Cadastro de Empresas', icon: '🏢', parentId: ModuleId.CADASTROS },
      { id: ModuleId.USERS, title: 'Usuários', icon: '👥', parentId: ModuleId.CADASTROS }
    ]
  },
  
  // MENU 2 - PROCESSAMENTO
  { 
    id: ModuleId.PROCESSAMENTO, 
    title: 'PROCESSAMENTO', 
    icon: '⚙️',
    submenu: [
      { id: ModuleId.COMPANIES_PROCESS, title: 'Cadastro das Empresas', icon: '🏢', parentId: ModuleId.PROCESSAMENTO },
      { id: ModuleId.INPUT_DADOS, title: 'Input de Dados', icon: '📥', parentId: ModuleId.PROCESSAMENTO }
    ]
  },
  
  // MENU 3 - DADOS GERADOS
  { 
    id: ModuleId.DADOS_GERADOS, 
    title: 'DADOS GERADOS', 
    icon: '📊',
    submenu: [
      { id: ModuleId.PRODUCTS, title: 'Produtos', icon: '📦', parentId: ModuleId.DADOS_GERADOS },
      { id: ModuleId.SUPPLIERS, title: 'Regimes Tributários dos Fornecedores', icon: '🤝', parentId: ModuleId.DADOS_GERADOS },
      { id: ModuleId.REVENUES, title: 'Receitas Consolidadas', icon: '💰', parentId: ModuleId.DADOS_GERADOS },
      { id: ModuleId.INCOMES, title: 'Aquisições (Dados Fiscais de Entradas)', icon: '📥', parentId: ModuleId.DADOS_GERADOS },
      { id: ModuleId.EXPENSES, title: 'Despesas Contábeis', icon: '💸', parentId: ModuleId.DADOS_GERADOS }
    ]
  },
  
  // MENU 4 - REPORTS DOS DADOS
  { 
    id: ModuleId.REPORTS, 
    title: 'REPORTS DOS DADOS', 
    icon: '📈',
    submenu: [
      { id: ModuleId.TAX_COMPARISON, title: 'Comparação da Carga Tributária', icon: '📊', parentId: ModuleId.REPORTS },
      { id: ModuleId.TRANSITION_RATES, title: 'Alíquotas de Transição (2027 a 2033)', icon: '⏳', parentId: ModuleId.REPORTS },
      { id: ModuleId.ASSISTED_SETTLEMENT, title: 'Apuração Assistida', icon: '⚖️', parentId: ModuleId.REPORTS },
      { id: ModuleId.NFE_REFORM, title: 'NF-e – Reforma Tributária', icon: '📄', parentId: ModuleId.REPORTS },
      { id: ModuleId.NFSE_REFORM, title: 'NFS-e – Reforma Tributária', icon: '🏢', parentId: ModuleId.REPORTS },
      { id: ModuleId.PROJECTED_DRE, title: 'Projeção de DRE Simulada', icon: '📉', parentId: ModuleId.REPORTS }
    ]
  },
];

export const COLUMNS: Record<ModuleId, Column[]> = {
  [ModuleId.COMPANIES_PROCESS]: [
    { key: 'razaoSocial', label: 'Razão Social', type: 'text' },
    { key: 'nomeFantasia', label: 'Nome Fantasia', type: 'text' },
    { key: 'cnpj', label: 'CNPJ', type: 'text' },
    { key: 'regimeTributario', label: 'Regime Tributário', type: 'text' },
    { key: 'cidade', label: 'Cidade', type: 'text' },
    { key: 'estado', label: 'Estado', type: 'text' },
  ],
  [ModuleId.INPUT_DADOS]: [
    { key: 'ncm', label: 'NCM', type: 'text' },
    { key: 'descricao', label: 'Descrição', type: 'text' },
    { key: 'cst', label: 'CST Antigo', type: 'text' },
    { key: 'cclasstrib', label: 'CCLASSTRIB IBS/CBS', type: 'text' },
    { key: 'aliquota_padrao', label: 'Alíquota Padrão', type: 'percent' },
  ],
  [ModuleId.COMPANIES_DB]: [
    { key: 'razaoSocial', label: 'Razão Social', type: 'text' },
    { key: 'nomeFantasia', label: 'Nome Fantasia', type: 'text' },
    { key: 'cnpj', label: 'CNPJ', type: 'text' },
    { key: 'regimeTributario', label: 'Regime Tributário', type: 'text' },
    { key: 'cidade', label: 'Cidade', type: 'text' },
    { key: 'estado', label: 'Estado', type: 'text' },
  ],
  [ModuleId.USERS]: [
    { key: 'name', label: 'Nome', type: 'text' },
    { key: 'email', label: 'Email', type: 'text' },
    { key: 'role', label: 'Perfil', type: 'text' },
    { key: 'active', label: 'Ativo', type: 'status' },
    { key: 'createdAt', label: 'Criado em', type: 'text' },
  ],
  [ModuleId.NCM_MAPPING]: [
    { key: 'ncm', label: 'NCM', type: 'text' },
    { key: 'descricao', label: 'Descrição', type: 'text' },
    { key: 'cst', label: 'CST Antigo', type: 'text' },
    { key: 'cclasstrib', label: 'CCLASSTRIB IBS/CBS', type: 'text' },
    { key: 'aliquota_padrao', label: 'Alíquota Padrão', type: 'percent' },
  ],
  [ModuleId.PRODUCTS]: [
    { key: 'id', label: 'ID', type: 'text' },
    { key: 'nome', label: 'Produto', type: 'text' },
    { key: 'ncm', label: 'NCM', type: 'text' },
    { key: 'preco', label: 'Preço Médio', type: 'currency' },
    { key: 'impacto_estimado', label: 'Impacto Reforma', type: 'percent' },
  ],
  [ModuleId.SUPPLIERS]: [
    { key: 'razao_social', label: 'Fornecedor', type: 'text' },
    { key: 'cnpj', label: 'CNPJ', type: 'text' },
    { key: 'regime', label: 'Regime Tributário', type: 'status' },
    { key: 'simples_nacional', label: 'Optante Simples', type: 'status' },
    { key: 'credito_ibs_cbs', label: 'Gera Crédito Pleno', type: 'status' },
  ],
  [ModuleId.INCOMES]: [
    { key: 'data', label: 'Data', type: 'text' },
    { key: 'documento', label: 'Documento', type: 'text' },
    { key: 'valor', label: 'Valor Entrada', type: 'currency' },
    { key: 'credito_atual', label: 'Crédito ICMS/PIS/COFINS', type: 'currency' },
    { key: 'credito_novo', label: 'Crédito IBS/CBS', type: 'currency' },
  ],
  [ModuleId.REVENUES]: [
    { key: 'mes', label: 'Mês/Ano', type: 'text' },
    { key: 'valor_bruto', label: 'Receita Bruta', type: 'currency' },
    { key: 'pis_cofins', label: 'PIS/COFINS (Atual)', type: 'currency' },
    { key: 'ibs_cbs_simulado', label: 'IBS/CBS (Simulado)', type: 'currency' },
    { key: 'variacao', label: 'Variação %', type: 'percent' },
  ],
  [ModuleId.EXPENSES]: [
    { key: 'conta', label: 'Conta Contábil', type: 'text' },
    { key: 'descricao', label: 'Descrição Despesa', type: 'text' },
    { key: 'valor_anual', label: 'Gasto Anual', type: 'currency' },
    { key: 'dedutivel', label: 'Gera Crédito IBS?', type: 'status' },
  ],
  [ModuleId.TAX_COMPARISON]: [
    { key: 'categoria', label: 'Categoria', type: 'text' },
    { key: 'carga_atual', label: 'Carga Atual (%)', type: 'percent' },
    { key: 'carga_ibs_cbs', label: 'Carga IBS/CBS (%)', type: 'percent' },
    { key: 'diferenca', label: 'Delta', type: 'percent' },
  ],
  [ModuleId.TRANSITION_RATES]: [
    { key: 'ano', label: 'Ano de Transição', type: 'text' },
    { key: 'cbs_taxa', label: 'Alíquota CBS', type: 'percent' },
    { key: 'ibs_taxa', label: 'Alíquota IBS', type: 'percent' },
    { key: 'extincao_pis_cofins', label: 'Extinção PIS/COFINS', type: 'status' },
  ],
  // Módulos legados (compatibilidade)
  [ModuleId.USER_MANAGEMENT]: [],
  [ModuleId.NCM_MAPPING]: [
    { key: 'ncm', label: 'NCM', type: 'text' },
    { key: 'descricao', label: 'Descrição', type: 'text' },
    { key: 'cst', label: 'CST Antigo', type: 'text' },
    { key: 'cclasstrib', label: 'CCLASSTRIB IBS/CBS', type: 'text' },
    { key: 'aliquota_padrao', label: 'Alíquota Padrão', type: 'percent' },
  ],
  [ModuleId.ASSISTED_SETTLEMENT]: [
    { key: 'referencia', label: 'Referência', type: 'text' },
    { key: 'total_debitos', label: 'Débitos Totais', type: 'currency' },
    { key: 'total_creditos', label: 'Créditos Totais', type: 'currency' },
    { key: 'imposto_a_recolher', label: 'Imposto Líquido', type: 'currency' },
  ],
  [ModuleId.NFE_REFORM]: [
    { key: 'numero', label: 'NF-e', type: 'text' },
    { key: 'data_emissao', label: 'Emissão', type: 'text' },
    { key: 'base_calculo', label: 'Base IBS/CBS', type: 'currency' },
    { key: 'vIBS', label: 'Valor IBS', type: 'currency' },
    { key: 'vCBS', label: 'Valor CBS', type: 'currency' },
  ],
  [ModuleId.NFSE_REFORM]: [
    { key: 'codigo_servico', label: 'Cód. Serviço', type: 'text' },
    { key: 'local_incidencia', label: 'Incidência (Destino)', type: 'text' },
    { key: 'valor_servico', label: 'Vlr. Serviço', type: 'currency' },
    { key: 'aliquota_cbs', label: 'Alíquota CBS', type: 'percent' },
  ],
  [ModuleId.PROJECTED_DRE]: [
    { key: 'linha', label: 'Conta DRE', type: 'text' },
    { key: 'atual', label: 'Cenário Atual', type: 'currency' },
    { key: 'projetado', label: 'Cenário Reforma', type: 'currency' },
    { key: 'impacto_ebitda', label: 'Efeito EBITDA', type: 'percent' },
  ],
};

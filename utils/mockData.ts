
import { ModuleId } from '../types';

export const generateMockData = (moduleId: ModuleId, count: number = 200) => {
  const data = [];
  for (let i = 1; i <= count; i++) {
    switch (moduleId) {
      case ModuleId.NCM_MAPPING:
        data.push({
          ncm: `${3000 + i}${Math.floor(Math.random() * 90) + 10}`,
          descricao: `Material Tributário de Teste #${i}`,
          cst: '00',
          cclasstrib: 'PADRÃO',
          aliquota_padrao: 26.5
        });
        break;
      case ModuleId.PRODUCTS:
        data.push({
          id: `PRD-${1000 + i}`,
          nome: `Produto Especializado ${i}`,
          ncm: '39269090',
          preco: 150 + (i * 1.5),
          impacto_estimado: (Math.random() * 5 - 2).toFixed(2)
        });
        break;
      case ModuleId.SUPPLIERS:
        data.push({
          razao_social: `Indústria e Comércio Ltda ${i}`,
          cnpj: `${Math.floor(Math.random() * 99)}.123.456/0001-${Math.floor(Math.random() * 90) + 10}`,
          regime: i % 3 === 0 ? 'Lucro Presumido' : 'Lucro Real',
          simples_nacional: i % 5 === 0 ? 'Sim' : 'Não',
          credito_ibs_cbs: i % 5 === 0 ? 'Parcial' : 'Integral'
        });
        break;
      case ModuleId.REVENUES:
        data.push({
          mes: `${(i % 12) + 1}/2024`,
          valor_bruto: 100000 + (Math.random() * 50000),
          pis_cofins: 9250 + (Math.random() * 2000),
          ibs_cbs_simulado: 26500 + (Math.random() * 5000),
          variacao: (Math.random() * 10 - 5).toFixed(2)
        });
        break;
      case ModuleId.TAX_COMPARISON:
        data.push({
          categoria: `Setor Econômico ${i}`,
          carga_atual: 32.5 + (Math.random() * 10),
          carga_ibs_cbs: 26.5 + (Math.random() * 5),
          diferenca: (Math.random() * 10 - 5).toFixed(2)
        });
        break;
      case ModuleId.TRANSITION_RATES:
        const years = [2027, 2028, 2029, 2030, 2031, 2032, 2033];
        const year = years[i % years.length];
        data.push({
          ano: year.toString(),
          cbs_taxa: 8.8,
          ibs_taxa: 17.7,
          extincao_pis_cofins: year >= 2027 ? 'Sim' : 'Não'
        });
        break;
      case ModuleId.PROJECTED_DRE:
        const rows = ['Receita Bruta', 'IBS/CBS', 'Deduções', 'Receita Líquida', 'CPV', 'Lucro Bruto', 'EBITDA'];
        data.push({
          linha: rows[i % rows.length],
          atual: 500000 + (Math.random() * 100000),
          projetado: 480000 + (Math.random() * 100000),
          impacto_ebitda: (Math.random() * 8 - 4).toFixed(2)
        });
        break;
      default:
        data.push({
          id: i,
          item: `Registro de Amostra #${i}`,
          valor: Math.floor(Math.random() * 10000)
        });
    }
  }
  return data;
};

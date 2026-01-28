
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Column, DataRow } from '../types';
import * as XLSX from 'xlsx';

interface DataTableProps {
  columns: Column[];
  data: DataRow[];
  rowsPerPage?: number;
  moduleTitle: string;
  fixedColumns?: number;
}

const DataTable: React.FC<DataTableProps> = ({ columns, data, rowsPerPage = 50, moduleTitle, fixedColumns = 0 }) => {
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [columnWidths, setColumnWidths] = useState<number[]>([]);
  const tableRef = useRef<HTMLTableElement>(null);

  const filteredData = useMemo(() => {
    let result = data.filter(row => 
      Object.values(row).some(val => 
        val !== null && val !== undefined && val.toString().toLowerCase().includes(search.toLowerCase())
      )
    );

    if (sortKey) {
      result.sort((a, b) => {
        const valA = a[sortKey];
        const valB = b[sortKey];
        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortDir === 'asc' ? valA - valB : valB - valA;
        }
        return sortDir === 'asc' 
          ? valA.toString().localeCompare(valB.toString())
          : valB.toString().localeCompare(valA.toString());
      });
    }

    return result;
  }, [data, search, sortKey, sortDir]);

  const totalPages = Math.ceil(filteredData.length / rowsPerPage);
  const paginatedData = filteredData.slice(
    (currentPage - 1) * rowsPerPage,
    currentPage * rowsPerPage
  );

  // Calcular larguras das colunas fixas dinamicamente
  useEffect(() => {
    if (fixedColumns > 0 && tableRef.current) {
      const calculateWidths = () => {
        const headerRow = tableRef.current?.querySelector('thead tr');
        if (headerRow) {
          const cells = Array.from(headerRow.children).slice(0, fixedColumns) as HTMLElement[];
          const widths = cells.map(cell => {
            // Usar getBoundingClientRect para obter largura precisa incluindo padding
            const rect = cell.getBoundingClientRect();
            return rect.width;
          });
          if (widths.length > 0 && widths.some(w => w > 0)) {
            setColumnWidths(widths);
          }
        }
      };

      // Aguardar próximo frame para garantir que o DOM foi renderizado
      const timer = setTimeout(calculateWidths, 100);
      
      // Recalcular quando a janela for redimensionada
      window.addEventListener('resize', calculateWidths);
      
      return () => {
        clearTimeout(timer);
        window.removeEventListener('resize', calculateWidths);
      };
    }
  }, [fixedColumns, paginatedData, columns, currentPage, search]);

  const formatValue = (val: any, type: Column['type']) => {
    try {
      if (val === null || val === undefined || val === '') return '-';
      
      switch (type) {
        case 'currency':
          const numVal = typeof val === 'string' ? parseFloat(val.replace(/[^\d.,-]/g, '').replace(',', '.')) : val;
          if (isNaN(numVal)) return '-';
          return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(numVal);
        case 'percent':
          const percentVal = typeof val === 'string' ? parseFloat(val) : val;
          if (isNaN(percentVal)) return '-';
          return `${percentVal}%`;
        case 'status':
          const statusVal = String(val).trim();
          if (!statusVal || statusVal === '-' || statusVal === 'null' || statusVal === 'undefined') return '-';
          // Normalizar valores
          const normalizedVal = statusVal.toUpperCase();
          const color = normalizedVal === 'SIM' || statusVal === 'Sim' || statusVal === 'Integral' || statusVal === 'Lucro Real' || statusVal === 'Pendente' 
            ? 'text-green-600 bg-green-100' 
            : normalizedVal === 'NÃO' || normalizedVal === 'NAO' || statusVal === 'Não' 
            ? 'text-red-600 bg-red-100' 
            : normalizedVal === 'ERRO'
            ? 'text-orange-600 bg-orange-100'
            : 'text-amber-600 bg-amber-100';
          // Exibir valor formatado
          const displayVal = normalizedVal === 'SIM' ? 'SIM' : normalizedVal === 'NÃO' || normalizedVal === 'NAO' ? 'NÃO' : statusVal;
          return <span className={`px-2 py-1 rounded-full text-xs font-bold ${color}`}>{displayVal}</span>;
        default:
          return String(val);
      }
    } catch (error) {
      console.error('Erro ao formatar valor:', error, { val, type });
      return '-';
    }
  };

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const exportToExcel = () => {
    try {
      // Preparar dados para Excel
      const excelData: any[][] = [];
      
      // Cabeçalho (primeira linha)
      const headerRow = columns.map(col => col.label);
      excelData.push(headerRow);
      
      // Dados (sempre usar filteredData = todos os registros visíveis, não apenas a página)
      filteredData.forEach(row => {
        const dataRow = columns.map(col => {
          const raw = row[col.key];
          
          // Formatação específica por tipo
          if (raw === null || raw === undefined || raw === '') {
            return '';
          }
          
          switch (col.type) {
            case 'currency':
              const numVal = typeof raw === 'string' 
                ? parseFloat(raw.replace(/[^\d.,-]/g, '').replace(',', '.')) 
                : raw;
              return isNaN(numVal) ? '' : numVal;
            
            case 'percent':
              const percentVal = typeof raw === 'string' ? parseFloat(raw) : raw;
              return isNaN(percentVal) ? '' : percentVal / 100; // Excel usa decimais (0.18 = 18%)
            
            case 'number':
              const num = typeof raw === 'string' ? parseFloat(raw) : raw;
              return isNaN(num) ? '' : num;
            
            case 'status':
              // Para status, remover tags HTML e manter apenas o texto
              const statusStr = String(raw).replace(/<[^>]*>/g, '').trim();
              return statusStr || '';
            
            default:
              // Remover tags HTML se houver (do status formatado)
              const str = String(raw).replace(/<[^>]*>/g, '').trim();
              return str || '';
          }
        });
        excelData.push(dataRow);
      });
      
      // Criar workbook
      const wb = XLSX.utils.book_new();
      
      // Criar worksheet a partir dos dados
      const ws = XLSX.utils.aoa_to_sheet(excelData);
      
      // ✅ FORMATAÇÃO PROFISSIONAL: Organizar Excel
      
      // 1. Definir largura das colunas automaticamente baseada no conteúdo
      const colWidths = columns.map((col) => {
        let maxLength = col.label.length;
        filteredData.forEach(row => {
          const val = row[col.key];
          if (val !== null && val !== undefined) {
            const str = String(val).replace(/<[^>]*>/g, '').trim();
            maxLength = Math.max(maxLength, str.length);
          }
        });
        
        // Larguras específicas por tipo de coluna
        let width = 12;
        if (col.type === 'currency' || col.type === 'percent' || col.type === 'number') {
          width = 15;
        } else if (col.key.includes('descricao') || col.key.includes('descr')) {
          width = Math.min(Math.max(maxLength + 5, 20), 50);
        } else if (col.key.includes('hiperlink') || col.key.includes('legislacao')) {
          width = Math.min(Math.max(maxLength + 5, 30), 60);
        } else if (col.key.includes('cod_item') || col.key.includes('cod_ncm')) {
          width = Math.max(maxLength + 2, 15);
        } else {
          width = Math.min(Math.max(maxLength + 3, 12), 40);
        }
        
        return { wch: width };
      });
      ws['!cols'] = colWidths;
      
      // 2. Formatação numérica e tipos das células de dados
      for (let R = 1; R < excelData.length; ++R) {
        for (let C = 0; C < columns.length; ++C) {
          const cellAddress = XLSX.utils.encode_cell({ r: R, c: C });
          if (!ws[cellAddress]) continue;
          
          const col = columns[C];
          const cell = ws[cellAddress];
          
          // Formatação numérica baseada no tipo da coluna
          if (col.type === 'currency') {
            cell.z = '"R$" #,##0.00';
            cell.t = 'n'; // Tipo numérico
          } else if (col.type === 'percent') {
            cell.z = '0.00%';
            cell.t = 'n'; // Tipo numérico
          } else if (col.type === 'number') {
            cell.z = '#,##0.00';
            cell.t = 'n'; // Tipo numérico
          } else {
            cell.t = 's'; // Tipo string
          }
        }
      }
      
      // 3. Ajustar altura da linha do cabeçalho
      if (!ws['!rows']) ws['!rows'] = [];
      ws['!rows'][0] = { hpt: 30 }; // Altura do cabeçalho em pontos
      
      // 4. Congelar primeira linha (cabeçalho) para facilitar navegação
      ws['!freeze'] = { xSplit: 0, ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft' };
      
      // 5. Adicionar filtros automáticos na primeira linha
      if (excelData.length > 1) {
        ws['!autofilter'] = { 
          ref: XLSX.utils.encode_range({ 
            s: { r: 0, c: 0 }, 
            e: { r: excelData.length - 1, c: columns.length - 1 } 
          }) 
        };
      }
      
      // 6. Adicionar worksheet ao workbook
      XLSX.utils.book_append_sheet(wb, ws, moduleTitle.substring(0, 31)); // Excel limita nome da aba a 31 caracteres
      
      // 7. Gerar arquivo Excel
      const excelBuffer = XLSX.write(wb, { 
        type: 'array', 
        bookType: 'xlsx'
      });
      
      // 9. Criar blob e fazer download
      const blob = new Blob([excelBuffer], { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const dateStr = new Date().toISOString().split('T')[0];
      link.download = `RTC_${moduleTitle.replace(/\s+/g, '_')}_${dateStr}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      console.log(`✅ Excel exportado com sucesso: ${filteredData.length} registros`);
    } catch (error) {
      console.error('Erro ao exportar Excel:', error);
      alert('Erro ao exportar para Excel. Verifique o console para mais detalhes.');
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden w-full">
      <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-4 justify-between items-center bg-slate-50/50">
        <div className="flex items-center gap-4 w-full sm:w-auto flex-wrap">
          <div className="relative w-full sm:w-80 flex-shrink-0">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
            <input
              type="text"
              placeholder="Pesquisar..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2c5282]/20 focus:border-[#2c5282] transition-all text-sm"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
            />
          </div>
          <button 
            onClick={exportToExcel}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 transition-all shadow-sm whitespace-nowrap"
          >
            📊 <span className="hidden sm:inline">Exportar</span> Excel
          </button>
        </div>
        <div className="text-sm text-slate-500 font-medium bg-slate-200/50 px-3 py-1 rounded-lg whitespace-nowrap">
          {filteredData.length} registros encontrados
        </div>
      </div>

      <div 
        className="overflow-x-auto relative" 
        style={{ 
          maxWidth: '100%', 
          WebkitOverflowScrolling: 'touch',
          scrollBehavior: 'smooth'
        }}
      >
        <div style={{ position: 'relative', width: '100%', overflow: 'visible' }}>
          <table ref={tableRef} className="w-full text-left border-collapse" style={{ minWidth: 'max-content', tableLayout: 'auto' }}>
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                {columns.map((col, colIdx) => {
                  const isFixed = fixedColumns > 0 && colIdx < fixedColumns;
                  // Calcular posição left: usar larguras calculadas ou fallback baseado no índice
                  let leftPosition = 0;
                  if (isFixed) {
                    if (columnWidths.length > 0 && columnWidths[colIdx] > 0) {
                      leftPosition = columnWidths.slice(0, colIdx).reduce((sum, width) => sum + width, 0);
                    } else {
                      // Fallback: larguras aproximadas baseadas no conteúdo esperado
                      const fallbackWidths = [150, 250, 120, 130]; // Aproximação para Código Item, Produto, Unidade, NCM
                      leftPosition = fallbackWidths.slice(0, colIdx).reduce((sum, width) => sum + width, 0);
                    }
                  }
                  return (
                    <th 
                      key={col.key}
                      onClick={() => toggleSort(col.key)}
                      className={`px-4 py-3 text-xs font-bold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100 transition-colors ${
                        isFixed ? 'sticky z-30 bg-slate-50 border-r-2 border-blue-400 shadow-[4px_0_6px_rgba(0,0,0,0.15)]' : ''
                      }`}
                      style={isFixed ? { 
                        left: `${leftPosition}px`,
                        position: 'sticky',
                        backgroundColor: '#f8fafc'
                      } : {}}
                    >
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        {col.label}
                        {sortKey === col.key && (sortDir === 'asc' ? '🔼' : '🔽')}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedData.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                  {columns.map((col, colIdx) => {
                    const isFixed = fixedColumns > 0 && colIdx < fixedColumns;
                    // Calcular posição left: usar larguras calculadas ou fallback baseado no índice
                    let leftPosition = 0;
                    if (isFixed) {
                      if (columnWidths.length > 0 && columnWidths[colIdx] > 0) {
                        leftPosition = columnWidths.slice(0, colIdx).reduce((sum, width) => sum + width, 0);
                      } else {
                        // Fallback: larguras aproximadas baseadas no conteúdo esperado
                        const fallbackWidths = [150, 250, 120, 130]; // Aproximação para Código Item, Produto, Unidade, NCM
                        leftPosition = fallbackWidths.slice(0, colIdx).reduce((sum, width) => sum + width, 0);
                      }
                    }
                    const bgColor = idx % 2 === 0 ? 'bg-slate-50' : 'bg-white';
                    return (
                      <td 
                        key={col.key} 
                        className={`px-4 py-3 text-sm text-slate-700 font-medium whitespace-nowrap ${
                          isFixed ? `sticky z-20 border-r-2 border-blue-400 shadow-[4px_0_6px_rgba(0,0,0,0.15)] ${bgColor}` : ''
                        }`}
                        style={isFixed ? { 
                          left: `${leftPosition}px`,
                          position: 'sticky',
                          backgroundColor: idx % 2 === 0 ? '#f8fafc' : '#ffffff'
                        } : {}}
                      >
                        {formatValue(row[col.key], col.type)}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {paginatedData.length === 0 && (
                <tr>
                  <td colSpan={columns.length} className="px-6 py-12 text-center text-slate-400">
                    Nenhum registro encontrado para a busca.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="p-4 border-t border-slate-100 flex justify-between items-center bg-slate-50/50">
        <button
          disabled={currentPage === 1}
          onClick={() => setCurrentPage(p => p - 1)}
          className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-white rounded-lg border border-slate-200 disabled:opacity-50 transition-all"
        >
          Anterior
        </button>
        <span className="text-sm text-slate-500 font-medium">
          Página {currentPage} de {totalPages || 1}
        </span>
        <button
          disabled={currentPage === totalPages || totalPages === 0}
          onClick={() => setCurrentPage(p => p + 1)}
          className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-white rounded-lg border border-slate-200 disabled:opacity-50 transition-all"
        >
          Próxima
        </button>
      </div>
    </div>
  );
};

export default DataTable;

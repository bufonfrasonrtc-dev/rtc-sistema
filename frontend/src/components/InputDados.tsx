import React, { useState, useEffect } from 'react';
import { getStoredToken } from '../services/authService';
import { useCompany } from '../contexts/CompanyContext';
import { API_URL } from '../config';

interface SpedSupplier {
  nome: string;
  cnpj: string;
  cpf: string;
}

interface SpedProduct {
  cod_item: string;      // #02
  descr_item: string;     // #03
  unid_inv: string;       // #06
  cod_ncm: string;       // #08
  aliq_icms: string;      // #12
}

interface ProcessedFile {
  file: File;
  suppliers: SpedSupplier[];
  products: SpedProduct[];
  status: 'pending' | 'processing' | 'completed' | 'error';
  error?: string;
  spedCnpj?: string; // CNPJ extraído do registro 0000
  cnpjValid?: boolean; // Se o CNPJ corresponde à empresa selecionada
}

const InputDados: React.FC = () => {
  const { selectedCompany, companies, loading: companiesLoading } = useCompany();
  const [files, setFiles] = useState<File[]>([]);
  const [processedFiles, setProcessedFiles] = useState<ProcessedFile[]>([]);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importMode, setImportMode] = useState<'single' | 'multiple' | 'folder'>('multiple');
  const [parsingProgress, setParsingProgress] = useState({ current: 0, total: 0 });
  const [suppliers, setSuppliers] = useState<SpedSupplier[]>([]);
  const [products, setProducts] = useState<SpedProduct[]>([]);
  const [importResult, setImportResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [saveProgress, setSaveProgress] = useState({ 
    step: '', 
    progress: 0, 
    total: 0,
    current: 0,  // Item atual sendo processado
    totalItems: 0  // Total de itens (fornecedores ou produtos)
  });
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [validatingInBackground, setValidatingInBackground] = useState(false);

  // Carregar dados salvos quando empresa for selecionada
  useEffect(() => {
    if (selectedCompany) {
      loadSavedData();
    } else {
      // Limpar dados se não houver empresa selecionada
      setFiles([]);
      setProcessedFiles([]);
      setSuppliers([]);
      setProducts([]);
      setImportResult(null);
    }
  }, [selectedCompany]);

  // Salvar dados processados no localStorage
  useEffect(() => {
    if (files.length > 0 || suppliers.length > 0 || products.length > 0) {
      const savedData = {
        files: files.map(f => ({ name: f.name, size: f.size, lastModified: f.lastModified })),
        suppliers,
        products,
        processedFiles: processedFiles.map(pf => ({
          fileName: pf.file.name,
          suppliers: pf.suppliers,
          products: pf.products,
          status: pf.status,
          error: pf.error
        })),
        selectedCompanyId: selectedCompany?.id,
        timestamp: Date.now()
      };
      localStorage.setItem('sped_processed_data', JSON.stringify(savedData));
    }
  }, [files, suppliers, products, processedFiles, selectedCompany]);

  const loadSavedData = () => {
    try {
      const saved = localStorage.getItem('sped_processed_data');
      if (saved) {
        const savedData = JSON.parse(saved);
        
        // Verificar se os dados são recentes (menos de 24 horas)
        const hoursSinceSaved = (Date.now() - savedData.timestamp) / (1000 * 60 * 60);
        if (hoursSinceSaved > 24) {
          localStorage.removeItem('sped_processed_data');
          return;
        }

        // Restaurar dados se a empresa selecionada for a mesma
        if (savedData.selectedCompanyId && selectedCompany && savedData.selectedCompanyId === selectedCompany.id) {
          setSuppliers(savedData.suppliers || []);
          setProducts(savedData.products || []);
          
          // Restaurar processedFiles (sem o objeto File completo, mas com as informações)
          if (savedData.processedFiles) {
            setProcessedFiles(savedData.processedFiles.map((pf: any) => ({
              file: { name: pf.fileName } as File,
              suppliers: pf.suppliers,
              products: pf.products,
              status: pf.status,
              error: pf.error
            })));
          }
          
          // Restaurar lista de arquivos (sem o objeto File completo)
          if (savedData.files) {
            setFiles(savedData.files.map((f: any) => ({
              name: f.name,
              size: f.size,
              lastModified: f.lastModified
            } as File)));
          }
        }
      }
    } catch (err) {
      console.error('Erro ao carregar dados salvos:', err);
      localStorage.removeItem('sped_processed_data');
    }
  };

  // Aplicar webkitdirectory quando o modo for pasta completa
  useEffect(() => {
    const folderInput = document.getElementById('sped-file-input-folder') as HTMLInputElement;
    const multipleInput = document.getElementById('sped-file-input-multiple') as HTMLInputElement;
    
    if (importMode === 'folder') {
      if (folderInput) {
        folderInput.setAttribute('webkitdirectory', '');
        folderInput.setAttribute('directory', '');
      }
    } else {
      if (folderInput) {
        folderInput.removeAttribute('webkitdirectory');
        folderInput.removeAttribute('directory');
      }
    }
    
    // Resetar apenas os valores dos inputs, mas manter os dados processados
    if (folderInput) folderInput.value = '';
    if (multipleInput) multipleInput.value = '';
  }, [importMode]);


  const parseSpedFile = async (fileContent: string) => {
    const lines = fileContent.split('\n');
    const parsedSuppliers: SpedSupplier[] = [];
    const parsedProducts: SpedProduct[] = [];
    let spedCnpj = '';

    for (const line of lines) {
      const trimmedLine = line.trim();
      if (!trimmedLine) continue;

      // Registro 0000 - Abertura do Arquivo Digital (contém CNPJ do estabelecimento)
      // Formato: |0000|COD_VER|COD_FIN|DT_INI|DT_FIN|NOME|CNPJ|CPF|UF|IE|COD_MUN|IM|SUFRAMA|IND_PERFIL|IND_ATIV|...
      if (trimmedLine.startsWith('|0000|')) {
        const parts = trimmedLine.split('|');
        // parts[0] = vazio, parts[1] = 0000, parts[2] = COD_VER, ..., parts[7] = CNPJ
        if (parts.length >= 8) {
          spedCnpj = parts[7] || '';
        }
      }

      // Registro 0150 - Participantes (Fornecedores)
      // Formato: |0150|COD_PART|NOME|COD_PAIS|CNPJ|CPF|IE|COD_MUN|SUFRAMA|END|NUM|COMPL|BAIRRO|
      // Mantemos apenas: nome (#03), cnpj (#05) e cpf (#06)
      if (trimmedLine.startsWith('|0150|')) {
        const parts = trimmedLine.split('|');
        // parts[3] = nome, parts[5] = cnpj, parts[6] = cpf
        if (parts.length >= 7) {
          const nome = parts[3] || '';
          const cnpj = parts[5] || '';
          const cpf = parts[6] || '';
          
          // Só adicionar se tiver pelo menos nome, CNPJ ou CPF
          if (nome.trim() || cnpj.trim() || cpf.trim()) {
            parsedSuppliers.push({
              nome: nome.trim(),
              cnpj: cnpj.trim(),
              cpf: cpf.trim()
            });
          }
        }
      }

      // Registro 0200 - Produtos
      // Formato: |0200|COD_ITEM|DESCR_ITEM|COD_BARRA|COD_ANT_ITEM|UNID_INV|TIPO_ITEM|COD_NCM|EX_IPI|COD_GEN|COD_LST|ALIQ_ICMS|CEST|
      // Mantemos apenas: cod_item (#02), descr_item (#03), unid_inv (#06), cod_ncm (#08), aliq_icms (#12)
      if (trimmedLine.startsWith('|0200|')) {
        const parts = trimmedLine.split('|');
        // parts[2] = cod_item (#02), parts[3] = descr_item (#03), parts[6] = unid_inv (#06), 
        // parts[8] = cod_ncm (#08), parts[12] = aliq_icms (#12)
        if (parts.length >= 13) {
          parsedProducts.push({
            cod_item: parts[2] || '',      // #02
            descr_item: parts[3] || '',     // #03
            unid_inv: parts[6] || '',       // #06
            cod_ncm: parts[8] || '',        // #08
            aliq_icms: parts[12] || ''      // #12
          });
        }
      }
    }

    return { suppliers: parsedSuppliers, products: parsedProducts, spedCnpj };
  };

  // Função para normalizar CNPJ (remover caracteres não numéricos)
  const normalizeCnpj = (cnpj: string): string => {
    return cnpj.replace(/\D/g, '');
  };

  // Função para validar se o CNPJ do SPED corresponde à empresa selecionada
  // Compara apenas o CNPJ base (8 primeiros dígitos) para permitir arquivos de diferentes filiais/estabelecimentos
  const validateCnpj = (spedCnpj: string, companyCnpj: string): boolean => {
    const normalizedSped = normalizeCnpj(spedCnpj);
    const normalizedCompany = normalizeCnpj(companyCnpj);
    
    // Comparar apenas os 8 primeiros dígitos (CNPJ base - empresa matriz)
    // Os últimos 6 dígitos identificam a filial/estabelecimento
    const spedBase = normalizedSped.substring(0, 8);
    const companyBase = normalizedCompany.substring(0, 8);
    
    // Validar que ambos têm pelo menos 8 dígitos e são iguais
    return spedBase.length === 8 && companyBase.length === 8 && spedBase === companyBase;
  };

  // Remover duplicatas baseado em chaves únicas
  const removeDuplicates = (suppliers: SpedSupplier[], products: SpedProduct[]) => {
    // Remover fornecedores duplicados (mesmo CNPJ, CPF ou nome)
    const uniqueSuppliers = new Map<string, SpedSupplier>();
    suppliers.forEach(supplier => {
      // Usar CNPJ como chave principal, se não tiver, usar CPF, se não tiver, usar nome
      const cnpjLimpo = supplier.cnpj ? supplier.cnpj.replace(/\D/g, '') : '';
      const cpfLimpo = supplier.cpf ? supplier.cpf.replace(/\D/g, '') : '';
      const key = cnpjLimpo || cpfLimpo || supplier.nome.trim().toLowerCase();
      if (key && !uniqueSuppliers.has(key)) {
        uniqueSuppliers.set(key, supplier);
      }
    });

    // Remover produtos duplicados (mesmo cod_item)
    const uniqueProducts = new Map<string, SpedProduct>();
    products.forEach(product => {
      const key = product.cod_item;
      if (key && !uniqueProducts.has(key)) {
        uniqueProducts.set(key, product);
      }
    });

    return {
      suppliers: Array.from(uniqueSuppliers.values()),
      products: Array.from(uniqueProducts.values())
    };
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length === 0) return;

    if (!selectedCompany) {
      setError('Selecione uma empresa antes de importar os arquivos');
      return;
    }

    // Filtrar apenas arquivos .txt
    const txtFiles = selectedFiles.filter(f => {
      const fileName = f.name.toLowerCase();
      return fileName.endsWith('.txt');
    });
    
    if (txtFiles.length === 0) {
      if (importMode === 'folder') {
        setError('Nenhum arquivo .txt encontrado na pasta selecionada. Certifique-se de que a pasta contém arquivos SPED Fiscal (.txt)');
      } else {
        setError('Nenhum arquivo .txt encontrado. Selecione arquivos SPED Fiscal (.txt)');
      }
      return;
    }

    // Verificar se já existem arquivos processados - se sim, adicionar aos existentes
    const existingFiles = files.map(f => f.name);
    const newFiles = txtFiles.filter(f => !existingFiles.includes(f.name));
    
    if (newFiles.length === 0) {
      setError('Todos os arquivos selecionados já foram processados. Selecione arquivos diferentes.');
      // Resetar input
      e.target.value = '';
      return;
    }

    setError('');
    setImportResult(null);
    setParsing(true);
    setParsingProgress({ current: 0, total: newFiles.length });

    // Manter dados existentes
    const existingSuppliers = [...suppliers];
    const existingProducts = [...products];
    const existingProcessed = [...processedFiles];
    
    const allSuppliers: SpedSupplier[] = [...existingSuppliers];
    const allProducts: SpedProduct[] = [...existingProducts];
    const processed: ProcessedFile[] = [...existingProcessed];

    try {
      // Processar apenas os novos arquivos
      for (let i = 0; i < newFiles.length; i++) {
        const file = newFiles[i];
        setParsingProgress({ current: i + 1, total: newFiles.length });

        const processedFile: ProcessedFile = {
          file,
          suppliers: [],
          products: [],
          status: 'processing'
        };

        try {
          const fileContent = await file.text();
          const parsed = await parseSpedFile(fileContent);
          
          processedFile.suppliers = parsed.suppliers;
          processedFile.products = parsed.products;
          processedFile.spedCnpj = parsed.spedCnpj;
          
          // Validar CNPJ se houver empresa selecionada e CNPJ no arquivo
          if (selectedCompany && parsed.spedCnpj) {
            processedFile.cnpjValid = validateCnpj(parsed.spedCnpj, selectedCompany.cnpj);
            
            if (!processedFile.cnpjValid) {
              processedFile.status = 'error';
              const spedBase = normalizeCnpj(parsed.spedCnpj).substring(0, 8);
              const companyBase = normalizeCnpj(selectedCompany.cnpj).substring(0, 8);
              processedFile.error = `INCOMPATIBILIDADE DE DADOS: O CNPJ base do arquivo (${spedBase} - arquivo: ${parsed.spedCnpj}) não corresponde ao CNPJ base da empresa selecionada (${companyBase} - empresa: ${selectedCompany.cnpj}). Os arquivos devem ser da mesma empresa matriz.`;
            } else {
              processedFile.status = 'completed';
              // Acumular dados apenas se CNPJ válido
              allSuppliers.push(...parsed.suppliers);
              allProducts.push(...parsed.products);
            }
          } else if (!parsed.spedCnpj) {
            processedFile.status = 'error';
            processedFile.error = 'Arquivo SPED inválido: Registro 0000 não encontrado ou CNPJ não identificado';
          } else {
            processedFile.status = 'completed';
            // Se não houver empresa selecionada, ainda permite processar (mas não salvar)
            allSuppliers.push(...parsed.suppliers);
            allProducts.push(...parsed.products);
          }
        } catch (err: any) {
          processedFile.status = 'error';
          processedFile.error = err.message;
        }

        processed.push(processedFile);
        setProcessedFiles([...processed]);
      }

      // Remover duplicatas de todos os dados (existentes + novos)
      const unique = removeDuplicates(allSuppliers, allProducts);
      
      // Atualizar arquivos (adicionar novos aos existentes)
      setFiles([...files, ...newFiles]);
      setSuppliers(unique.suppliers);
      setProducts(unique.products);
      setProcessedFiles(processed);
    } catch (err: any) {
      setError('Erro ao processar arquivos SPED: ' + err.message);
    } finally {
      setParsing(false);
      setParsingProgress({ current: 0, total: 0 });
      // Resetar input para permitir selecionar novamente
      e.target.value = '';
    }
  };

  const handleClearData = () => {
    if (window.confirm('Tem certeza que deseja limpar todos os dados processados? Esta ação não pode ser desfeita.')) {
      setFiles([]);
      setProcessedFiles([]);
      setSuppliers([]);
      setProducts([]);
      setImportResult(null);
      setError('');
      
      // Limpar localStorage
      localStorage.removeItem('sped_processed_data');
      
      // Resetar inputs
      const folderInput = document.getElementById('sped-file-input-folder') as HTMLInputElement;
      const multipleInput = document.getElementById('sped-file-input-multiple') as HTMLInputElement;
      if (folderInput) folderInput.value = '';
      if (multipleInput) multipleInput.value = '';
    }
  };

  // Revalidar CNPJs dos arquivos processados com a nova lógica (CNPJ base)
  const handleRevalidateCnpj = () => {
    if (!selectedCompany) {
      setError('Selecione uma empresa antes de revalidar');
      return;
    }

    const revalidatedFiles = processedFiles.map(pf => {
      if (pf.spedCnpj) {
        const newCnpjValid = validateCnpj(pf.spedCnpj, selectedCompany.cnpj);
        return {
          ...pf,
          cnpjValid: newCnpjValid,
          status: newCnpjValid ? 'completed' : 'error',
          error: newCnpjValid ? undefined : `INCOMPATIBILIDADE DE DADOS: O CNPJ base do arquivo (${normalizeCnpj(pf.spedCnpj).substring(0, 8)} - arquivo: ${pf.spedCnpj}) não corresponde ao CNPJ base da empresa selecionada (${normalizeCnpj(selectedCompany.cnpj).substring(0, 8)} - empresa: ${selectedCompany.cnpj}). Os arquivos devem ser da mesma empresa matriz.`
        };
      }
      return pf;
    });

    setProcessedFiles(revalidatedFiles);
    
    // Reacumular suppliers e products apenas dos arquivos válidos
    const validFiles = revalidatedFiles.filter(pf => pf.cnpjValid !== false);
    const allSuppliers: SpedSupplier[] = [];
    const allProducts: SpedProduct[] = [];
    
    validFiles.forEach(pf => {
      allSuppliers.push(...pf.suppliers);
      allProducts.push(...pf.products);
    });

    const { suppliers: uniqueSuppliers, products: uniqueProducts } = removeDuplicates(allSuppliers, allProducts);
    setSuppliers(uniqueSuppliers);
    setProducts(uniqueProducts);
    
    setError('');
  };

  const handleSaveData = async () => {
    if (!selectedCompany) {
      setError('Selecione uma empresa antes de salvar');
      return;
    }

    if (suppliers.length === 0 && products.length === 0) {
      setError('Nenhum dado para salvar. Processe os arquivos SPED primeiro.');
      return;
    }

    // Verificar se há arquivos com CNPJ incompatível
    const invalidFiles = processedFiles.filter(pf => pf.cnpjValid === false);
    if (invalidFiles.length > 0) {
      setError(`Não é possível salvar: ${invalidFiles.length} arquivo(s) com CNPJ incompatível. Remova os arquivos incompatíveis antes de salvar.`);
      return;
    }

    // Verificar se há arquivos sem CNPJ identificado
    const filesWithoutCnpj = processedFiles.filter(pf => !pf.spedCnpj && pf.status === 'completed');
    if (filesWithoutCnpj.length > 0) {
      setError(`Não é possível salvar: ${filesWithoutCnpj.length} arquivo(s) sem CNPJ identificado no registro 0000. Verifique se os arquivos são válidos.`);
      return;
    }

    setImporting(true);
    setError('');
    setSaveSuccess(false);
    setImportResult(null);
    setValidatingInBackground(false);
    
    // Calcular total de etapas
    const totalSteps = (suppliers.length > 0 ? 1 : 0) + (products.length > 0 ? 1 : 0);
    let currentStep = 0;

    try {
      const token = getStoredToken();
      if (!token) {
        setError('Você precisa estar autenticado');
        setImporting(false);
        return;
      }

      const results: any = {
        suppliers: null,
        products: null
      };

      // Importar fornecedores se houver
      if (suppliers.length > 0) {
        currentStep++;
        setSaveProgress({ 
          step: `Salvando fornecedores...`, 
          progress: currentStep, 
          total: totalSteps,
          current: 0,
          totalItems: suppliers.length
        });
        
        try {
          // Processar fornecedores em lotes para mostrar progresso
          const BATCH_SIZE = 100; // Processar 100 fornecedores por vez (otimizado no backend)
          const batches: SpedSupplier[][] = [];
          
          for (let i = 0; i < suppliers.length; i += BATCH_SIZE) {
            batches.push(suppliers.slice(i, i + BATCH_SIZE));
          }

          let importedCount = 0;
          const allImported: any[] = [];
          const allErrors: any[] = [];

          for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
            const batch = batches[batchIndex];
            
            // Atualizar progresso
            setSaveProgress({ 
              step: `Salvando fornecedores... (${importedCount + batch.length} de ${suppliers.length})`, 
              progress: currentStep, 
              total: totalSteps,
              current: importedCount + batch.length,
              totalItems: suppliers.length
            });

            // Adicionar timeout de 120 segundos por lote (requests de importação podem ser pesadas)
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 120000);
            
            try {
              const suppliersResponse = await fetch(`${API_URL}/sped/import-suppliers`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                  companyId: selectedCompany.id,
                  suppliers: batch
                }),
                signal: controller.signal
              });
              
              clearTimeout(timeoutId);
              const suppliersData = await suppliersResponse.json();

              if (!suppliersResponse.ok) {
                throw new Error(suppliersData.error || 'Erro ao importar fornecedores');
              }

              importedCount += suppliersData.imported || 0;
              if (suppliersData.details) {
                allErrors.push(...suppliersData.details);
              }
            } catch (fetchError: any) {
              clearTimeout(timeoutId);
              if (fetchError.name === 'AbortError') {
                throw new Error(`Timeout ao importar fornecedores: a requisição demorou mais de 30 segundos`);
              }
              throw fetchError;
            }
          }

          results.suppliers = {
            message: `${importedCount} fornecedor(es) importado(s) com sucesso`,
            imported: importedCount,
            errors: allErrors.length,
            details: allErrors.length > 0 ? allErrors : undefined
          };
        } catch (err: any) {
          console.error('Erro ao importar fornecedores:', err);
          results.suppliers = { error: err.message };
        }
      }

      // Importar produtos se houver
      if (products.length > 0) {
        currentStep++;
        setSaveProgress({ 
          step: `Salvando produtos...`, 
          progress: currentStep, 
          total: totalSteps,
          current: 0,
          totalItems: products.length
        });
        
        try {
          // Processar produtos em lotes para mostrar progresso
          const BATCH_SIZE = 100; // Processar 100 produtos por vez (otimizado no backend)
          const batches: SpedProduct[][] = [];
          
          for (let i = 0; i < products.length; i += BATCH_SIZE) {
            batches.push(products.slice(i, i + BATCH_SIZE));
          }

          let importedCount = 0;
          const allImported: any[] = [];
          const allErrors: any[] = [];

          for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
            const batch = batches[batchIndex];
            
            // Atualizar progresso
            setSaveProgress({ 
              step: `Salvando produtos... (${importedCount + batch.length} de ${products.length})`, 
              progress: currentStep, 
              total: totalSteps,
              current: importedCount + batch.length,
              totalItems: products.length
            });

            // Adicionar timeout de 120 segundos por lote (requests de importação podem ser pesadas)
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 120000);
            
            try {
              const productsResponse = await fetch(`${API_URL}/sped/import-products`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                  companyId: selectedCompany.id,
                  products: batch
                }),
                signal: controller.signal
              });
              
              clearTimeout(timeoutId);

              const productsData = await productsResponse.json();

              if (!productsResponse.ok) {
                throw new Error(productsData.error || 'Erro ao importar produtos');
              }

              importedCount += productsData.imported || 0;
              if (productsData.details) {
                allErrors.push(...productsData.details);
              }
            } catch (fetchError: any) {
              clearTimeout(timeoutId);
              if (fetchError.name === 'AbortError') {
                throw new Error(`Timeout ao importar lote ${batchIndex + 1}: a requisição demorou mais de 30 segundos`);
              }
              throw fetchError;
            }
          }

          results.products = {
            message: `${importedCount} produto(s) importado(s) com sucesso`,
            imported: importedCount,
            errors: allErrors.length,
            details: allErrors.length > 0 ? allErrors : undefined
          };
        } catch (err: any) {
          console.error('Erro ao importar produtos:', err);
          results.products = { error: err.message };
        }
      }

      setImportResult(results);

      // Verificar se tudo foi salvo com sucesso
      const suppliersSuccess = !results.suppliers || !results.suppliers.error;
      const productsSuccess = !results.products || !results.products.error;
      const allSuccess = suppliersSuccess && productsSuccess;

      if (allSuccess) {
        setSaveSuccess(true);
        localStorage.removeItem('sped_processed_data');
        // Não há mais validação automática em background na importação
        setValidatingInBackground(false);
        
        // Limpar mensagem de sucesso após 8 segundos
        setTimeout(() => {
          setSaveSuccess(false);
        }, 8000);
      }

      // NÃO limpar os dados da tela - permitir adicionar mais dados
    } catch (err: any) {
      setError('Erro ao salvar dados: ' + err.message);
      setValidatingInBackground(false);
    } finally {
      setImporting(false);
      setSaveProgress({ step: '', progress: 0, total: 0, current: 0, totalItems: 0 });
    }
  };

  return (
    <div className="space-y-6">
      {/* Aviso se não houver empresa selecionada */}
      {!selectedCompany && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6 text-center">
          <p className="text-yellow-800 font-semibold mb-2">
            ⚠ Selecione uma empresa no seletor acima para começar a importação de dados
          </p>
          <p className="text-yellow-600 text-sm">
            A empresa selecionada será usada em toda a plataforma (multiempresas)
          </p>
        </div>
      )}

      {/* Upload de Arquivo SPED */}
      {selectedCompany && (
        <div className="bg-white rounded-2xl shadow-lg p-6 border border-slate-200">
          <h2 className="text-2xl font-bold text-slate-900 mb-4">Importação do SPED Fiscal</h2>
          <p className="text-slate-600 mb-4">
            Selecione um ou vários arquivos SPED Fiscal (.txt) ou uma pasta completa para importar os dados dos registros 0150 (Fornecedores) e 0200 (Produtos)
          </p>

          {/* Modo de Importação */}
          <div className="mb-4 flex gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                id="import-mode-multiple"
                type="radio"
                name="importMode"
                value="multiple"
                checked={importMode === 'multiple'}
                onChange={(e) => setImportMode(e.target.value as 'multiple')}
                disabled={parsing || importing}
                className="w-4 h-4 text-[#2c5282]"
              />
              <span className="text-sm font-medium text-slate-700">Múltiplos Arquivos</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                id="import-mode-folder"
                type="radio"
                name="importMode"
                value="folder"
                checked={importMode === 'folder'}
                onChange={(e) => setImportMode(e.target.value as 'folder')}
                disabled={parsing || importing}
                className="w-4 h-4 text-[#2c5282]"
              />
              <span className="text-sm font-medium text-slate-700">Pasta Completa</span>
            </label>
          </div>

          {/* Área de Upload */}
          <div className="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center hover:border-[#2c5282] transition-colors">
            {/* Input para múltiplos arquivos */}
            {importMode === 'multiple' && (
              <input
                type="file"
                accept=".txt"
                multiple={true}
                onChange={handleFileChange}
                disabled={parsing || importing}
                className="hidden"
                id="sped-file-input-multiple"
                name="sped-file-input-multiple"
              />
            )}
            {/* Input para pasta completa - sempre presente mas oculto quando não é o modo */}
            <input
              type="file"
              onChange={handleFileChange}
              disabled={parsing || importing || importMode !== 'folder'}
              className="hidden"
              id="sped-file-input-folder"
              name="sped-file-input-folder"
            />
            <label
              htmlFor={importMode === 'folder' ? 'sped-file-input-folder' : 'sped-file-input-multiple'}
              className={`cursor-pointer flex flex-col items-center gap-4 ${parsing || importing ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <div className="text-5xl">
                {importMode === 'folder' ? '📁' : '📄'}
              </div>
              <div>
                <p className="text-lg font-semibold text-slate-900">
                  {files.length > 0 
                    ? `${files.length} arquivo(s) processado(s) - Clique para adicionar mais` 
                    : importMode === 'folder'
                    ? 'Clique para selecionar pasta com arquivos SPED'
                    : 'Clique para selecionar arquivo(s) SPED'}
                </p>
                <p className="text-sm text-slate-500 mt-1">
                  {files.length > 0 
                    ? 'Você pode adicionar mais arquivos individuais mesmo após processar uma pasta'
                    : importMode === 'folder' 
                    ? 'Todos os arquivos .txt da pasta serão importados'
                    : 'Selecione um ou vários arquivos .txt do SPED Fiscal'}
                </p>
              </div>
            </label>
          </div>

          {/* Lista de Arquivos Selecionados */}
          {files.length > 0 && (
            <div className="mt-4 bg-slate-50 rounded-lg p-4 border border-slate-200">
              <p className="text-sm font-semibold text-slate-700 mb-2">
                Arquivos selecionados ({files.length}):
              </p>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {files.map((file, index) => (
                  <div key={index} className="text-xs text-slate-600 flex items-center gap-2">
                    <span className="text-slate-400">•</span>
                    <span className="truncate">{file.name}</span>
                    <span className="text-slate-400">({(file.size / 1024).toFixed(1)} KB)</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Barra de Progresso */}
          {parsing && (
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between text-sm text-slate-600">
                <span>Processando arquivos SPED...</span>
                <span>{parsingProgress.current} / {parsingProgress.total}</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2.5">
                <div 
                  className="bg-[#2c5282] h-2.5 rounded-full transition-all duration-300"
                  style={{ width: `${(parsingProgress.current / parsingProgress.total) * 100}%` }}
                ></div>
              </div>
              {parsingProgress.total > 0 && (
                <p className="text-xs text-slate-500 text-center">
                  Arquivo: {files[parsingProgress.current - 1]?.name || '...'}
                </p>
              )}
            </div>
          )}

          {/* Status dos Arquivos Processados */}
          {processedFiles.length > 0 && !parsing && (
            <div className="mt-4 bg-slate-50 rounded-lg p-4 border border-slate-200">
              <p className="text-sm font-semibold text-slate-700 mb-2">
                Status do processamento:
              </p>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {processedFiles.map((pf, index) => (
                  <div key={index} className="text-xs flex items-center gap-2">
                    {pf.status === 'completed' && (
                      <span className="text-green-600">✓</span>
                    )}
                    {pf.status === 'error' && (
                      <span className="text-red-600 font-bold">⚠</span>
                    )}
                    {pf.status === 'completed' && pf.cnpjValid === false && (
                      <span className="text-red-600 font-bold">⚠</span>
                    )}
                    {pf.status === 'completed' && pf.cnpjValid !== false && (
                      <span className="text-green-600">✓</span>
                    )}
                    {pf.status === 'processing' && (
                      <span className="text-blue-600 animate-spin">⟳</span>
                    )}
                    <span className="truncate flex-1">{pf.file.name}</span>
                    {pf.status === 'completed' && (
                      <span className="text-slate-500">
                        ({pf.suppliers.length} fornecedores, {pf.products.length} produtos)
                      </span>
                    )}
                    {pf.status === 'error' && (
                      <div className="ml-6 mt-1">
                        <span className="text-red-600 text-xs font-semibold block">{pf.error}</span>
                        {pf.spedCnpj && (
                          <span className="text-red-500 text-xs">CNPJ no arquivo: {pf.spedCnpj}</span>
                        )}
                      </div>
                    )}
                    {pf.status === 'completed' && pf.cnpjValid === false && (
                      <div className="ml-6 mt-1">
                        <span className="text-red-600 text-xs font-semibold block">{pf.error}</span>
                        {pf.spedCnpj && (
                          <span className="text-red-500 text-xs">CNPJ no arquivo: {pf.spedCnpj}</span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 bg-red-50 border-2 border-red-400 text-red-800 px-4 py-3 rounded-lg">
              <div className="flex items-start gap-2">
                <span className="text-xl">⚠</span>
                <div>
                  <p className="font-bold mb-1">Erro de Validação</p>
                  <p>{error}</p>
                </div>
              </div>
            </div>
          )}

          {/* Mensagem de Sucesso - CNPJs Validados */}
          {processedFiles.length > 0 && 
           processedFiles.every(pf => pf.cnpjValid !== false && pf.spedCnpj) && 
           selectedCompany && (
            <div className="mt-4 bg-green-50 border-2 border-green-400 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <span className="text-2xl">✓</span>
                <div className="flex-1">
                  <h3 className="font-bold text-green-900 mb-2">CNPJs VALIDADOS COM SUCESSO</h3>
                  <p className="text-green-800 mb-2">
                    Todos os arquivos SPED foram validados e correspondem à empresa selecionada:
                  </p>
                  <div className="bg-white border border-green-200 rounded p-3 mb-2">
                    <p className="text-sm font-semibold text-green-900">
                      Empresa Selecionada: {selectedCompany?.nomeEmpresa || selectedCompany?.razaoSocial} - CNPJ Base: {normalizeCnpj(selectedCompany?.cnpj || '').substring(0, 8)}
                    </p>
                    <p className="text-xs text-green-700 mt-1">
                      CNPJ Completo: {selectedCompany?.cnpj}
                    </p>
                  </div>
                  <div className="bg-green-100 border border-green-300 rounded p-3">
                    <p className="text-sm text-green-800 font-semibold mb-1">
                      ✓ {processedFiles.length} arquivo(s) validado(s) com sucesso
                    </p>
                    <p className="text-xs text-green-700">
                      Todos os arquivos pertencem à mesma empresa matriz (mesmo CNPJ base). 
                      Arquivos de diferentes filiais/estabelecimentos são aceitos.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Aviso de Incompatibilidade de CNPJ */}
          {processedFiles.some(pf => pf.cnpjValid === false) && selectedCompany && (
            <div className="mt-4 bg-orange-50 border-2 border-orange-400 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <span className="text-2xl">⚠</span>
                <div className="flex-1">
                  <h3 className="font-bold text-orange-900 mb-2">INCOMPATIBILIDADE DE DADOS DETECTADA</h3>
                  <p className="text-orange-800 mb-2">
                    Um ou mais arquivos SPED não correspondem ao CNPJ da empresa selecionada:
                  </p>
                  <div className="bg-white border border-orange-200 rounded p-3 mb-2">
                    <p className="text-sm font-semibold text-orange-900">
                      Empresa Selecionada: {selectedCompany?.nomeEmpresa || selectedCompany?.razaoSocial} - CNPJ: {selectedCompany?.cnpj}
                    </p>
                  </div>
                  <ul className="list-disc list-inside text-sm text-orange-800 space-y-1 mb-3">
                    {processedFiles.filter(pf => pf.cnpjValid === false).map((pf, idx) => (
                      <li key={idx}>
                        <strong>{pf.file.name}</strong> - CNPJ no arquivo: {pf.spedCnpj || 'Não identificado'}
                      </li>
                    ))}
                  </ul>
                  <div className="flex gap-2 mt-3">
                    <button
                      onClick={handleRevalidateCnpj}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors text-sm"
                    >
                      🔄 Revalidar CNPJs (Comparar CNPJ Base)
                    </button>
                    <button
                      onClick={handleClearData}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors text-sm"
                    >
                      🗑️ Limpar Todos os Arquivos
                    </button>
                  </div>
                  <p className="text-sm text-orange-700 mt-2 font-semibold">
                    💡 Dica: Clique em "Revalidar CNPJs" para verificar se os arquivos pertencem à mesma empresa matriz (mesmo CNPJ base).
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Resumo dos Dados Processados */}
          {(suppliers.length > 0 || products.length > 0) && !parsing && (
            <div className="mt-6 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                <h3 className="text-lg font-bold text-slate-900 mb-4">Resumo dos Dados Processados</h3>
                
                {suppliers.length > 0 && (
                  <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                    <p className="font-semibold text-green-900">
                      ✓ {suppliers.length} Fornecedor(es) encontrado(s) no registro 0150
                      {files.length > 1 && ` (de ${files.length} arquivo(s))`}
                    </p>
                    <p className="text-sm text-green-700 mt-1">
                      {files.length > 1 && 'Dados consolidados e duplicatas removidas. '}
                      Serão salvos em: <strong>Regimes Tributários dos Fornecedores</strong>
                    </p>
                  </div>
                )}

                {products.length > 0 && (
                  <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="font-semibold text-blue-900">
                      ✓ {products.length} Produto(s) encontrado(s) no registro 0200
                      {files.length > 1 && ` (de ${files.length} arquivo(s))`}
                    </p>
                    <p className="text-sm text-blue-700 mt-1">
                      {files.length > 1 && 'Dados consolidados e duplicatas removidas. '}
                      Serão salvos em: <strong>Produtos</strong>
                    </p>
                  </div>
                )}

                <div className="flex justify-end gap-3 mt-4">
                  <button
                    onClick={handleClearData}
                    disabled={importing || parsing}
                    className="px-6 py-3 bg-slate-500 text-white rounded-lg font-bold hover:bg-slate-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg flex items-center gap-2"
                  >
                    🗑️ Limpar Dados
                  </button>
                  <button
                    onClick={handleSaveData}
                    disabled={importing || parsing || (suppliers.length === 0 && products.length === 0)}
                    className="px-8 py-3 bg-[#2c5282] text-white rounded-lg font-bold hover:bg-[#2a4f7a] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg flex items-center gap-2"
                  >
                    {importing ? (
                      <>
                        <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        Salvando...
                      </>
                    ) : (
                      <>
                        💾 SALVAR DADOS
                      </>
                    )}
                  </button>
                </div>

                {/* Barra de Progresso do Salvamento */}
                {importing && saveProgress.total > 0 && (
                  <div className="mt-4 bg-slate-100 rounded-lg p-4 border border-slate-200">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-semibold text-slate-700">{saveProgress.step}</span>
                      <span className="text-sm text-slate-600">
                        {saveProgress.totalItems > 0 
                          ? `${saveProgress.current} de ${saveProgress.totalItems} itens` 
                          : `${saveProgress.progress} de ${saveProgress.total} etapas`}
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
                      <div
                        className="bg-[#2c5282] h-full rounded-full transition-all duration-300 ease-out"
                        style={{ 
                          width: saveProgress.totalItems > 0
                            ? `${(saveProgress.current / saveProgress.totalItems) * 100}%`
                            : `${(saveProgress.progress / saveProgress.total) * 100}%`
                        }}
                      ></div>
                    </div>
                    {validatingInBackground && (
                      <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                        <div className="inline-block animate-spin rounded-full h-3 w-3 border-b-2 border-slate-600"></div>
                        <span>Validação tributária rodando em background (não bloqueia a importação)</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Mensagem de Sucesso */}
                {saveSuccess && (
                  <div className="mt-4 bg-green-50 border-2 border-green-400 rounded-lg p-4 animate-fade-in">
                    <div className="flex items-center gap-3">
                      <div className="flex-shrink-0">
                        <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center">
                          <span className="text-white text-xl font-bold">✓</span>
                        </div>
                      </div>
                      <div className="flex-1">
                        <h3 className="text-lg font-bold text-green-900 mb-1">
                          Dados salvos com sucesso!
                        </h3>
                        <p className="text-sm text-green-700">
                          {suppliers.length > 0 && products.length > 0 
                            ? 'Fornecedores e produtos foram salvos no banco de dados.'
                            : suppliers.length > 0 
                              ? 'Fornecedores foram salvos no banco de dados.'
                              : 'Produtos foram salvos no banco de dados.'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Resultados da Importação (apenas se houver erros ou detalhes) */}
          {importResult && !saveSuccess && (
            <div className="mt-6 space-y-4">
              <div className="bg-emerald-50 border-2 border-emerald-300 rounded-lg p-6">
                <h3 className="text-lg font-bold text-emerald-900 mb-4 flex items-center gap-2">
                  <span className="text-2xl">✓</span>
                  Dados Salvos com Sucesso!
                </h3>
                
                <div className="space-y-3">
                  {importResult.suppliers && !importResult.suppliers.error && (
                    <div className="bg-white border border-green-200 rounded-lg p-3">
                      <p className="font-semibold text-green-900">
                        ✓ {importResult.suppliers.imported} Fornecedor(es) salvo(s) com sucesso!
                      </p>
                      {importResult.suppliers.errors > 0 && (
                        <p className="text-sm text-orange-700 mt-1">
                          ⚠ {importResult.suppliers.errors} erro(s) durante o salvamento
                        </p>
                      )}
                    </div>
                  )}

                  {importResult.suppliers?.error && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                      <p className="font-semibold text-red-900">
                        ✗ Erro ao salvar fornecedores: {importResult.suppliers.error}
                      </p>
                    </div>
                  )}

                  {importResult.products && !importResult.products.error && (
                    <div className="bg-white border border-blue-200 rounded-lg p-3">
                      <p className="font-semibold text-blue-900">
                        ✓ {importResult.products.imported} Produto(s) salvo(s) com sucesso!
                      </p>
                      {importResult.products.errors > 0 && (
                        <p className="text-sm text-orange-700 mt-1">
                          ⚠ {importResult.products.errors} erro(s) durante o salvamento
                        </p>
                      )}
                    </div>
                  )}

                  {importResult.products?.error && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                      <p className="font-semibold text-red-900">
                        ✗ Erro ao salvar produtos: {importResult.products.error}
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-4 border-t border-emerald-200">
                  <p className="text-sm text-emerald-700 mb-2">
                    ✓ Os dados foram salvos no banco de dados. Você pode visualizá-los em <strong>Dados Gerados</strong>.
                  </p>
                  <p className="text-sm text-emerald-600 font-semibold">
                    💡 Você pode continuar adicionando mais arquivos para acumular dados no banco!
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

    </div>
  );
};

export default InputDados;

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script para extrair códigos NCM do Anexo 1 de um arquivo HTML
"""

import re
from pathlib import Path
from bs4 import BeautifulSoup

def extrair_ncm_anexo1(arquivo_html):
    """
    Extrai os códigos NCM do Anexo 1 de um arquivo HTML
    
    Args:
        arquivo_html: Caminho para o arquivo HTML
        
    Returns:
        Lista de códigos NCM encontrados
    """
    try:
        # Ler o arquivo HTML
        print(f"Lendo arquivo: {arquivo_html}")
        with open(arquivo_html, 'r', encoding='utf-8') as f:
            conteudo = f.read()
        
        print(f"Tamanho do arquivo: {len(conteudo)} caracteres")
        
        # Parse HTML com BeautifulSoup
        soup = BeautifulSoup(conteudo, 'html.parser')
        
        # Extrair todo o texto
        texto = soup.get_text()
        
        print(f"Tamanho do texto extraído: {len(texto)} caracteres")
        
        # Procurar por seções relacionadas ao Anexo 1
        linhas = texto.split('\n')
        print(f"Total de linhas: {len(linhas)}")
        
        ncms = []
        anexo1_encontrado = False
        
        # Padrões para identificar NCM
        padrao_ncm_8digitos = re.compile(r'\b\d{8}\b')
        padrao_ncm_pontos = re.compile(r'\b\d{4}\.\d{2}\.\d{2}\b')
        padrao_anexo = re.compile(r'anexo\s*(?:1|I)', re.IGNORECASE)
        
        # Procurar por seção do Anexo 1
        for i, linha in enumerate(linhas):
            if padrao_anexo.search(linha):
                print(f"Anexo 1 encontrado na linha {i}: {linha[:100]}")
                anexo1_encontrado = True
                
                # Procurar NCMs nas próximas linhas (até encontrar outro anexo)
                for j in range(i, min(i + 1000, len(linhas))):
                    linha_atual = linhas[j]
                    
                    # Verificar se chegou a outro anexo
                    if j > i and re.search(r'anexo\s*(?:2|II)', linha_atual, re.IGNORECASE):
                        print(f"Fim do Anexo 1 encontrado na linha {j}")
                        break
                    
                    # Procurar códigos NCM com 8 dígitos
                    ncms_8dig = padrao_ncm_8digitos.findall(linha_atual)
                    ncms.extend(ncms_8dig)
                    
                    # Procurar códigos NCM com pontos
                    ncms_pontos = padrao_ncm_pontos.findall(linha_atual)
                    # Converter formato com pontos para 8 dígitos
                    for ncm in ncms_pontos:
                        ncm_limpo = ncm.replace('.', '')
                        ncms.append(ncm_limpo)
                
                break
        
        if not anexo1_encontrado:
            print("\nAnexo 1 não encontrado explicitamente. Procurando por códigos NCM em todo o documento...")
            
            # Se não encontrou referência ao Anexo 1, procurar por códigos NCM em todo o documento
            for linha in linhas:
                ncms_8dig = padrao_ncm_8digitos.findall(linha)
                ncms.extend(ncms_8dig)
                
                ncms_pontos = padrao_ncm_pontos.findall(linha)
                for ncm in ncms_pontos:
                    ncm_limpo = ncm.replace('.', '')
                    ncms.append(ncm_limpo)
        
        # Remover duplicatas e ordenar
        ncms_unicos = sorted(list(set(ncms)))
        
        print(f"\nTotal de códigos NCM encontrados: {len(ncms_unicos)}")
        
        return ncms_unicos
        
    except Exception as e:
        print(f"Erro ao processar arquivo: {e}")
        import traceback
        traceback.print_exc()
        return []

def salvar_ncms(ncms, arquivo_saida):
    """
    Salva os códigos NCM em um arquivo de texto
    
    Args:
        ncms: Lista de códigos NCM
        arquivo_saida: Caminho para o arquivo de saída
    """
    try:
        with open(arquivo_saida, 'w', encoding='utf-8') as f:
            f.write("# Códigos NCM do Anexo 1\n")
            f.write("# " + "=" * 50 + "\n\n")
            
            for ncm in ncms:
                # Formatar NCM com pontos: 0000.00.00
                ncm_formatado = f"{ncm[:4]}.{ncm[4:6]}.{ncm[6:8]}"
                f.write(f"{ncm} - {ncm_formatado}\n")
        
        print(f"\nCódigos NCM salvos em: {arquivo_saida}")
        
    except Exception as e:
        print(f"Erro ao salvar arquivo: {e}")

def main():
    """Função principal"""
    # Caminho do arquivo HTML
    arquivo_html = Path(__file__).parent.parent / "view-source_https___dfe-portal.svrs.rs.gov.br_CFF_ClassificacaoTributaria.html"
    
    if not arquivo_html.exists():
        print(f"Arquivo não encontrado: {arquivo_html}")
        return
    
    # Extrair NCMs
    ncms = extrair_ncm_anexo1(arquivo_html)
    
    if ncms:
        # Salvar em arquivo
        arquivo_saida = Path(__file__).parent / "ncm_anexo1.txt"
        salvar_ncms(ncms, arquivo_saida)
        
        # Exibir primeiros resultados
        print("\n" + "=" * 50)
        print("Primeiros 20 códigos NCM encontrados:")
        print("=" * 50)
        for i, ncm in enumerate(ncms[:20], 1):
            ncm_formatado = f"{ncm[:4]}.{ncm[4:6]}.{ncm[6:8]}"
            print(f"{i:3d}. {ncm} - {ncm_formatado}")
        
        if len(ncms) > 20:
            print(f"\n... e mais {len(ncms) - 20} códigos NCM.")
    else:
        print("\nNenhum código NCM encontrado.")

if __name__ == "__main__":
    main()



#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script para consultar a API do IBGE e contar quantas atividades CNAE analíticas (7 dígitos) existem
"""

import requests
import json
import time
import sys
from typing import List, Dict

# Configurar encoding para Windows
if sys.platform == 'win32':
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

API_BASE_URL = "https://servicodados.ibge.gov.br/api/v2/cnae"

def buscar_todas_subclasses() -> List[Dict]:
    """
    Busca todas as subclasses CNAE (atividades analíticas) da API do IBGE
    """
    print("Consultando API do IBGE para obter todas as subclasses CNAE...")
    print()
    
    try:
        # A API do IBGE permite listar todas as subclasses
        # Vamos tentar diferentes endpoints
        endpoints = [
            f"{API_BASE_URL}/subclasses",
            f"{API_BASE_URL}/subclasses?view=nivel",
        ]
        
        subclasses = []
        
        for endpoint in endpoints:
            try:
                print(f"Tentando endpoint: {endpoint}")
                response = requests.get(endpoint, timeout=30)
                
                if response.status_code == 200:
                    data = response.json()
                    
                    # A resposta pode ser um array ou um objeto com array
                    if isinstance(data, list):
                        subclasses = data
                    elif isinstance(data, dict) and 'data' in data:
                        subclasses = data['data']
                    elif isinstance(data, dict) and isinstance(data.get('subclasses'), list):
                        subclasses = data['subclasses']
                    
                    if subclasses:
                        print(f"[OK] {len(subclasses)} subclasses encontradas!")
                        break
                else:
                    print(f"  Status {response.status_code}: {response.text[:100]}")
                    
            except requests.exceptions.RequestException as e:
                print(f"  Erro ao consultar: {e}")
                continue
        
        # Se não encontrou via endpoint direto, tentar buscar por classes e depois subclasses
        if not subclasses:
            print()
            print("Tentando buscar via classes...")
            try:
                # Buscar todas as classes primeiro
                classes_response = requests.get(f"{API_BASE_URL}/classes", timeout=30)
                if classes_response.status_code == 200:
                    classes = classes_response.json()
                    if isinstance(classes, list):
                        print(f"Encontradas {len(classes)} classes. Buscando subclasses...")
                        
                        # Para cada classe, buscar suas subclasses
                        total_subclasses = 0
                        for i, classe in enumerate(classes[:10]):  # Limitar a 10 para teste
                            classe_id = classe.get('id') or classe.get('codigo')
                            if classe_id:
                                try:
                                    subclasse_response = requests.get(
                                        f"{API_BASE_URL}/classes/{classe_id}/subclasses",
                                        timeout=10
                                    )
                                    if subclasse_response.status_code == 200:
                                        subclasses_classe = subclasse_response.json()
                                        if isinstance(subclasses_classe, list):
                                            total_subclasses += len(subclasses_classe)
                                except:
                                    pass
                        
                        if total_subclasses > 0:
                            print(f"[OK] Encontradas aproximadamente {total_subclasses} subclasses (amostra)")
                            # Retornar estimativa
                            return [{"id": "estimativa", "total": total_subclasses}]
            except Exception as e:
                print(f"Erro ao buscar via classes: {e}")
        
        return subclasses
        
    except Exception as e:
        print(f"ERRO ao consultar API: {e}")
        return []

def contar_analiticos(subclasses: List[Dict]) -> int:
    """
    Conta quantas subclasses têm código com 7 dígitos (analíticas)
    """
    count = 0
    
    for subclasse in subclasses:
        # Extrair código da subclasse
        codigo = None
        
        # Tentar diferentes campos possíveis
        if 'id' in subclasse:
            codigo = str(subclasse['id'])
        elif 'codigo' in subclasse:
            codigo = str(subclasse['codigo'])
        elif 'cnae' in subclasse:
            codigo = str(subclasse['cnae'])
        
        if codigo:
            # Remover formatação (pontos, hífens, barras, espaços)
            codigo_limpo = ''.join(filter(str.isdigit, codigo))
            
            # Verificar se tem 7 dígitos (analítico)
            if len(codigo_limpo) == 7:
                count += 1
    
    return count

def main():
    print("=" * 60)
    print("  CONSULTA DE ATIVIDADES CNAE ANALÍTICAS (7 dígitos)")
    print("  API: IBGE - Serviço de Dados")
    print("=" * 60)
    print()
    
    # Buscar todas as subclasses
    subclasses = buscar_todas_subclasses()
    
    if not subclasses:
        print()
        print("[AVISO] Nao foi possivel obter dados da API do IBGE")
        print()
        print("Possíveis causas:")
        print("  - API temporariamente indisponível")
        print("  - Mudança na estrutura da API")
        print("  - Problema de conexão")
        print()
        print("Você pode verificar manualmente em:")
        print("  https://servicodados.ibge.gov.br/api/v2/cnae/subclasses")
        return
    
    print()
    print("=" * 60)
    print("  PROCESSANDO DADOS")
    print("=" * 60)
    print()
    
    # Contar atividades analíticas
    total_analiticos = contar_analiticos(subclasses)
    total_geral = len(subclasses)
    
    print(f"Total de subclasses encontradas: {total_geral}")
    print(f"Subclasses analíticas (7 dígitos): {total_analiticos}")
    print()
    
    # Se não encontrou nenhuma com 7 dígitos, mostrar alguns exemplos
    if total_analiticos == 0 and total_geral > 0:
        print("[AVISO] Nenhuma subclasse com 7 digitos encontrada.")
        print("Mostrando exemplos de códigos encontrados:")
        print()
        for i, subclasse in enumerate(subclasses[:5]):
            codigo = subclasse.get('id') or subclasse.get('codigo') or subclasse.get('cnae', 'N/A')
            descricao = subclasse.get('descricao') or subclasse.get('nome', 'N/A')
            print(f"  {i+1}. Código: {codigo} | Descrição: {descricao[:50]}")
    
    print()
    print("=" * 60)
    print("  RESULTADO FINAL")
    print("=" * 60)
    print()
    print(f"  TOTAL: {total_analiticos} atividades CNAE analíticas (7 dígitos)")
    print()
    
    if total_analiticos > 0:
        print("[OK] Consulta realizada com sucesso!")
    else:
        print("[AVISO] Nenhuma atividade analitica encontrada.")
        print("  Isso pode indicar que:")
        print("  - A API retornou dados em formato diferente")
        print("  - Os códigos não estão no formato esperado")
        print("  - É necessário ajustar o script para o formato específico da API")
    print()

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n\nConsulta interrompida pelo usuário.")
    except Exception as e:
        print(f"\n\nERRO: {e}")
        import traceback
        traceback.print_exc()

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script de Diagnóstico: Comparação de NCMs entre tabelas
Compara NCMs da tabela products com ncm_tributacao_rtc
"""

import os
import sys
from pathlib import Path
from dotenv import load_dotenv
import psycopg2
from psycopg2.extras import RealDictCursor

# NCMs para verificar (da lista fornecida)
NCM_LIST = [
    '31021010',
    '33012921', 
    '85437099',
    '38089429',
    '87082999',
    '21069090'
]

def conectar_banco():
    """Conecta ao banco de dados"""
    try:
        # Carregar variáveis de ambiente
        env_path = Path(__file__).parent / "backend" / ".env"
        if env_path.exists():
            load_dotenv(env_path)
        
        database_url = os.getenv('DATABASE_URL')
        db_host = os.getenv('DB_HOST')
        db_user = os.getenv('DB_USER')
        db_password = os.getenv('DB_PASSWORD')
        db_name = os.getenv('DB_NAME', 'postgres')
        db_port = os.getenv('DB_PORT', '5432')
        
        if database_url:
            conn = psycopg2.connect(database_url)
        else:
            conn = psycopg2.connect(
                host=db_host,
                port=int(db_port),
                database=db_name,
                user=db_user,
                password=db_password
            )
        
        return conn
    except Exception as e:
        print(f"❌ Erro ao conectar ao banco de dados: {e}")
        sys.exit(1)

def analisar_ncm_format(ncm_value):
    """Analisa o formato de um NCM"""
    if not ncm_value:
        return {
            'valor': None,
            'comprimento': 0,
            'tem_espacos': False,
            'apenas_numeros': False,
            'hex': None
        }
    
    ncm_str = str(ncm_value)
    return {
        'valor': ncm_str,
        'comprimento': len(ncm_str),
        'tem_espacos': ncm_str != ncm_str.strip() or ' ' in ncm_str,
        'apenas_numeros': ncm_str.strip().isdigit(),
        'hex': ncm_str.encode('utf-8').hex() if ncm_str else None
    }

def diagnosticar_ncms(conn):
    """Executa diagnóstico completo"""
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    
    print("=" * 80)
    print("DIAGNÓSTICO: Comparação de NCMs entre tabelas")
    print("=" * 80)
    print()
    
    # 1. Verificar NCMs na tabela PRODUCTS
    print("📦 1. NCMs na tabela PRODUCTS:")
    print("-" * 80)
    
    cursor.execute("""
        SELECT 
            cod_ncm,
            COUNT(*) as qtd
        FROM products
        WHERE cod_ncm = ANY(%s)
          AND cod_ncm IS NOT NULL
          AND cod_ncm != ''
        GROUP BY cod_ncm
        ORDER BY cod_ncm
    """, (NCM_LIST,))
    
    products_ncms = {}
    for row in cursor.fetchall():
        ncm = row['cod_ncm']
        products_ncms[ncm] = {
            'qtd': row['qtd'],
            'analise': analisar_ncm_format(ncm)
        }
        print(f"  ✅ {ncm}: {row['qtd']} produto(s)")
        analise = analisar_ncm_format(ncm)
        if analise['tem_espacos']:
            print(f"     ⚠️  ATENÇÃO: Contém espaços!")
        if not analise['apenas_numeros']:
            print(f"     ⚠️  ATENÇÃO: Contém caracteres não numéricos!")
        print(f"     📏 Comprimento: {analise['comprimento']}")
    
    print()
    
    # 2. Verificar NCMs na tabela NCM_TRIBUTACAO_RTC
    print("📋 2. NCMs na tabela NCM_TRIBUTACAO_RTC:")
    print("-" * 80)
    
    cursor.execute("""
        SELECT 
            ncm_nbs,
            COUNT(*) as qtd
        FROM ncm_tributacao_rtc
        WHERE ncm_nbs = ANY(%s)
        GROUP BY ncm_nbs
        ORDER BY ncm_nbs
    """, (NCM_LIST,))
    
    tributacao_ncms = {}
    for row in cursor.fetchall():
        ncm = row['ncm_nbs']
        tributacao_ncms[ncm] = {
            'qtd': row['qtd'],
            'analise': analisar_ncm_format(ncm)
        }
        print(f"  ✅ {ncm}: {row['qtd']} registro(s)")
        analise = analisar_ncm_format(ncm)
        if analise['tem_espacos']:
            print(f"     ⚠️  ATENÇÃO: Contém espaços!")
        if not analise['apenas_numeros']:
            print(f"     ⚠️  ATENÇÃO: Contém caracteres não numéricos!")
        print(f"     📏 Comprimento: {analise['comprimento']}")
    
    print()
    
    # 3. Comparação direta
    print("🔍 3. Comparação Direta (PRODUCTS vs NCM_TRIBUTACAO_RTC):")
    print("-" * 80)
    
    for ncm in NCM_LIST:
        in_products = ncm in products_ncms
        in_tributacao = ncm in tributacao_ncms
        
        if in_products and in_tributacao:
            # Verificar se há match exato
            produtos_format = products_ncms[ncm]['analise']
            tributacao_format = tributacao_ncms[ncm]['analise']
            
            match_exato = produtos_format['valor'] == tributacao_format['valor']
            match_trim = produtos_format['valor'].strip() == tributacao_format['valor'].strip()
            
            if match_exato:
                print(f"  ✅ {ncm}: ENCONTRADO EM AMBAS (match exato)")
            elif match_trim:
                print(f"  ⚠️  {ncm}: ENCONTRADO EM AMBAS (match após trim)")
                print(f"     Products: [{produtos_format['valor']}]")
                print(f"     Tributação: [{tributacao_format['valor']}]")
            else:
                print(f"  ❌ {ncm}: FORMATO DIFERENTE!")
                print(f"     Products: [{produtos_format['valor']}] (len={produtos_format['comprimento']})")
                print(f"     Tributação: [{tributacao_format['valor']}] (len={tributacao_format['comprimento']})")
        elif in_products and not in_tributacao:
            print(f"  ❌ {ncm}: Existe em PRODUCTS mas NÃO em NCM_TRIBUTACAO_RTC")
            print(f"     Products: [{products_ncms[ncm]['analise']['valor']}]")
        elif not in_products and in_tributacao:
            print(f"  ⚠️  {ncm}: Existe em NCM_TRIBUTACAO_RTC mas NÃO em PRODUCTS")
        else:
            print(f"  ❌ {ncm}: NÃO encontrado em nenhuma tabela")
    
    print()
    
    # 4. Teste de busca (simular a query do repositório)
    print("🧪 4. Teste de Busca (simulando findNcmTributacaoByNcm):")
    print("-" * 80)
    
    for ncm in NCM_LIST:
        # Simular exatamente o que o repositório faz
        ncm_normalized = str(ncm).strip()
        
        cursor.execute("""
            SELECT COUNT(*) as qtd
            FROM ncm_tributacao_rtc
            WHERE ncm_nbs = %s
        """, (ncm_normalized,))
        
        result = cursor.fetchone()
        qtd = result['qtd'] if result else 0
        
        if qtd > 0:
            print(f"  ✅ {ncm}: ENCONTRADO ({qtd} registro(s))")
        else:
            print(f"  ❌ {ncm}: NÃO ENCONTRADO")
            # Tentar buscar com trim
            cursor.execute("""
                SELECT ncm_nbs, COUNT(*) as qtd
                FROM ncm_tributacao_rtc
                WHERE TRIM(ncm_nbs) = %s
                GROUP BY ncm_nbs
            """, (ncm_normalized,))
            
            alt_results = cursor.fetchall()
            if alt_results:
                print(f"     ⚠️  Mas encontrado com TRIM:")
                for alt in alt_results:
                    print(f"        [{alt['ncm_nbs']}] (len={len(alt['ncm_nbs'])})")
    
    print()
    
    # 5. Resumo e recomendações
    print("📊 5. Resumo e Recomendações:")
    print("-" * 80)
    
    problemas_encontrados = []
    
    for ncm in NCM_LIST:
        in_products = ncm in products_ncms
        in_tributacao = ncm in tributacao_ncms
        
        if in_products and not in_tributacao:
            problemas_encontrados.append({
                'ncm': ncm,
                'problema': 'Existe em products mas não em ncm_tributacao_rtc',
                'solucao': 'Verificar se o NCM foi importado corretamente na tabela ncm_tributacao_rtc'
            })
        elif in_products and in_tributacao:
            produtos_format = products_ncms[ncm]['analise']
            tributacao_format = tributacao_ncms[ncm]['analise']
            
            if produtos_format['valor'] != tributacao_format['valor']:
                problemas_encontrados.append({
                    'ncm': ncm,
                    'problema': 'Formato diferente entre as tabelas',
                    'solucao': 'Normalizar formato do NCM em ambas as tabelas'
                })
    
    if problemas_encontrados:
        print("  ⚠️  PROBLEMAS ENCONTRADOS:")
        for problema in problemas_encontrados:
            print(f"     • {problema['ncm']}: {problema['problema']}")
            print(f"       💡 Solução: {problema['solucao']}")
    else:
        print("  ✅ Nenhum problema de formato encontrado!")
        print("  💡 Se ainda assim não está encontrando, verificar:")
        print("     - Logs da função findNcmTributacaoByNcm")
        print("     - Se o NCM está sendo passado corretamente para a validação")
    
    cursor.close()

def main():
    """Função principal"""
    print("=" * 80)
    print("  DIAGNÓSTICO DE NCMs - PROJETO BUFON & FRASSON RTC")
    print("=" * 80)
    print()
    
    try:
        conn = conectar_banco()
        print("✅ Conectado ao banco de dados")
        print()
        
        diagnosticar_ncms(conn)
        
        conn.close()
        print()
        print("=" * 80)
        print("✅ Diagnóstico concluído!")
        print("=" * 80)
        
    except Exception as e:
        print(f"❌ Erro durante diagnóstico: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    main()

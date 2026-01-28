#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script para consultar quantas atividades CNAE analíticas (7 dígitos) existem no banco
"""

import os
import sys
from pathlib import Path
from dotenv import load_dotenv

try:
    import psycopg2
    from psycopg2.extras import RealDictCursor
except ImportError:
    print("ERRO: psycopg2 não está instalado")
    print("Execute: pip install psycopg2-binary python-dotenv")
    sys.exit(1)

# Carregar variáveis de ambiente do backend
backend_dir = Path(__file__).parent / "backend"
env_path = backend_dir / ".env"

if env_path.exists():
    load_dotenv(env_path)
else:
    print("AVISO: Arquivo .env não encontrado em backend/.env")
    print("Tentando usar variáveis de ambiente do sistema...")

# Configurações do banco
DB_HOST = os.getenv('DB_HOST')
DB_PORT = os.getenv('DB_PORT', '5432')
DB_NAME = os.getenv('DB_NAME', 'postgres')
DB_USER = os.getenv('DB_USER')
DB_PASSWORD = os.getenv('DB_PASSWORD')
DATABASE_URL = os.getenv('DATABASE_URL')

def conectar_banco():
    """Conecta ao banco de dados PostgreSQL"""
    try:
        if DATABASE_URL:
            conn = psycopg2.connect(DATABASE_URL)
        elif DB_HOST and DB_USER and DB_PASSWORD:
            conn = psycopg2.connect(
                host=DB_HOST,
                port=int(DB_PORT),
                database=DB_NAME,
                user=DB_USER,
                password=DB_PASSWORD
            )
        else:
            print("ERRO: Configurações do banco de dados não encontradas")
            print("Configure DB_HOST, DB_USER, DB_PASSWORD ou DATABASE_URL no .env")
            return None
        return conn
    except Exception as e:
        print(f"ERRO ao conectar ao banco: {e}")
        return None

def listar_tabelas_cnae(conn):
    """Lista todas as tabelas que podem conter dados de CNAE"""
    cur = conn.cursor()
    cur.execute("""
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND (table_name ILIKE '%cnae%' OR table_name ILIKE '%atividade%')
        ORDER BY table_name
    """)
    tabelas = [row[0] for row in cur.fetchall()]
    cur.close()
    return tabelas

def contar_cnae_analiticos(conn, nome_tabela):
    """Conta atividades CNAE analíticas (7 dígitos) em uma tabela"""
    cur = conn.cursor(cursor_factory=RealDictCursor)
    
    # Primeiro, verificar estrutura da tabela
    cur.execute("""
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = %s
        ORDER BY ordinal_position
    """, [nome_tabela])
    
    colunas = cur.fetchall()
    colunas_info = {col['column_name']: col['data_type'] for col in colunas}
    
    # Procurar coluna de código CNAE
    coluna_codigo = None
    coluna_descricao = None
    
    for col_name in colunas_info.keys():
        if 'codigo' in col_name.lower() or 'cnae' in col_name.lower() or 'cod' in col_name.lower():
            coluna_codigo = col_name
        if 'descricao' in col_name.lower() or 'desc' in col_name.lower():
            coluna_descricao = col_name
    
    if not coluna_codigo:
        return None, "Coluna de código CNAE não encontrada"
    
    # Contar atividades com 7 dígitos (analíticas)
    # Remover formatação (pontos, hífens, barras) e contar apenas números
    # Usar ::text para garantir conversão para texto antes de aplicar regex
    query = f"""
        SELECT COUNT(*) as total
        FROM {nome_tabela}
        WHERE LENGTH(REGEXP_REPLACE({coluna_codigo}::text, '[^0-9]', '', 'g')) = 7
    """
    
    try:
        cur.execute(query)
        resultado = cur.fetchone()
        total = resultado['total'] if resultado else 0
        cur.close()
        return total, None
    except Exception as e:
        cur.close()
        return None, str(e)

def main():
    print("=" * 60)
    print("  CONSULTA DE ATIVIDADES CNAE ANALÍTICAS (7 dígitos)")
    print("=" * 60)
    print()
    
    # Conectar ao banco
    print("Conectando ao banco de dados...")
    conn = conectar_banco()
    if not conn:
        sys.exit(1)
    
    print("✓ Conectado com sucesso!")
    print()
    
    # Listar tabelas relacionadas a CNAE
    print("Procurando tabelas de CNAE...")
    tabelas = listar_tabelas_cnae(conn)
    
    if not tabelas:
        print("⚠ Nenhuma tabela com nome relacionado a CNAE encontrada")
        print()
        print("Tentando verificar todas as tabelas do banco...")
        cur = conn.cursor()
        cur.execute("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            ORDER BY table_name
        """)
        todas_tabelas = [row[0] for row in cur.fetchall()]
        cur.close()
        
        if todas_tabelas:
            print(f"Tabelas encontradas no banco: {', '.join(todas_tabelas)}")
            print()
            print("Por favor, informe o nome exato da tabela de CNAE:")
            nome_tabela = input("Nome da tabela: ").strip()
            if nome_tabela in todas_tabelas:
                tabelas = [nome_tabela]
            else:
                print(f"ERRO: Tabela '{nome_tabela}' não encontrada")
                conn.close()
                sys.exit(1)
        else:
            print("ERRO: Nenhuma tabela encontrada no banco")
            conn.close()
            sys.exit(1)
    else:
        print(f"Tabelas encontradas: {', '.join(tabelas)}")
        print()
    
    # Contar atividades em cada tabela
    total_geral = 0
    resultados = []
    
    for tabela in tabelas:
        print(f"Consultando tabela: {tabela}...")
        total, erro = contar_cnae_analiticos(conn, tabela)
        
        if erro:
            print(f"  ⚠ Erro: {erro}")
        else:
            print(f"  ✓ Encontradas {total} atividades analíticas (7 dígitos)")
            resultados.append((tabela, total))
            total_geral += total
    
    conn.close()
    
    print()
    print("=" * 60)
    print("  RESULTADO FINAL")
    print("=" * 60)
    print()
    
    if resultados:
        for tabela, total in resultados:
            print(f"  {tabela}: {total} atividades")
        print()
        print(f"  TOTAL GERAL: {total_geral} atividades CNAE analíticas (7 dígitos)")
    else:
        print("  Nenhuma atividade analítica encontrada")
    
    print()
    print("=" * 60)
    print("  ALTERNATIVA: Usar API do Backend")
    print("=" * 60)
    print()
    print("Você também pode consultar via API quando o backend estiver rodando:")
    print("  GET http://localhost:3001/api/cnae/count-analiticos")
    print("  (Requer autenticação: Bearer token)")
    print()

if __name__ == "__main__":
    main()

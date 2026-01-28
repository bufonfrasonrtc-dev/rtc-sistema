#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script para atualizar descrição tributária
CST 001 e CCLASSTRIB 000001
Atualiza de "Tributação Normal" para "Situações tributadas integralmente pelo IBS e CBS."
"""

import os
import sys
from pathlib import Path
from dotenv import load_dotenv
import psycopg2
from psycopg2.extras import RealDictCursor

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
        print(f"[ERRO] Erro ao conectar ao banco de dados: {e}")
        sys.exit(1)

def atualizar_descricao_tributacao(conn):
    """Atualiza a descrição tributária nas tabelas"""
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    
    print("=" * 80)
    print("  ATUALIZAÇÃO DE DESCRIÇÃO TRIBUTÁRIA")
    print("  CST 001 e CCLASSTRIB 000001")
    print("=" * 80)
    print()
    
    nova_descricao = 'Situações tributadas integralmente pelo IBS e CBS.'
    
    try:
        # 1. Atualizar tabela ncm_tributacao_rtc
        print("1. Atualizando tabela ncm_tributacao_rtc...")
        cursor.execute("""
            UPDATE ncm_tributacao_rtc
            SET descricao_reduzida = %s,
                "updatedAt" = CURRENT_TIMESTAMP
            WHERE cst = '001'
              AND cclass_trib = '000001'
              AND (descricao_reduzida = 'Tributação Normal' OR descricao_reduzida IS NULL)
        """, (nova_descricao,))
        
        registros_ncm = cursor.rowcount
        print(f"   [OK] {registros_ncm} registro(s) atualizado(s) na tabela ncm_tributacao_rtc")
        print()
        
        # 2. Atualizar tabela products
        print("2. Atualizando tabela products...")
        cursor.execute("""
            UPDATE products
            SET descricao_reduzida = %s,
                "updatedAt" = CURRENT_TIMESTAMP
            WHERE cst = '001'
              AND cclass_trib = '000001'
              AND (descricao_reduzida = 'Tributação Normal' OR descricao_reduzida IS NULL)
        """, (nova_descricao,))
        
        registros_products = cursor.rowcount
        print(f"   [OK] {registros_products} produto(s) atualizado(s) na tabela products")
        print()
        
        # 3. Verificar resultados
        print("3. Verificando resultados...")
        print("-" * 80)
        
        # Verificar ncm_tributacao_rtc
        cursor.execute("""
            SELECT 
              COUNT(*) as total,
              cst,
              cclass_trib,
              descricao_reduzida
            FROM ncm_tributacao_rtc
            WHERE cst = '001' AND cclass_trib = '000001'
            GROUP BY cst, cclass_trib, descricao_reduzida
            ORDER BY descricao_reduzida
        """)
        
        print("   Tabela ncm_tributacao_rtc:")
        for row in cursor.fetchall():
            print(f"      - {row['total']} registro(s) com descricao: '{row['descricao_reduzida']}'")
        print()
        
        # Verificar products
        cursor.execute("""
            SELECT 
              COUNT(*) as total,
              cst,
              cclass_trib,
              descricao_reduzida
            FROM products
            WHERE cst = '001' AND cclass_trib = '000001'
            GROUP BY cst, cclass_trib, descricao_reduzida
            ORDER BY descricao_reduzida
        """)
        
        print("   Tabela products:")
        for row in cursor.fetchall():
            print(f"      - {row['total']} produto(s) com descricao: '{row['descricao_reduzida']}'")
        print()
        
        # Confirmar transação
        conn.commit()
        cursor.close()
        
        print("=" * 80)
        print("[OK] Atualizacao concluida com sucesso!")
        print("=" * 80)
        print()
        print(f"Resumo:")
        print(f"   - {registros_ncm} registro(s) atualizado(s) em ncm_tributacao_rtc")
        print(f"   - {registros_products} produto(s) atualizado(s) em products")
        print()
        
    except Exception as e:
        conn.rollback()
        cursor.close()
        print(f"[ERRO] Erro durante atualizacao: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

def main():
    """Função principal"""
    print("=" * 80)
    print("  ATUALIZAÇÃO DE DESCRIÇÃO TRIBUTÁRIA")
    print("  PROJETO BUFON & FRASSON - RTC")
    print("=" * 80)
    print()
    
    try:
        conn = conectar_banco()
        print("[OK] Conectado ao banco de dados")
        print()
        
        atualizar_descricao_tributacao(conn)
        
        conn.close()
        
    except Exception as e:
        print(f"[ERRO] Erro: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    main()

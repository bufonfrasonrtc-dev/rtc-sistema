#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script para importar dados de Tributação RTC por Produtos (NCM) do CSV para PostgreSQL
PROJETO BUFON & FRASSON - RTC
"""

import os
import sys
import csv
import psycopg2
from psycopg2.extras import execute_values
from dotenv import load_dotenv
from pathlib import Path
import uuid
from datetime import datetime

# Configurar encoding para Windows
if sys.platform == 'win32':
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

# Carregar variáveis de ambiente
env_path = Path(__file__).parent / 'backend' / '.env'
load_dotenv(dotenv_path=env_path)

# Configuração do banco de dados
DB_HOST = os.getenv('DB_HOST')
DB_PORT = os.getenv('DB_PORT', '5432')
DB_NAME = os.getenv('DB_NAME', 'postgres')
DB_USER = os.getenv('DB_USER')
DB_PASSWORD = os.getenv('DB_PASSWORD')
DATABASE_URL = os.getenv('DATABASE_URL')

# Caminho do arquivo CSV
CSV_FILE = Path(__file__).parent / '00_banco_AWS' / 'CAD_NCM_CST_CCLASSTRIB.csv'

def conectar_banco():
    """Conecta ao banco de dados PostgreSQL"""
    try:
        if DATABASE_URL:
            conn = psycopg2.connect(DATABASE_URL, sslmode='require')
        else:
            conn = psycopg2.connect(
                host=DB_HOST,
                port=int(DB_PORT),
                database=DB_NAME,
                user=DB_USER,
                password=DB_PASSWORD,
                sslmode='require'
            )
        return conn
    except Exception as e:
        print(f"❌ Erro ao conectar ao banco de dados: {e}")
        sys.exit(1)

def criar_tabela(conn):
    """Cria a tabela se não existir"""
    try:
        cursor = conn.cursor()
        
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS ncm_tributacao_rtc (
                id VARCHAR(255) PRIMARY KEY,
                ncm_nbs VARCHAR(20) NOT NULL,
                cst VARCHAR(10),
                cclass_trib VARCHAR(20),
                descricao_reduzida TEXT,
                reducao_ibs DECIMAL(5,2),
                reducao_cbs DECIMAL(5,2),
                anexo VARCHAR(10),
                tipo VARCHAR(10),
                legislacao TEXT,
                hiperlink TEXT,
                "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        
        # Criar índices
        cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_ncm_tributacao_ncm 
            ON ncm_tributacao_rtc(ncm_nbs)
        """)
        
        cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_ncm_tributacao_cst 
            ON ncm_tributacao_rtc(cst)
        """)
        
        cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_ncm_tributacao_cclass 
            ON ncm_tributacao_rtc(cclass_trib)
        """)
        
        cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_ncm_tributacao_tipo 
            ON ncm_tributacao_rtc(tipo)
        """)
        
        conn.commit()
        cursor.close()
        print("✓ Tabela ncm_tributacao_rtc verificada/criada")
    except Exception as e:
        print(f"❌ Erro ao criar tabela: {e}")
        conn.rollback()
        raise

def limpar_dados(conn):
    """Limpa os dados existentes da tabela"""
    try:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM ncm_tributacao_rtc")
        count = cursor.rowcount
        conn.commit()
        cursor.close()
        print(f"✓ {count} registro(s) antigo(s) removido(s)")
        return count
    except Exception as e:
        print(f"❌ Erro ao limpar dados: {e}")
        conn.rollback()
        raise

def importar_csv(conn, csv_file):
    """Importa dados do CSV para o banco"""
    if not csv_file.exists():
        print(f"❌ Arquivo não encontrado: {csv_file}")
        sys.exit(1)
    
    print(f"\n📄 Lendo arquivo: {csv_file}")
    
    dados = []
    linhas_processadas = 0
    linhas_com_erro = 0
    
    try:
        # Tentar diferentes encodings
        encodings = ['utf-8-sig', 'latin-1', 'cp1252', 'iso-8859-1']
        file_content = None
        encoding_used = None
        
        for enc in encodings:
            try:
                with open(csv_file, 'r', encoding=enc) as f:
                    file_content = f.read()
                    encoding_used = enc
                    break
            except UnicodeDecodeError:
                continue
        
        if file_content is None:
            raise Exception("Não foi possível ler o arquivo com nenhum encoding conhecido")
        
        # Detectar delimitador
        delimiter = ';' if ';' in file_content[:100] else ','
        
        # Ler CSV
        from io import StringIO
        reader = csv.DictReader(StringIO(file_content), delimiter=delimiter)
        
        for row_num, row in enumerate(reader, start=2):  # Começa em 2 (linha 1 é cabeçalho)
            try:
                # Normalizar nomes das colunas (tentar diferentes variações devido a encoding)
                # Obter todas as chaves do dicionário para encontrar a correta
                keys = list(row.keys())
                
                # NCM/NBS
                ncm_key = next((k for k in keys if 'NCM' in k.upper() and ('NBS' in k.upper() or '/' in k)), None)
                ncm_nbs = row.get(ncm_key, '').strip() if ncm_key else ''
                
                # CST
                cst_key = next((k for k in keys if k.upper() == 'CST'), None)
                cst = row.get(cst_key, '').strip() if cst_key else ''
                
                # CClassTrib
                cclass_key = next((k for k in keys if 'CCLASSTRIB' in k.upper() or 'CCLASS' in k.upper()), None)
                cclass_trib = row.get(cclass_key, '').strip() if cclass_key else ''
                
                # Descrição Reduzida
                desc_key = next((k for k in keys if 'DESCRI' in k.upper() and 'REDUZIDA' in k.upper()), None)
                descricao = row.get(desc_key, '').strip() if desc_key else ''
                
                # Redução IBS
                reducao_ibs_key = next((k for k in keys if 'REDU' in k.upper() and 'IBS' in k.upper()), None)
                reducao_ibs = row.get(reducao_ibs_key, '').strip() if reducao_ibs_key else ''
                
                # Redução CBS
                reducao_cbs_key = next((k for k in keys if 'REDU' in k.upper() and 'CBS' in k.upper()), None)
                reducao_cbs = row.get(reducao_cbs_key, '').strip() if reducao_cbs_key else ''
                
                # Anexo
                anexo_key = next((k for k in keys if k.upper() == 'ANEXO'), None)
                anexo = row.get(anexo_key, '').strip() if anexo_key else ''
                
                # TIPO
                tipo_key = next((k for k in keys if k.upper() == 'TIPO'), None)
                tipo = row.get(tipo_key, '').strip() if tipo_key else ''
                
                # Legislação
                legis_key = next((k for k in keys if 'LEGISLA' in k.upper() or 'LEGISLAO' in k.upper()), None)
                legislacao = row.get(legis_key, '').strip() if legis_key else ''
                
                # Hiperlink
                hiperlink_key = next((k for k in keys if 'HIPERLINK' in k.upper() or 'LINK' in k.upper()), None)
                hiperlink = row.get(hiperlink_key, '').strip() if hiperlink_key else ''
                
                # Validar NCM/NBS (obrigatório)
                if not ncm_nbs:
                    linhas_com_erro += 1
                    continue
                
                # Converter valores numéricos
                try:
                    reducao_ibs_val = float(reducao_ibs.replace(',', '.')) if reducao_ibs else None
                except:
                    reducao_ibs_val = None
                
                try:
                    reducao_cbs_val = float(reducao_cbs.replace(',', '.')) if reducao_cbs else None
                except:
                    reducao_cbs_val = None
                
                # Gerar ID único
                registro_id = f"ncm-{ncm_nbs}-{cst}-{cclass_trib}-{uuid.uuid4().hex[:8]}"
                
                dados.append((
                    registro_id,
                    ncm_nbs,
                    cst or None,
                    cclass_trib or None,
                    descricao or None,
                    reducao_ibs_val,
                    reducao_cbs_val,
                    anexo or None,
                    tipo or None,
                    legislacao or None,
                    hiperlink or None
                ))
                
                linhas_processadas += 1
                
                # Mostrar progresso a cada 500 linhas
                if linhas_processadas % 500 == 0:
                    print(f"  Processadas: {linhas_processadas} linhas...")
                    
            except Exception as e:
                linhas_com_erro += 1
                print(f"  ⚠ Erro na linha {row_num}: {e}")
                continue
        
        print(f"\n✓ Total de linhas processadas: {linhas_processadas}")
        if linhas_com_erro > 0:
            print(f"  ⚠ Linhas com erro: {linhas_com_erro}")
        
        # Inserir dados em lote
        if dados:
            print(f"\n💾 Inserindo {len(dados)} registro(s) no banco de dados...")
            cursor = conn.cursor()
            
            execute_values(
                cursor,
                """
                INSERT INTO ncm_tributacao_rtc (
                    id, ncm_nbs, cst, cclass_trib, descricao_reduzida,
                    reducao_ibs, reducao_cbs, anexo, tipo, legislacao, hiperlink
                ) VALUES %s
                ON CONFLICT (id) DO UPDATE SET
                    ncm_nbs = EXCLUDED.ncm_nbs,
                    cst = EXCLUDED.cst,
                    cclass_trib = EXCLUDED.cclass_trib,
                    descricao_reduzida = EXCLUDED.descricao_reduzida,
                    reducao_ibs = EXCLUDED.reducao_ibs,
                    reducao_cbs = EXCLUDED.reducao_cbs,
                    anexo = EXCLUDED.anexo,
                    tipo = EXCLUDED.tipo,
                    legislacao = EXCLUDED.legislacao,
                    hiperlink = EXCLUDED.hiperlink,
                    "updatedAt" = CURRENT_TIMESTAMP
                """,
                dados,
                page_size=1000
            )
            
            conn.commit()
            cursor.close()
            print(f"✓ {len(dados)} registro(s) inserido(s) com sucesso!")
            
            # Verificar total de registros
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*) FROM ncm_tributacao_rtc")
            total = cursor.fetchone()[0]
            cursor.close()
            print(f"✓ Total de registros na tabela: {total}")
            
    except Exception as e:
        print(f"❌ Erro ao importar CSV: {e}")
        conn.rollback()
        raise

def main():
    """Função principal"""
    print("=" * 70)
    print("  IMPORTADOR DE TRIBUTAÇÃO RTC POR PRODUTOS (NCM)")
    print("  PROJETO BUFON & FRASSON - RTC")
    print("=" * 70)
    
    # Verificar se o arquivo CSV existe
    if not CSV_FILE.exists():
        print(f"\n❌ Arquivo CSV não encontrado: {CSV_FILE}")
        print("   Verifique se o arquivo está no caminho correto.")
        sys.exit(1)
    
    # Conectar ao banco
    print("\n[1/4] Conectando ao banco de dados...")
    conn = conectar_banco()
    print("    ✓ Conectado com sucesso!")
    
    # Criar tabela
    print("\n[2/4] Verificando/criando tabela...")
    criar_tabela(conn)
    
    # Limpar dados existentes
    print("\n[3/4] Limpando dados existentes...")
    limpar_dados(conn)
    
    # Importar CSV
    print("\n[4/4] Importando dados do CSV...")
    importar_csv(conn, CSV_FILE)
    
    # Fechar conexão
    conn.close()
    
    print("\n" + "=" * 70)
    print("  ✓ IMPORTAÇÃO CONCLUÍDA COM SUCESSO!")
    print("=" * 70)

if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print("\n\n⚠ Importação cancelada pelo usuário.")
        sys.exit(0)
    except Exception as e:
        print(f"\n\n❌ Erro fatal: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

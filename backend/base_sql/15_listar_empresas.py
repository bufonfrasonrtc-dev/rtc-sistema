#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PROJETO BUFON & FRASSON - RTC
Script 15: Listar Empresas do Schema PROJETOBEF
==================================================
Descrição: Lista todas as empresas cadastradas na tabela PROJETOBEF.companies
"""

import os
import sys
from pathlib import Path
import json

# Configurar encoding UTF-8 para Windows
if sys.platform == 'win32':
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')

# Cores para output
GREEN = '\033[92m'
YELLOW = '\033[93m'
BLUE = '\033[94m'
RED = '\033[91m'
RESET = '\033[0m'
CHECK = '✓'
CROSS = '✗'

try:
    from dotenv import load_dotenv  # type: ignore
except ImportError:
    load_dotenv = None  # type: ignore
    print(f"{RED}{CROSS} python-dotenv não está instalado.{RESET}")
    print(f"  Instale com: pip install python-dotenv")
    sys.exit(1)

try:
    import psycopg2  # type: ignore
    from psycopg2.extras import RealDictCursor
except ImportError:
    psycopg2 = None  # type: ignore
    print(f"{RED}{CROSS} psycopg2 não está instalado.{RESET}")
    print(f"  Instale com: pip install psycopg2-binary")
    sys.exit(1)


def obter_conexao():
    """Obtém conexão com o banco de dados."""
    script_dir = Path(__file__).parent.parent.parent.absolute()
    env_path = script_dir / "backend" / ".env"

    if not env_path.exists():
        raise RuntimeError(f"Arquivo .env não encontrado em: {env_path}")

    load_dotenv(env_path)

    database_url = os.getenv("DATABASE_URL")
    db_host = os.getenv("DB_HOST")
    db_user = os.getenv("DB_USER")
    db_password = os.getenv("DB_PASSWORD")
    db_name = os.getenv("DB_NAME", "postgres")
    db_port = int(os.getenv("DB_PORT", "5432"))

    # Verificar se é AWS RDS
    is_aws = db_host and 'rds.amazonaws.com' in db_host.lower()

    if database_url:
        if is_aws and 'sslmode' not in database_url.lower():
            if '?' in database_url:
                database_url += '&sslmode=require'
            else:
                database_url += '?sslmode=require'
        conn = psycopg2.connect(database_url, connect_timeout=10)
    elif all([db_host, db_user, db_password]):
        if is_aws:
            conn_string = f"host={db_host} port={db_port} dbname={db_name} user={db_user} password={db_password} sslmode=require connect_timeout=10"
            conn = psycopg2.connect(conn_string)
        else:
            conn = psycopg2.connect(
                host=db_host,
                port=db_port,
                database=db_name,
                user=db_user,
                password=db_password,
                connect_timeout=10
            )
    else:
        raise RuntimeError(
            "Configurações de banco incompletas no .env.\n"
            "Defina DATABASE_URL ou DB_HOST, DB_USER, DB_PASSWORD."
        )

    return conn


def encontrar_schema_projetobef(conn):
    """Encontra o schema PROJETOBEF (case-insensitive)."""
    with conn.cursor() as cur:
        cur.execute("""
            SELECT schema_name
            FROM information_schema.schemata 
            WHERE LOWER(schema_name) = 'projetobef'
        """)
        result = cur.fetchone()
        return result[0] if result else None


def listar_empresas():
    """Lista todas as empresas cadastradas."""
    print(f"\n{BLUE}{'='*70}{RESET}")
    print(f"{BLUE}  PROJETO BUFON & FRASSON - RTC{RESET}")
    print(f"{BLUE}  Listar Empresas do Schema PROJETOBEF{RESET}")
    print(f"{BLUE}{'='*70}{RESET}\n")
    
    try:
        # Conectar ao banco
        print(f"{YELLOW}[1/4]{RESET} Conectando ao banco de dados...")
        
        script_dir = Path(__file__).parent.parent.parent.absolute()
        env_path = script_dir / "backend" / ".env"
        load_dotenv(env_path)
        db_host = os.getenv("DB_HOST")
        is_aws = db_host and 'rds.amazonaws.com' in db_host.lower()
        
        if is_aws:
            print(f"  {BLUE}Conectando ao banco AWS RDS...{RESET}")
            print(f"  {BLUE}Host: {db_host}{RESET}")
        
        conn = obter_conexao()
        print(f"  {GREEN}{CHECK} Conectado com sucesso{RESET}\n")
        
        # Encontrar schema
        print(f"{YELLOW}[2/4]{RESET} Verificando schema PROJETOBEF...")
        schema_name = encontrar_schema_projetobef(conn)
        
        if not schema_name:
            print(f"  {RED}{CROSS} Schema PROJETOBEF não encontrado!{RESET}")
            print(f"  {YELLOW}Execute os scripts de criação do banco primeiro.{RESET}\n")
            return
        
        print(f"  {GREEN}{CHECK} Schema encontrado: {schema_name}{RESET}\n")
        
        # Verificar se tabela existe
        print(f"{YELLOW}[3/4]{RESET} Verificando tabela companies...")
        with conn.cursor() as cur:
            cur.execute("""
                SELECT EXISTS (
                    SELECT FROM information_schema.tables 
                    WHERE table_schema = %s 
                    AND table_name = 'companies'
                )
            """, (schema_name,))
            tabela_existe = cur.fetchone()[0]
        
        if not tabela_existe:
            print(f"  {RED}{CROSS} Tabela companies não encontrada!{RESET}")
            print(f"  {YELLOW}Execute os scripts de criação do banco primeiro.{RESET}\n")
            return
        
        print(f"  {GREEN}{CHECK} Tabela companies encontrada{RESET}\n")
        
        # Listar empresas
        print(f"{YELLOW}[4/4]{RESET} Listando empresas...")
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(f"""
                SELECT 
                    id,
                    cnpj,
                    "nomeEmpresa",
                    "regimeTributario",
                    "cnaePrincipal",
                    "cnaePrincipalDescricao",
                    endereco,
                    "cnaeSecundarios",
                    "atividadePrincipal",
                    "createdAt",
                    "updatedAt"
                FROM "{schema_name}".companies
                ORDER BY "nomeEmpresa"
            """)
            empresas = cur.fetchall()
        
        print(f"  {GREEN}{CHECK} Consulta concluída{RESET}\n")
        
        # Exibir resultados
        print(f"{BLUE}{'='*70}{RESET}")
        print(f"{BLUE}  RESULTADO: {len(empresas)} empresa(s) encontrada(s){RESET}")
        print(f"{BLUE}{'='*70}{RESET}\n")
        
        if len(empresas) == 0:
            print(f"{YELLOW}⚠️  Nenhuma empresa cadastrada no banco de dados.{RESET}\n")
            print(f"{YELLOW}Execute o script 16_inserir_empresa.py para cadastrar uma empresa de teste.{RESET}\n")
        else:
            for idx, empresa in enumerate(empresas, 1):
                print(f"{GREEN}Empresa {idx}:{RESET}")
                print(f"  {BLUE}ID:{RESET} {empresa['id']}")
                print(f"  {BLUE}CNPJ:{RESET} {empresa['cnpj']}")
                print(f"  {BLUE}Nome:{RESET} {empresa['nomeEmpresa'] or 'N/A'}")
                print(f"  {BLUE}Regime Tributário:{RESET} {empresa['regimeTributario'] or 'N/A'}")
                print(f"  {BLUE}CNAE Principal:{RESET} {empresa['cnaePrincipal'] or 'N/A'}")
                
                if empresa['endereco']:
                    endereco = empresa['endereco']
                    if isinstance(endereco, str):
                        endereco = json.loads(endereco)
                    municipio = endereco.get('municipio', 'N/A')
                    estado = endereco.get('estado', 'N/A')
                    print(f"  {BLUE}Localização:{RESET} {municipio} - {estado}")
                
                if empresa['cnaeSecundarios']:
                    cnaes_sec = empresa['cnaeSecundarios']
                    if isinstance(cnaes_sec, str):
                        cnaes_sec = json.loads(cnaes_sec)
                    if isinstance(cnaes_sec, list) and len(cnaes_sec) > 0:
                        print(f"  {BLUE}CNAEs Secundários:{RESET} {len(cnaes_sec)} cadastrado(s)")
                
                print(f"  {BLUE}Criado em:{RESET} {empresa['createdAt']}")
                print(f"  {BLUE}Atualizado em:{RESET} {empresa['updatedAt']}")
                print()
        
        conn.close()
        print(f"{GREEN}{CHECK} Operação concluída com sucesso!{RESET}\n")
        
    except Exception as e:
        print(f"\n{RED}{CROSS} Erro ao listar empresas:{RESET}")
        print(f"{RED}  {str(e)}{RESET}\n")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    listar_empresas()

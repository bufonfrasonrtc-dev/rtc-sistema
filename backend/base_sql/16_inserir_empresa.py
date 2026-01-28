#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PROJETO BUFON & FRASSON - RTC
Script 16: Inserir Empresa no Schema PROJETOBEF
==================================================
Descrição: Insere uma empresa de teste na tabela PROJETOBEF.companies

Empresa de teste:
  CNPJ: 41550112000101 (EXPRESSO GUANABARA)
  Nome: EXPRESSO GUANABARA
  Regime: Lucro Real
  CNAE Principal: 4922-1/02
  Município: Fortaleza
  Estado: CE
"""

import os
import sys
import uuid
from pathlib import Path
import json
from datetime import datetime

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
    from psycopg2.extras import RealDictCursor, Json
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


def verificar_empresa_existe(conn, cnpj, schema_name):
    """Verifica se a empresa já existe pelo CNPJ."""
    with conn.cursor() as cur:
        cur.execute(f"""
            SELECT id, "nomeEmpresa"
            FROM "{schema_name}".companies
            WHERE cnpj = %s
        """, (cnpj,))
        return cur.fetchone()


def inserir_empresa():
    """Insere uma empresa de teste na tabela PROJETOBEF.companies."""
    print(f"\n{BLUE}{'='*70}{RESET}")
    print(f"{BLUE}  PROJETO BUFON & FRASSON - RTC{RESET}")
    print(f"{BLUE}  Inserir Empresa no Schema PROJETOBEF{RESET}")
    print(f"{BLUE}{'='*70}{RESET}\n")
    
    # Dados da empresa de teste
    empresa_cnpj = "41550112000101"  # CNPJ limpo (sem formatação)
    empresa_nome = "EXPRESSO GUANABARA"
    empresa_regime = "Lucro Real"
    empresa_cnae_principal = "4922-1/02"
    empresa_cnae_principal_desc = "Transporte rodoviário coletivo de passageiros, com itinerário fixo, interestadual"
    empresa_municipio = "Fortaleza"
    empresa_estado = "CE"
    
    # CNAEs secundários de exemplo
    cnaes_secundarios = [
        {
            "codigo": "4921-3/01",
            "descricao": "Transporte rodoviário coletivo de passageiros, com itinerário fixo, municipal"
        },
        {
            "codigo": "4921-3/02",
            "descricao": "Transporte rodoviário coletivo de passageiros, com itinerário fixo, intermunicipal em região metropolitana"
        }
    ]
    
    print(f"{YELLOW}Dados da empresa:{RESET}")
    print(f"  {BLUE}CNPJ: {empresa_cnpj}{RESET}")
    print(f"  {BLUE}Nome: {empresa_nome}{RESET}")
    print(f"  {BLUE}Regime: {empresa_regime}{RESET}")
    print(f"  {BLUE}CNAE Principal: {empresa_cnae_principal}{RESET}")
    print(f"  {BLUE}Localização: {empresa_municipio} - {empresa_estado}{RESET}\n")
    
    try:
        # Conectar ao banco
        print(f"{YELLOW}[1/6]{RESET} Conectando ao banco de dados...")
        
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
        print(f"{YELLOW}[2/6]{RESET} Verificando schema PROJETOBEF...")
        schema_name = encontrar_schema_projetobef(conn)
        
        if not schema_name:
            print(f"  {RED}{CROSS} Schema PROJETOBEF não encontrado!{RESET}")
            print(f"  {YELLOW}Execute os scripts de criação do banco primeiro.{RESET}\n")
            return
        
        print(f"  {GREEN}{CHECK} Schema encontrado: {schema_name}{RESET}\n")
        
        # Verificar se tabela existe
        print(f"{YELLOW}[3/6]{RESET} Verificando tabela companies...")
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
        
        # Verificar se empresa já existe
        print(f"{YELLOW}[4/6]{RESET} Verificando se empresa já existe...")
        empresa_existente = verificar_empresa_existe(conn, empresa_cnpj, schema_name)
        
        if empresa_existente:
            print(f"  {YELLOW}⚠️  Empresa já existe!{RESET}")
            print(f"  {BLUE}ID: {empresa_existente[0]}{RESET}")
            print(f"  {BLUE}Nome: {empresa_existente[1]}{RESET}")
            print(f"\n{YELLOW}Empresa não será inserida novamente.{RESET}\n")
            conn.close()
            return
        
        print(f"  {GREEN}{CHECK} Empresa não existe, prosseguindo com inserção{RESET}\n")
        
        # Preparar dados
        print(f"{YELLOW}[5/6]{RESET} Preparando dados para inserção...")
        company_id = f"company-{int(datetime.now().timestamp() * 1000)}-{uuid.uuid4().hex[:9]}"
        
        endereco_json = Json({
            "municipio": empresa_municipio,
            "estado": empresa_estado
        })
        
        cnaes_secundarios_json = Json(cnaes_secundarios) if cnaes_secundarios else None
        
        print(f"  {BLUE}ID gerado: {company_id}{RESET}")
        print(f"  {GREEN}{CHECK} Dados preparados{RESET}\n")
        
        # Inserir empresa
        print(f"{YELLOW}[6/6]{RESET} Inserindo empresa no banco...")
        with conn.cursor() as cur:
            if cnaes_secundarios_json:
                cur.execute(f"""
                    INSERT INTO "{schema_name}".companies (
                        id, cnpj, "nomeEmpresa", "regimeTributario",
                        "cnaePrincipal", "cnaePrincipalDescricao",
                        endereco, "cnaeSecundarios",
                        "createdAt", "updatedAt"
                    ) VALUES (
                        %s, %s, %s, %s, %s, %s, %s::jsonb, %s::jsonb, NOW(), NOW()
                    ) RETURNING id, "nomeEmpresa"
                """, (
                    company_id,
                    empresa_cnpj,
                    empresa_nome,
                    empresa_regime,
                    empresa_cnae_principal,
                    empresa_cnae_principal_desc,
                    endereco_json,
                    cnaes_secundarios_json
                ))
            else:
                cur.execute(f"""
                    INSERT INTO "{schema_name}".companies (
                        id, cnpj, "nomeEmpresa", "regimeTributario",
                        "cnaePrincipal", "cnaePrincipalDescricao",
                        endereco, "createdAt", "updatedAt"
                    ) VALUES (
                        %s, %s, %s, %s, %s, %s, %s::jsonb, NOW(), NOW()
                    ) RETURNING id, "nomeEmpresa"
                """, (
                    company_id,
                    empresa_cnpj,
                    empresa_nome,
                    empresa_regime,
                    empresa_cnae_principal,
                    empresa_cnae_principal_desc,
                    endereco_json
                ))
            
            resultado = cur.fetchone()
            conn.commit()
        
        print(f"  {GREEN}{CHECK} Empresa inserida com sucesso!{RESET}")
        print(f"  {BLUE}ID: {resultado[0]}{RESET}")
        print(f"  {BLUE}Nome: {resultado[1]}{RESET}\n")
        
        conn.close()
        print(f"{GREEN}{CHECK} Operação concluída com sucesso!{RESET}\n")
        print(f"{YELLOW}Execute o script 15_listar_empresas.py para verificar a empresa cadastrada.{RESET}\n")
        
    except Exception as e:
        print(f"\n{RED}{CROSS} Erro ao inserir empresa:{RESET}")
        print(f"{RED}  {str(e)}{RESET}\n")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    inserir_empresa()

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PROJETO BUFON & FRASSON - RTC
Script 14: Inserir Usuário no Schema PROJETOBEF
==================================================
Descrição: Insere um usuário na tabela PROJETOBEF.users
           com senha criptografada usando bcrypt

Usuário a ser criado:
  Email: marcoslima@compliance-ce.com.br
  Senha: Markos@14042014
  Nome: Marcos Lima
  Role: admin
"""

import os
import sys
import uuid
from pathlib import Path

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

try:
    import bcrypt  # type: ignore
except ImportError:
    bcrypt = None  # type: ignore
    print(f"{RED}{CROSS} bcrypt não está instalado.{RESET}")
    print(f"  Instale com: pip install bcrypt")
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


def listar_schemas(conn):
    """Lista todos os schemas disponíveis no banco."""
    with conn.cursor() as cur:
        cur.execute("""
            SELECT schema_name
            FROM information_schema.schemata
            WHERE schema_name NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
            ORDER BY schema_name
        """)
        return [row[0] for row in cur.fetchall()]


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


def verificar_schema_existe(conn):
    """Verifica se o schema PROJETOBEF existe (case-insensitive)."""
    schema_name = encontrar_schema_projetobef(conn)
    return schema_name is not None


def criar_schema(conn):
    """Cria o schema PROJETOBEF se não existir."""
    with conn.cursor() as cur:
        cur.execute("CREATE SCHEMA IF NOT EXISTS PROJETOBEF")
        conn.commit()


def verificar_tabela_users_existe(conn, schema_name):
    """Verifica se a tabela users existe no schema."""
    with conn.cursor() as cur:
        cur.execute("""
            SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_schema = %s 
                AND table_name = 'users'
            )
        """, (schema_name,))
        return cur.fetchone()[0]


def verificar_usuario_existe(conn, email, schema_name):
    """Verifica se o usuário já existe."""
    with conn.cursor() as cur:
        # Usar formato de string para schema (pode ter case diferente)
        cur.execute(f"""
            SELECT id, email, name, role, active
            FROM "{schema_name}".users
            WHERE email = %s
        """, (email,))
        return cur.fetchone()


def inserir_usuario():
    """Insere o usuário na tabela PROJETOBEF.users."""
    print(f"\n{BLUE}{'='*70}{RESET}")
    print(f"{BLUE}  PROJETO BUFON & FRASSON - RTC{RESET}")
    print(f"{BLUE}  Inserir Usuário no Schema PROJETOBEF{RESET}")
    print(f"{BLUE}{'='*70}{RESET}\n")
    
    # Dados do usuário
    user_email = "marcoslima@compliance-ce.com.br"
    user_password = "Markos@14042014"
    user_name = "Marcos Lima"
    user_role = "admin"
    
    print(f"{YELLOW}Dados do usuário:{RESET}")
    print(f"  {BLUE}Email: {user_email}{RESET}")
    print(f"  {BLUE}Nome: {user_name}{RESET}")
    print(f"  {BLUE}Role: {user_role}{RESET}")
    print(f"  {BLUE}Senha: {'*' * len(user_password)}{RESET}\n")
    
    try:
        # Conectar ao banco
        print(f"{YELLOW}[1/5]{RESET} Conectando ao banco de dados...")
        
        # Carregar variáveis para mostrar informações
        script_dir = Path(__file__).parent.parent.parent.absolute()
        env_path = script_dir / "backend" / ".env"
        load_dotenv(env_path)
        db_host = os.getenv("DB_HOST")
        is_aws = db_host and 'rds.amazonaws.com' in db_host.lower()
        
        if is_aws:
            print(f"  {BLUE}Conectando ao banco AWS RDS...{RESET}")
            print(f"  {BLUE}Host: {db_host}{RESET}")
        
        conn = obter_conexao()
        
        # Verificar informações da conexão
        with conn.cursor() as cur:
            cur.execute("SELECT current_database(), version()")
            db_info = cur.fetchone()
            print(f"  {GREEN}{CHECK} Conectado com sucesso!{RESET}")
            print(f"  {BLUE}Database: {db_info[0]}{RESET}")
            if is_aws:
                print(f"  {BLUE}Modo: AWS RDS (SSL ativado){RESET}")
        print()
    except Exception as e:
        print(f"  {RED}{CROSS} Erro ao conectar:{RESET}")
        print(f"  {RED}{str(e)}{RESET}\n")
        return False
    
    try:
        # Verificar se schema existe
        print(f"{YELLOW}[2/5]{RESET} Verificando schema PROJETOBEF...")
        schema_name = encontrar_schema_projetobef(conn)
        
        if not schema_name:
            print(f"  {YELLOW}⚠ Schema PROJETOBEF não existe!{RESET}")
            
            # Listar schemas disponíveis para debug
            schemas = listar_schemas(conn)
            if schemas:
                print(f"  {BLUE}Schemas disponíveis no banco:{RESET}")
                for schema in schemas:
                    print(f"    • {schema}")
            else:
                print(f"  {BLUE}Nenhum schema customizado encontrado.{RESET}")
            print()
            
            # Perguntar se deseja criar o schema
            resposta = input(f"{YELLOW}Deseja criar o schema PROJETOBEF agora? (s/N): {RESET}")
            if resposta.lower() not in ['s', 'sim', 'y', 'yes']:
                print(f"  {BLUE}Operação cancelada.{RESET}")
                print(f"  {YELLOW}Execute o script 12_executar_tudo.py para criar o schema e tabelas.{RESET}\n")
                conn.close()
                return False
            
            # Criar schema
            print(f"\n{YELLOW}Criando schema PROJETOBEF...{RESET}")
            try:
                criar_schema(conn)
                schema_name = encontrar_schema_projetobef(conn)
                if schema_name:
                    print(f"  {GREEN}{CHECK} Schema {schema_name} criado/encontrado com sucesso!{RESET}\n")
                else:
                    print(f"  {RED}{CROSS} Erro: Schema não foi encontrado após criação.{RESET}\n")
                    conn.close()
                    return False
            except Exception as e:
                print(f"  {RED}{CROSS} Erro ao criar schema:{RESET}")
                print(f"  {RED}{str(e)}{RESET}\n")
                conn.close()
                return False
        else:
            print(f"  {GREEN}{CHECK} Schema {schema_name} encontrado!{RESET}\n")
        
        # Verificar se tabela users existe
        print(f"{YELLOW}[3/5]{RESET} Verificando tabela {schema_name}.users...")
        if not verificar_tabela_users_existe(conn, schema_name):
            print(f"  {YELLOW}⚠ Tabela {schema_name}.users não existe!{RESET}")
            print(f"  {YELLOW}Execute o script 12_executar_tudo.py para criar as tabelas.{RESET}\n")
            
            # Listar tabelas no schema para debug
            with conn.cursor() as cur:
                cur.execute("""
                    SELECT table_name
                    FROM information_schema.tables
                    WHERE table_schema = %s
                    ORDER BY table_name
                """, (schema_name,))
                tabelas = [row[0] for row in cur.fetchall()]
                if tabelas:
                    print(f"  {BLUE}Tabelas existentes no schema {schema_name}:{RESET}")
                    for tabela in tabelas:
                        print(f"    • {tabela}")
                else:
                    print(f"  {BLUE}Nenhuma tabela encontrada no schema {schema_name}.{RESET}")
            print()
            
            conn.close()
            return False
        print(f"  {GREEN}{CHECK} Tabela {schema_name}.users existe{RESET}\n")
        
        # Verificar se usuário já existe
        print(f"{YELLOW}[4/5]{RESET} Verificando se usuário já existe...")
        usuario_existente = verificar_usuario_existe(conn, user_email, schema_name)
        
        if usuario_existente:
            print(f"  {YELLOW}⚠ Usuário já existe no banco de dados:{RESET}")
            print(f"    {BLUE}ID: {usuario_existente[0]}{RESET}")
            print(f"    {BLUE}Email: {usuario_existente[1]}{RESET}")
            print(f"    {BLUE}Nome: {usuario_existente[2]}{RESET}")
            print(f"    {BLUE}Role: {usuario_existente[3]}{RESET}")
            print(f"    {BLUE}Ativo: {'Sim' if usuario_existente[4] else 'Não'}{RESET}\n")
            
            resposta = input(f"{YELLOW}Deseja atualizar a senha deste usuário? (s/N): {RESET}")
            if resposta.lower() not in ['s', 'sim', 'y', 'yes']:
                print(f"{BLUE}Operação cancelada.{RESET}\n")
                conn.close()
                return False
            
            # Atualizar senha
            print(f"\n{YELLOW}Atualizando senha do usuário...{RESET}")
            password_hash = bcrypt.hashpw(user_password.encode('utf-8'), bcrypt.gensalt(10)).decode('utf-8')
            
            with conn.cursor() as cur:
                cur.execute(f"""
                    UPDATE "{schema_name}".users
                    SET password = %s,
                        "updatedAt" = CURRENT_TIMESTAMP,
                        active = TRUE
                    WHERE email = %s
                    RETURNING id, email, name, role, active
                """, (password_hash, user_email))
                
                usuario_atualizado = cur.fetchone()
                conn.commit()
            
            print(f"  {GREEN}{CHECK} Senha atualizada com sucesso!{RESET}\n")
            print(f"{GREEN}Usuário atualizado:{RESET}")
            print(f"  {BLUE}ID: {usuario_atualizado[0]}{RESET}")
            print(f"  {BLUE}Email: {usuario_atualizado[1]}{RESET}")
            print(f"  {BLUE}Nome: {usuario_atualizado[2]}{RESET}")
            print(f"  {BLUE}Role: {usuario_atualizado[3]}{RESET}")
            print(f"  {BLUE}Ativo: {'Sim' if usuario_atualizado[4] else 'Não'}{RESET}\n")
            
            conn.close()
            return True
        else:
            print(f"  {GREEN}{CHECK} Usuário não existe. Será criado.{RESET}\n")
        
        # Gerar hash da senha
        print(f"{YELLOW}[5/5]{RESET} Gerando hash da senha...")
        password_hash = bcrypt.hashpw(user_password.encode('utf-8'), bcrypt.gensalt(10)).decode('utf-8')
        print(f"  {GREEN}{CHECK} Hash gerado com sucesso!{RESET}\n")
        
        # Gerar ID único
        user_id = str(uuid.uuid4())
        
        # Inserir usuário
        print(f"{YELLOW}Inserindo usuário no banco de dados...{RESET}")
        with conn.cursor() as cur:
            cur.execute(f"""
                INSERT INTO "{schema_name}".users (id, email, password, name, role, active)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING id, email, name, role, active, "createdAt"
            """, (user_id, user_email, password_hash, user_name, user_role, True))
            
            usuario_criado = cur.fetchone()
            conn.commit()
        
        print(f"  {GREEN}{CHECK} Usuário inserido com sucesso!{RESET}\n")
        
        # Exibir informações do usuário criado
        print(f"{GREEN}{'='*70}{RESET}")
        print(f"{GREEN}  USUÁRIO CRIADO COM SUCESSO!{RESET}")
        print(f"{GREEN}{'='*70}{RESET}\n")
        print(f"  {BLUE}ID: {usuario_criado[0]}{RESET}")
        print(f"  {BLUE}Email: {usuario_criado[1]}{RESET}")
        print(f"  {BLUE}Nome: {usuario_criado[2]}{RESET}")
        print(f"  {BLUE}Role: {usuario_criado[3]}{RESET}")
        print(f"  {BLUE}Ativo: {'Sim' if usuario_criado[4] else 'Não'}{RESET}")
        print(f"  {BLUE}Data de criação: {usuario_criado[5]}{RESET}\n")
        
        conn.close()
        return True
        
    except Exception as e:
        conn.rollback()
        print(f"\n{RED}{CROSS} Erro ao inserir usuário:{RESET}")
        print(f"{RED}{str(e)}{RESET}\n")
        import traceback
        traceback.print_exc()
        conn.close()
        return False


if __name__ == "__main__":
    try:
        sucesso = inserir_usuario()
        if sucesso:
            print(f"{GREEN}{CHECK} Script executado com sucesso!{RESET}\n")
            sys.exit(0)
        else:
            print(f"{RED}{CROSS} Script falhou.{RESET}\n")
            sys.exit(1)
    except KeyboardInterrupt:
        print(f"\n\n{YELLOW}Operação cancelada pelo usuário.{RESET}\n")
        sys.exit(1)
    except Exception as e:
        print(f"\n{RED}{CROSS} Erro fatal:{RESET}")
        print(f"{RED}{str(e)}{RESET}\n")
        import traceback
        traceback.print_exc()
        sys.exit(1)

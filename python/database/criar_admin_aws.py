#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script para criar usuário admin no banco de dados AWS
PROJETO BUFON & FRASSON - RTC

Este script:
1. Verifica a conexão com o banco AWS
2. Cria a tabela users se não existir
3. Insere o usuário admin com as credenciais fornecidas
"""

import os
import sys
from pathlib import Path

# Configurar encoding para Windows
if sys.platform == 'win32':
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

# Tentar importar bibliotecas necessárias
try:
    from dotenv import load_dotenv
    DOTENV_AVAILABLE = True
except ImportError:
    print("ERRO: python-dotenv não está instalado")
    print("Execute: pip install python-dotenv")
    sys.exit(1)

try:
    import psycopg2
    from psycopg2.extras import RealDictCursor
    PSYCOPG2_AVAILABLE = True
except ImportError:
    print("ERRO: psycopg2 não está instalado")
    print("Execute: pip install psycopg2-binary")
    sys.exit(1)

try:
    import bcrypt
    BCRYPT_AVAILABLE = True
except ImportError:
    print("ERRO: bcrypt não está instalado")
    print("Execute: pip install bcrypt")
    sys.exit(1)

# Cores para output (usando caracteres ASCII para compatibilidade)
GREEN = '\033[92m'
YELLOW = '\033[93m'
BLUE = '\033[94m'
RED = '\033[91m'
RESET = '\033[0m'
BOLD = '\033[1m'

# Símbolos compatíveis
CHECK = '[OK]'
CROSS = '[X]'
WARN = '[!]'

def main():
    print(f"{BOLD}{BLUE}{'='*60}{RESET}")
    print(f"{BOLD}{BLUE}  CRIAÇÃO DE USUÁRIO ADMIN - AWS{RESET}")
    print(f"{BOLD}{BLUE}{'='*60}{RESET}\n")
    
    # Obter diretório do script
    script_dir = Path(__file__).parent.absolute()
    env_path = script_dir / "backend" / ".env"
    
    # Verificar se .env existe
    if not env_path.exists():
        print(f"{RED}{CROSS} Arquivo .env nao encontrado!{RESET}")
        print(f"{YELLOW}Local esperado: {env_path}{RESET}\n")
        sys.exit(1)
    
    # Carregar variáveis de ambiente
    print(f"{YELLOW}[1/5]{RESET} Carregando configurações do .env...")
    load_dotenv(env_path)
    
    database_url = os.getenv('DATABASE_URL')
    db_host = os.getenv('DB_HOST')
    db_user = os.getenv('DB_USER')
    db_password = os.getenv('DB_PASSWORD')
    db_name = os.getenv('DB_NAME', 'postgres')
    db_port = os.getenv('DB_PORT', '5432')
    
    # Verificar se está configurado
    if not database_url and not all([db_host, db_user, db_password]):
        print(f"{RED}{CROSS} Configuracoes incompletas no .env!{RESET}\n")
        print(f"{YELLOW}Variaveis necessarias:{RESET}")
        if not db_host:
            print(f"  {RED}{CROSS} DB_HOST nao configurado{RESET}")
        if not db_user:
            print(f"  {RED}{CROSS} DB_USER nao configurado{RESET}")
        if not db_password:
            print(f"  {RED}{CROSS} DB_PASSWORD nao configurado{RESET}")
        sys.exit(1)
    
    print(f"{GREEN}{CHECK} Configuracoes carregadas{RESET}")
    if database_url:
        print(f"  {BLUE}Usando: DATABASE_URL{RESET}")
        host_info = "DATABASE_URL configurado"
    else:
        print(f"  {BLUE}Host: {db_host}{RESET}")
        print(f"  {BLUE}Port: {db_port}{RESET}")
        print(f"  {BLUE}Database: {db_name}{RESET}")
        print(f"  {BLUE}User: {db_user}{RESET}")
        host_info = db_host
    print()
    
    # Conectar ao banco
    print(f"{YELLOW}[2/5]{RESET} Conectando ao banco de dados AWS...")
    try:
        if database_url:
            conn = psycopg2.connect(
                database_url,
                connect_timeout=10,
                sslmode='require'
            )
        else:
            conn = psycopg2.connect(
                host=db_host,
                port=int(db_port),
                database=db_name,
                user=db_user,
                password=db_password,
                connect_timeout=10,
                sslmode='require'
            )
        
        # Testar conexão
        cur = conn.cursor()
        cur.execute('SELECT NOW() as current_time, version() as version')
        result = cur.fetchone()
        current_time = result[0]
        version = result[1].split(',')[0] if result[1] else 'N/A'
        cur.close()
        
        print(f"{GREEN}{CHECK} CONECTADO COM SUCESSO!{RESET}")
        print(f"  {BLUE}Data/Hora do servidor: {current_time}{RESET}")
        print(f"  {BLUE}Versao PostgreSQL: {version}{RESET}")
        print(f"  {BLUE}Host: {host_info}{RESET}\n")
    except psycopg2.OperationalError as e:
        print(f"{RED}{CROSS} ERRO AO CONECTAR!{RESET}")
        print(f"{RED}  {str(e)}{RESET}\n")
        print(f"{YELLOW}Possíveis causas:{RESET}")
        print(f"  • Host/URL incorreto")
        print(f"  • Credenciais inválidas")
        print(f"  • Firewall bloqueando conexão")
        print(f"  • Banco de dados não está acessível")
        print(f"  • Timeout de conexão\n")
        sys.exit(1)
    except Exception as e:
        print(f"{RED}{CROSS} ERRO INESPERADO: {str(e)}{RESET}\n")
        sys.exit(1)
    
    # Verificar/criar tabela users
    print(f"{YELLOW}[3/5]{RESET} Verificando/criando tabela users...")
    try:
        cur = conn.cursor()
        
        # Verificar se tabela existe
        cur.execute("""
            SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_schema = 'public' 
                AND table_name = 'users'
            )
        """)
        table_exists = cur.fetchone()[0]
        
        if not table_exists:
            print(f"  {YELLOW}Criando tabela users...{RESET}")
            cur.execute("""
                CREATE TABLE users (
                    id VARCHAR(255) PRIMARY KEY,
                    email VARCHAR(255) UNIQUE NOT NULL,
                    password VARCHAR(255) NOT NULL,
                    name VARCHAR(255) NOT NULL,
                    role VARCHAR(50) NOT NULL DEFAULT 'user',
                    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    "lastLogin" TIMESTAMP,
                    active BOOLEAN DEFAULT TRUE
                )
            """)
            
            # Criar índices
            cur.execute("CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)")
            cur.execute("CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)")
            cur.execute("CREATE INDEX IF NOT EXISTS idx_users_active ON users(active)")
            
            conn.commit()
            print(f"  {GREEN}{CHECK} Tabela users criada com sucesso!{RESET}\n")
        else:
            print(f"  {GREEN}{CHECK} Tabela users ja existe{RESET}\n")
        
        cur.close()
    except Exception as e:
        print(f"{RED}{CROSS} Erro ao verificar/criar tabela: {str(e)}{RESET}\n")
        conn.rollback()
        conn.close()
        sys.exit(1)
    
    # Dados do usuário admin
    admin_email = "marcoslima@compliance-ce.com.br"
    admin_password = "Markos@14042014"
    admin_name = "Marcos Lima"
    admin_role = "admin"
    admin_id = "admin-001"
    
    # Verificar se usuário já existe
    print(f"{YELLOW}[4/5]{RESET} Verificando se usuário admin já existe...")
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute("SELECT id, email, role FROM users WHERE email = %s", (admin_email,))
        existing_user = cur.fetchone()
        cur.close()
        
        if existing_user:
            print(f"  {YELLOW}⚠ Usuário já existe:{RESET}")
            print(f"    {BLUE}ID: {existing_user['id']}{RESET}")
            print(f"    {BLUE}Email: {existing_user['email']}{RESET}")
            print(f"    {BLUE}Role: {existing_user['role']}{RESET}\n")
            
            # Perguntar se deseja atualizar
            print(f"{YELLOW}Deseja atualizar a senha e role deste usuário? (s/n): {RESET}", end='')
            resposta = input().strip().lower()
            
            if resposta == 's':
                # Gerar hash da senha
                print(f"  {BLUE}Gerando hash da senha...{RESET}")
                password_hash = bcrypt.hashpw(admin_password.encode('utf-8'), bcrypt.gensalt(10)).decode('utf-8')
                
                # Atualizar usuário
                cur = conn.cursor()
                cur.execute("""
                    UPDATE users 
                    SET password = %s, 
                        role = %s, 
                        name = %s,
                        "updatedAt" = CURRENT_TIMESTAMP,
                        active = TRUE
                    WHERE email = %s
                """, (password_hash, admin_role, admin_name, admin_email))
                conn.commit()
                cur.close()
                
                print(f"  {GREEN}{CHECK} Usuario atualizado com sucesso!{RESET}\n")
            else:
                print(f"  {YELLOW}Operacao cancelada.{RESET}\n")
        else:
            # Criar novo usuário
            print(f"  {BLUE}Usuario nao encontrado. Criando novo usuario admin...{RESET}")
            
            # Gerar hash da senha
            print(f"  {BLUE}Gerando hash da senha...{RESET}")
            password_hash = bcrypt.hashpw(admin_password.encode('utf-8'), bcrypt.gensalt(10)).decode('utf-8')
            
            # Inserir usuário
            cur = conn.cursor()
            cur.execute("""
                INSERT INTO users (id, email, password, name, role, active)
                VALUES (%s, %s, %s, %s, %s, %s)
            """, (admin_id, admin_email, password_hash, admin_name, admin_role, True))
            conn.commit()
            cur.close()
            
            print(f"  {GREEN}{CHECK} Usuario admin criado com sucesso!{RESET}\n")
    except Exception as e:
        print(f"{RED}{CROSS} Erro ao criar/atualizar usuario: {str(e)}{RESET}\n")
        conn.rollback()
        conn.close()
        sys.exit(1)
    
    # Verificar usuário criado
    print(f"{YELLOW}[5/5]{RESET} Verificando usuário criado...")
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute("SELECT id, email, name, role, active, \"createdAt\" FROM users WHERE email = %s", (admin_email,))
        user = cur.fetchone()
        cur.close()
        
        if user:
            print(f"{GREEN}{CHECK} Usuario verificado:{RESET}")
            print(f"  {BLUE}ID: {user['id']}{RESET}")
            print(f"  {BLUE}Email: {user['email']}{RESET}")
            print(f"  {BLUE}Nome: {user['name']}{RESET}")
            print(f"  {BLUE}Role: {user['role']}{RESET}")
            print(f"  {BLUE}Ativo: {user['active']}{RESET}")
            print(f"  {BLUE}Criado em: {user['createdAt']}{RESET}\n")
        else:
            print(f"{RED}{CROSS} Erro: Usuario nao foi encontrado apos criacao!{RESET}\n")
    except Exception as e:
        print(f"{YELLOW}⚠ Erro ao verificar usuário: {str(e)}{RESET}\n")
    
    # Fechar conexão
    conn.close()
    
    print(f"{BOLD}{GREEN}{'='*60}{RESET}")
    print(f"{BOLD}{GREEN}  {CHECK} PROCESSO CONCLUIDO COM SUCESSO!{RESET}")
    print(f"{BOLD}{GREEN}{'='*60}{RESET}\n")
    print(f"{BLUE}Credenciais do usuario admin:{RESET}")
    print(f"  {BLUE}Email: {admin_email}{RESET}")
    print(f"  {BLUE}Senha: {admin_password}{RESET}")
    print(f"  {BLUE}Role: {admin_role} (SUPER USUARIO ADMINISTRADOR){RESET}\n")

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print(f"\n\n{YELLOW}Operacao cancelada pelo usuario.{RESET}\n")
        sys.exit(0)
    except Exception as e:
        print(f"\n{RED}ERRO INESPERADO: {str(e)}{RESET}\n")
        import traceback
        traceback.print_exc()
        sys.exit(1)

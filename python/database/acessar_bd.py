#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script para Verificar e Acessar o Banco de Dados
PROJETO BUFON & FRASSON - RTC
Conecta ao PostgreSQL (Aurora/RDS) e exibe informações sobre tabelas e estrutura.
Abre interface web no navegador para visualização visual.
"""

import os
import sys
import json
import webbrowser
import threading
import time
import io
from pathlib import Path

# Configurar encoding UTF-8 para Windows
if sys.platform == 'win32':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

# Importações com tratamento de erro
try:
    from dotenv import load_dotenv  # type: ignore
except ImportError:
    print("⚠ ERRO: python-dotenv não está instalado!")
    print("\nPara instalar, execute:")
    print("  pip install python-dotenv")
    print("\nOu execute o script de instalação:")
    print("  python Instalar_Dependencias_BD.py")
    sys.exit(1)

try:
    import psycopg2  # type: ignore
    from psycopg2.extras import RealDictCursor  # type: ignore
except ImportError:
    print("⚠ ERRO: psycopg2 não está instalado!")
    print("\nPara instalar, execute:")
    print("  pip install psycopg2-binary")
    print("\nOu execute o script de instalação:")
    print("  python Instalar_Dependencias_BD.py")
    sys.exit(1)

try:
    from flask import Flask, render_template_string, jsonify, send_file  # type: ignore
    from flask_cors import CORS  # type: ignore
except ImportError:
    print("⚠ ERRO: Flask não está instalado!")
    print("\nPara instalar, execute:")
    print("  pip install flask flask-cors")
    print("\nOu execute o script de instalação:")
    print("  python Instalar_Dependencias_BD.py")
    sys.exit(1)

# Cores para output no terminal
GREEN = '\033[92m'
YELLOW = '\033[93m'
BLUE = '\033[94m'
RED = '\033[91m'
CYAN = '\033[96m'
MAGENTA = '\033[95m'
RESET = '\033[0m'
BOLD = '\033[1m'

def carregar_configuracao():
    """Carrega configurações do arquivo .env do backend."""
    script_dir = Path(__file__).parent.absolute()
    env_path = script_dir / "backend" / ".env"
    
    if not env_path.exists():
        print(f"{RED}ERRO: Arquivo .env não encontrado em: {env_path}{RESET}")
        print(f"{YELLOW}Certifique-se de que o arquivo backend/.env existe e está configurado.{RESET}")
        return None
    
    load_dotenv(env_path)
    
    # Tentar DATABASE_URL primeiro
    database_url = os.getenv('DATABASE_URL')
    if database_url:
        return {'connection_string': database_url}
    
    # Se não tiver DATABASE_URL, usar variáveis individuais
    db_host = os.getenv('DB_HOST')
    db_port = os.getenv('DB_PORT', '5432')
    db_name = os.getenv('DB_NAME', 'postgres')
    db_user = os.getenv('DB_USER')
    db_password = os.getenv('DB_PASSWORD')
    
    if not all([db_host, db_user, db_password]):
        print(f"{RED}ERRO: Configurações do banco de dados incompletas no .env{RESET}")
        print(f"{YELLOW}Configure DB_HOST, DB_USER, DB_PASSWORD ou DATABASE_URL{RESET}")
        return None
    
    return {
        'host': db_host,
        'port': int(db_port),
        'database': db_name,
        'user': db_user,
        'password': db_password
    }

def conectar_banco(config):
    """Conecta ao banco de dados PostgreSQL."""
    try:
        if 'connection_string' in config:
            conn = psycopg2.connect(
                config['connection_string'],
                sslmode='require'
            )
        else:
            conn = psycopg2.connect(
                host=config['host'],
                port=config['port'],
                database=config['database'],
                user=config['user'],
                password=config['password'],
                sslmode='require'
            )
        return conn
    except psycopg2.OperationalError as e:
        print(f"{RED}ERRO ao conectar ao banco de dados:{RESET}")
        print(f"{RED}{str(e)}{RESET}")
        return None
    except Exception as e:
        print(f"{RED}ERRO inesperado:{RESET}")
        print(f"{RED}{str(e)}{RESET}")
        return None

def listar_tabelas(conn):
    """Lista todas as tabelas do banco de dados."""
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute("""
            SELECT 
                table_name,
                table_type
            FROM information_schema.tables
            WHERE table_schema = 'public'
            ORDER BY table_name
        """)
        tabelas = cur.fetchall()
        cur.close()
        return tabelas
    except Exception as e:
        print(f"{RED}Erro ao listar tabelas: {str(e)}{RESET}")
        return []

def obter_estrutura_tabela(conn, nome_tabela):
    """Obtém a estrutura completa de uma tabela."""
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        
        # Obter colunas
        cur.execute("""
            SELECT 
                column_name,
                data_type,
                character_maximum_length,
                is_nullable,
                column_default
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = %s
            ORDER BY ordinal_position
        """, (nome_tabela,))
        colunas = cur.fetchall()
        
        # Obter índices
        cur.execute("""
            SELECT 
                indexname,
                indexdef
            FROM pg_indexes
            WHERE schemaname = 'public' AND tablename = %s
        """, (nome_tabela,))
        indices = cur.fetchall()
        
        # Obter constraints (chaves primárias, foreign keys, etc)
        cur.execute("""
            SELECT
                tc.constraint_name,
                tc.constraint_type,
                kcu.column_name
            FROM information_schema.table_constraints tc
            JOIN information_schema.key_column_usage kcu
                ON tc.constraint_name = kcu.constraint_name
            WHERE tc.table_schema = 'public' 
                AND tc.table_name = %s
            ORDER BY tc.constraint_type, tc.constraint_name
        """, (nome_tabela,))
        constraints = cur.fetchall()
        
        # Contar registros
        cur.execute(f"SELECT COUNT(*) as total FROM {nome_tabela}")
        total_registros = cur.fetchone()['total']
        
        cur.close()
        
        return {
            'colunas': colunas,
            'indices': indices,
            'constraints': constraints,
            'total_registros': total_registros
        }
    except Exception as e:
        print(f"{RED}Erro ao obter estrutura da tabela: {str(e)}{RESET}")
        return None

def exibir_estrutura_tabela(nome_tabela, estrutura):
    """Exibe a estrutura de uma tabela de forma formatada."""
    print(f"\n{BOLD}{CYAN}{'='*80}{RESET}")
    print(f"{BOLD}{CYAN}  TABELA: {nome_tabela.upper()}{RESET}")
    print(f"{BOLD}{CYAN}{'='*80}{RESET}")
    
    print(f"\n{BOLD}📊 Total de Registros:{RESET} {GREEN}{estrutura['total_registros']}{RESET}")
    
    # Colunas
    print(f"\n{BOLD}📋 COLUNAS:{RESET}")
    print(f"{BLUE}{'-'*80}{RESET}")
    print(f"{BOLD}{'Nome':<25} {'Tipo':<20} {'Tamanho':<10} {'Nullable':<10} {'Default'}{RESET}")
    print(f"{BLUE}{'-'*80}{RESET}")
    
    for col in estrutura['colunas']:
        nome = col['column_name']
        tipo = col['data_type']
        tamanho = str(col['character_maximum_length']) if col['character_maximum_length'] else '-'
        nullable = 'SIM' if col['is_nullable'] == 'YES' else 'NÃO'
        default = str(col['column_default']) if col['column_default'] else '-'
        
        # Destacar chave primária
        if any(c['constraint_type'] == 'PRIMARY KEY' and c['column_name'] == nome 
               for c in estrutura['constraints']):
            nome = f"{GREEN}🔑 {nome}{RESET}"
        
        print(f"{nome:<30} {tipo:<20} {tamanho:<10} {nullable:<10} {default}")
    
    # Constraints
    if estrutura['constraints']:
        print(f"\n{BOLD}🔒 CONSTRAINTS:{RESET}")
        print(f"{BLUE}{'-'*80}{RESET}")
        for constraint in estrutura['constraints']:
            tipo = constraint['constraint_type']
            nome = constraint['constraint_name']
            coluna = constraint['column_name']
            
            if tipo == 'PRIMARY KEY':
                print(f"{GREEN}🔑 PRIMARY KEY{RESET}: {nome} ({coluna})")
            elif tipo == 'FOREIGN KEY':
                print(f"{YELLOW}🔗 FOREIGN KEY{RESET}: {nome} ({coluna})")
            elif tipo == 'UNIQUE':
                print(f"{CYAN}✨ UNIQUE{RESET}: {nome} ({coluna})")
            else:
                print(f"{MAGENTA}📌 {tipo}{RESET}: {nome} ({coluna})")
    
    # Índices
    if estrutura['indices']:
        print(f"\n{BOLD}📇 ÍNDICES:{RESET}")
        print(f"{BLUE}{'-'*80}{RESET}")
        for idx in estrutura['indices']:
            print(f"  {YELLOW}•{RESET} {idx['indexname']}")
            print(f"    {BLUE}{idx['indexdef']}{RESET}")

def exibir_resumo_banco(conn, config):
    """Exibe um resumo geral do banco de dados."""
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        
        # Informações do banco
        cur.execute("SELECT current_database() as database, version() as version")
        info = cur.fetchone()
        
        # Contar tabelas
        cur.execute("""
            SELECT COUNT(*) as total 
            FROM information_schema.tables 
            WHERE table_schema = 'public'
        """)
        total_tabelas = cur.fetchone()['total']
        
        # Tamanho do banco
        cur.execute("""
            SELECT pg_size_pretty(pg_database_size(current_database())) as tamanho
        """)
        tamanho = cur.fetchone()['tamanho']
        
        cur.close()
        
        print(f"\n{BOLD}{GREEN}{'='*80}{RESET}")
        print(f"{BOLD}{GREEN}  RESUMO DO BANCO DE DADOS{RESET}")
        print(f"{BOLD}{GREEN}{'='*80}{RESET}")
        print(f"\n{BOLD}Database:{RESET} {CYAN}{info['database']}{RESET}")
        if 'host' in config:
            print(f"{BOLD}Host:{RESET} {CYAN}{config['host']}{RESET}")
            print(f"{BOLD}Port:{RESET} {CYAN}{config['port']}{RESET}")
        print(f"{BOLD}Total de Tabelas:{RESET} {GREEN}{total_tabelas}{RESET}")
        print(f"{BOLD}Tamanho do Banco:{RESET} {GREEN}{tamanho}{RESET}")
        print(f"{BOLD}Versão PostgreSQL:{RESET} {BLUE}{info['version'].split(',')[0]}{RESET}")
        
    except Exception as e:
        print(f"{RED}Erro ao obter resumo: {str(e)}{RESET}")

# Variáveis globais para o servidor web
app = Flask(__name__)
CORS(app)
db_connection = None
db_config = None

def obter_dados_banco():
    """Obtém todos os dados do banco para exibição na web."""
    global db_connection, db_config
    
    if not db_connection:
        return None
    
    try:
        # Resumo do banco
        cur = db_connection.cursor(cursor_factory=RealDictCursor)
        cur.execute("SELECT current_database() as database, version() as version")
        info = cur.fetchone()
        
        if not info:
            cur.close()
            return None
        
        cur.execute("""
            SELECT COUNT(*) as total 
            FROM information_schema.tables 
            WHERE table_schema = 'public'
        """)
        total_result = cur.fetchone()
        total_tabelas = total_result['total'] if total_result else 0
        
        cur.execute("""
            SELECT pg_size_pretty(pg_database_size(current_database())) as tamanho
        """)
        tamanho_result = cur.fetchone()
        tamanho = tamanho_result['tamanho'] if tamanho_result else 'N/A'
        
        # Listar tabelas
        tabelas = listar_tabelas(db_connection)
        
        # Obter estrutura de cada tabela
        tabelas_completas = []
        for tabela in tabelas:
            estrutura = obter_estrutura_tabela(db_connection, tabela['table_name'])
            if estrutura:
                # Converter para dicionário simples
                tabelas_completas.append({
                    'nome': tabela['table_name'],
                    'tipo': tabela['table_type'],
                    'estrutura': {
                        'colunas': [dict(col) for col in estrutura['colunas']],
                        'indices': [dict(idx) for idx in estrutura['indices']],
                        'constraints': [dict(c) for c in estrutura['constraints']],
                        'total_registros': estrutura['total_registros']
                    }
                })
        
        cur.close()
        
        return {
            'database': info['database'],
            'version': info['version'].split(',')[0] if info['version'] else 'N/A',
            'host': db_config.get('host', 'N/A') if db_config else 'N/A',
            'port': str(db_config.get('port', 'N/A')) if db_config else 'N/A',
            'total_tabelas': total_tabelas,
            'tamanho': tamanho,
            'tabelas': tabelas_completas
        }
    except Exception as e:
        print(f"{RED}Erro ao obter dados: {str(e)}{RESET}")
        return None

@app.route('/favicon.svg')
def favicon():
    """Serve o favicon do projeto."""
    script_dir = Path(__file__).parent.absolute()
    favicon_path = script_dir / "public" / "favicon.svg"
    try:
        return send_file(str(favicon_path), mimetype='image/svg+xml')
    except Exception:
        return '', 404

@app.route('/')
def index():
    """Página principal com interface visual."""
    html_template = """
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Verificador de Banco de Dados - RTC BUFON & FRASSON</title>
    <link rel="icon" type="image/svg+xml" href="/favicon.svg">
    <link rel="alternate icon" href="/favicon.svg">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: linear-gradient(135deg, #1a2332 0%, #2c5282 100%);
            color: #333;
            min-height: 100vh;
            padding: 20px;
        }
        .container { max-width: 1400px; margin: 0 auto; }
        .header {
            background: white;
            border-radius: 15px;
            padding: 30px;
            margin-bottom: 20px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.2);
        }
        .header h1 { color: #2c5282; font-size: 2.5em; margin-bottom: 10px; }
        .header p { color: #666; font-size: 1.1em; }
        .summary {
            background: white;
            border-radius: 15px;
            padding: 25px;
            margin-bottom: 20px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
        }
        .summary-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
            gap: 20px;
            margin-top: 20px;
        }
        .summary-card {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 20px;
            border-radius: 10px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
        }
        .summary-card h3 {
            font-size: 0.9em;
            opacity: 0.9;
            margin-bottom: 10px;
            text-transform: uppercase;
            letter-spacing: 1px;
        }
        .summary-card .value { font-size: 2em; font-weight: bold; }
        .tables-container {
            background: white;
            border-radius: 15px;
            padding: 25px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
        }
        .table-card {
            margin-bottom: 30px;
            border: 2px solid #e5e7eb;
            border-radius: 10px;
            overflow: hidden;
        }
        .table-header {
            background: linear-gradient(135deg, #2c5282 0%, #1a2332 100%);
            color: white;
            padding: 20px;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .table-header h2 { font-size: 1.5em; }
        .table-badge {
            background: rgba(255,255,255,0.2);
            padding: 5px 15px;
            border-radius: 20px;
            font-size: 0.9em;
        }
        .table-content { padding: 20px; }
        .columns-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 20px;
        }
        .columns-table th {
            background: #f3f4f6;
            padding: 12px;
            text-align: left;
            font-weight: 600;
            color: #374151;
            border-bottom: 2px solid #e5e7eb;
        }
        .columns-table td {
            padding: 12px;
            border-bottom: 1px solid #e5e7eb;
        }
        .columns-table tr:hover { background: #f9fafb; }
        .primary-key { color: #10b981; font-weight: bold; }
        .nullable-yes { color: #f59e0b; }
        .nullable-no { color: #ef4444; }
        .constraints, .indexes { margin-top: 20px; }
        .constraints h3, .indexes h3 {
            color: #2c5282;
            margin-bottom: 15px;
            font-size: 1.2em;
        }
        .constraint-item, .index-item {
            background: #f9fafb;
            padding: 15px;
            border-radius: 8px;
            margin-bottom: 10px;
            border-left: 4px solid #2c5282;
        }
        .constraint-item strong { color: #2c5282; }
        .loading {
            text-align: center;
            padding: 50px;
            color: #666;
        }
        .error {
            background: #fee2e2;
            color: #991b1b;
            padding: 20px;
            border-radius: 10px;
            margin: 20px 0;
        }
        .refresh-btn {
            background: #2c5282;
            color: white;
            border: none;
            padding: 10px 20px;
            border-radius: 8px;
            cursor: pointer;
            font-size: 1em;
            margin-top: 20px;
        }
        .refresh-btn:hover { background: #1a2332; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🗄️ Verificador de Banco de Dados</h1>
            <p>RTC BUFON & FRASSON - PostgreSQL (Aurora/RDS)</p>
        </div>
        <div id="content">
            <div class="loading">
                <p>Carregando informações do banco de dados...</p>
            </div>
        </div>
    </div>
    <script>
        async function loadData() {
            try {
                const response = await fetch('/api/data');
                const data = await response.json();
                if (data.error) {
                    document.getElementById('content').innerHTML = `
                        <div class="error">
                            <h2>Erro ao carregar dados</h2>
                            <p>${data.error}</p>
                        </div>
                    `;
                    return;
                }
                let html = `
                    <div class="summary">
                        <h2 style="color: #2c5282; margin-bottom: 20px;">📊 Resumo do Banco de Dados</h2>
                        <div class="summary-grid">
                            <div class="summary-card" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">
                                <h3>Database</h3>
                                <div class="value">${data.database}</div>
                            </div>
                            <div class="summary-card" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);">
                                <h3>Total de Tabelas</h3>
                                <div class="value">${data.total_tabelas}</div>
                            </div>
                            <div class="summary-card" style="background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);">
                                <h3>Tamanho</h3>
                                <div class="value">${data.tamanho}</div>
                            </div>
                            <div class="summary-card" style="background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%);">
                                <h3>Host</h3>
                                <div class="value" style="font-size: 1.2em;">${data.host}</div>
                            </div>
                        </div>
                        <p style="margin-top: 20px; color: #666;">
                            <strong>Versão PostgreSQL:</strong> ${data.version}
                        </p>
                        <button class="refresh-btn" onclick="loadData()">🔄 Atualizar</button>
                    </div>
                    <div class="tables-container">
                        <h2 style="color: #2c5282; margin-bottom: 20px;">📋 Tabelas do Banco de Dados</h2>
                `;
                if (data.tabelas.length === 0) {
                    html += '<p style="text-align: center; padding: 40px; color: #666;">Nenhuma tabela encontrada no banco de dados.</p>';
                } else {
                    data.tabelas.forEach(tabela => {
                        html += `
                            <div class="table-card">
                                <div class="table-header">
                                    <h2>📊 ${tabela.nome}</h2>
                                    <div class="table-badge">${tabela.estrutura.total_registros} registros</div>
                                </div>
                                <div class="table-content">
                                    <h3 style="color: #2c5282; margin-bottom: 15px;">Colunas</h3>
                                    <table class="columns-table">
                                        <thead>
                                            <tr>
                                                <th>Nome</th>
                                                <th>Tipo</th>
                                                <th>Tamanho</th>
                                                <th>Nullable</th>
                                                <th>Default</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                        `;
                        tabela.estrutura.colunas.forEach(col => {
                            const isPK = tabela.estrutura.constraints.some(
                                c => c.constraint_type === 'PRIMARY KEY' && c.column_name === col.column_name
                            );
                            const nomeClass = isPK ? 'primary-key' : '';
                            const nomeDisplay = isPK ? '🔑 ' + col.column_name : col.column_name;
                            const nullableClass = col.is_nullable === 'YES' ? 'nullable-yes' : 'nullable-no';
                            html += `
                                <tr>
                                    <td class="${nomeClass}">${nomeDisplay}</td>
                                    <td>${col.data_type}</td>
                                    <td>${col.character_maximum_length || '-'}</td>
                                    <td class="${nullableClass}">${col.is_nullable === 'YES' ? 'SIM' : 'NÃO'}</td>
                                    <td style="font-family: monospace; font-size: 0.9em;">${col.column_default || '-'}</td>
                                </tr>
                            `;
                        });
                        html += `</tbody></table>`;
                        if (tabela.estrutura.constraints.length > 0) {
                            html += `<div class="constraints"><h3>🔒 Constraints</h3>`;
                            tabela.estrutura.constraints.forEach(constraint => {
                                const icon = constraint.constraint_type === 'PRIMARY KEY' ? '🔑' : 
                                            constraint.constraint_type === 'FOREIGN KEY' ? '🔗' : '✨';
                                html += `
                                    <div class="constraint-item">
                                        <strong>${icon} ${constraint.constraint_type}</strong>: ${constraint.constraint_name} (${constraint.column_name})
                                    </div>
                                `;
                            });
                            html += `</div>`;
                        }
                        if (tabela.estrutura.indices.length > 0) {
                            html += `<div class="indexes"><h3>📇 Índices</h3>`;
                            tabela.estrutura.indices.forEach(index => {
                                html += `
                                    <div class="index-item">
                                        <strong>${index.indexname}</strong><br>
                                        <span style="font-family: monospace; font-size: 0.9em; color: #666;">${index.indexdef}</span>
                                    </div>
                                `;
                            });
                            html += `</div>`;
                        }
                        html += `</div></div>`;
                    });
                }
                html += `</div>`;
                document.getElementById('content').innerHTML = html;
            } catch (error) {
                document.getElementById('content').innerHTML = `
                    <div class="error">
                        <h2>Erro ao carregar dados</h2>
                        <p>${error.message}</p>
                    </div>
                `;
            }
        }
        loadData();
        setInterval(loadData, 30000);
    </script>
</body>
</html>
    """
    return render_template_string(html_template)

@app.route('/api/data')
def api_data():
    """API para obter dados do banco."""
    dados = obter_dados_banco()
    if dados:
        return jsonify(dados)
    else:
        return jsonify({'error': 'Não foi possível conectar ao banco de dados'}), 500

def iniciar_servidor_web(port=5000):
    """Inicia o servidor web Flask."""
    app.run(host='127.0.0.1', port=port, debug=False, use_reloader=False)

def main():
    """Função principal."""
    global db_connection, db_config
    
    print(f"{BOLD}{BLUE}{'='*80}{RESET}")
    print(f"{BOLD}{BLUE}  VERIFICADOR DE BANCO DE DADOS - RTC BUFON & FRASSON{RESET}")
    print(f"{BOLD}{BLUE}{'='*80}{RESET}\n")
    
    # Carregar configuração
    print(f"{YELLOW}[1/3]{RESET} Carregando configurações...")
    config = carregar_configuracao()
    if not config:
        input("\nPressione ENTER para sair...")
        sys.exit(1)
    db_config = config
    print(f"    {GREEN}✓ Configurações carregadas{RESET}\n")
    
    # Conectar ao banco
    print(f"{YELLOW}[2/3]{RESET} Conectando ao banco de dados...")
    conn = conectar_banco(config)
    if not conn:
        input("\nPressione ENTER para sair...")
        sys.exit(1)
    db_connection = conn
    print(f"    {GREEN}✓ Conectado com sucesso!{RESET}\n")
    
    # Iniciar servidor web
    print(f"{YELLOW}[3/3]{RESET} Iniciando interface web...")
    port = 5000
    url = f"http://127.0.0.1:{port}"
    
    # Abrir navegador após um pequeno delay
    def abrir_navegador():
        time.sleep(1.5)
        webbrowser.open(url)
    
    threading.Thread(target=abrir_navegador, daemon=True).start()
    
    print(f"    {GREEN}✓ Servidor iniciado!{RESET}")
    print(f"    {BLUE}✓ Navegador será aberto automaticamente{RESET}")
    print(f"\n{BOLD}{GREEN}{'='*80}{RESET}")
    print(f"{BOLD}{GREEN}  Interface disponível em: {url}{RESET}")
    print(f"{BOLD}{GREEN}  Pressione Ctrl+C para encerrar{RESET}")
    print(f"{BOLD}{GREEN}{'='*80}{RESET}\n")
    
    try:
        iniciar_servidor_web(port)
    except KeyboardInterrupt:
        print(f"\n\n{YELLOW}Encerrando servidor...{RESET}")
        if db_connection:
            db_connection.close()
        print(f"{GREEN}✓ Servidor encerrado.{RESET}\n")
        sys.exit(0)

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print(f"\n\n{YELLOW}Operação cancelada pelo usuário.{RESET}\n")
        sys.exit(0)
    except Exception as e:
        print(f"\n{RED}ERRO: {str(e)}{RESET}\n")
        input("Pressione ENTER para sair...")
        sys.exit(1)

/**
 * Servidor Express para PROJETO BUFON & FRASSON - RTC
 */

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';

// Carregar variáveis de ambiente
dotenv.config();

// Schema do banco de dados
const DB_SCHEMA = 'PROJETOBEF';

const app = express();
const { Pool } = pg;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Middleware de logging para debug
app.use((req, res, next) => {
  const start = Date.now();
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`);
  });
  
  next();
});

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 100 // máximo 100 requisições por IP
});
app.use('/api/', limiter);

// Pool de conexões PostgreSQL
let pool = null;

// Função para criar pool de conexões
function createPool() {
  const isAWS = process.env.DB_HOST?.includes('rds.amazonaws.com') || process.env.DB_HOST?.includes('rds.amazonaws.com');
  
  const config = {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME || 'postgres',
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    // SSL obrigatório para AWS RDS
    ssl: isAWS ? { 
      rejectUnauthorized: false,
      require: true
    } : false,
    max: 20,
    idleTimeoutMillis: 30000, // 30s - tempo razoável para manter conexões ociosas
    connectionTimeoutMillis: 30000, // 30s - timeout aumentado para AWS RDS que pode ser mais lento
    // Configurações adicionais para AWS
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
    // Nota: statement_timeout e query_timeout não são propriedades válidas do pg.Pool
    // Os timeouts são controlados pelas Promises.race() nas rotas específicas
  };

  console.log(`  Configurando conexão com:`);
  console.log(`    Host: ${config.host}`);
  console.log(`    Port: ${config.port}`);
  console.log(`    Database: ${config.database}`);
  console.log(`    User: ${config.user}`);
  console.log(`    SSL: ${isAWS ? 'Habilitado (AWS RDS)' : 'Desabilitado'}`);

  return new Pool(config);
}

// Inicializar pool
async function initializeDatabase() {
  try {
    if (!process.env.DB_HOST) {
      console.warn('⚠ DB_HOST não configurado no .env - servidor funcionará sem banco de dados');
      pool = null;
      return;
    }

    pool = createPool();
    console.log('✓ Pool de conexões PostgreSQL criado');
    
    // Testar conexão com timeout reduzido para não travar o servidor
    console.log('  Testando conexão com banco de dados AWS...');
    const testResult = await Promise.race([
      pool.query('SELECT NOW() as current_time, version() as pg_version, current_database() as db_name, inet_server_addr() as server_ip'),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Timeout: Conexão demorou mais de 10 segundos')), 10000)
      )
    ]);
    
    console.log('✓ Conexão com banco de dados AWS estabelecida com sucesso!');
    console.log(`  Host: ${process.env.DB_HOST}`);
    console.log(`  Database: ${testResult.rows[0].db_name}`);
    console.log(`  Server IP: ${testResult.rows[0].server_ip || 'N/A'}`);
    console.log(`  PostgreSQL: ${testResult.rows[0].pg_version.split(',')[0]}`);
    console.log(`  Timestamp: ${testResult.rows[0].current_time}`);
  } catch (error) {
    console.warn('⚠ Aviso: Não foi possível conectar ao banco de dados AWS:');
    console.warn(`  Mensagem: ${error.message}`);
    console.warn(`  Host configurado: ${process.env.DB_HOST || 'NÃO CONFIGURADO'}`);
    console.warn(`  Porta: ${process.env.DB_PORT || '5432'}`);
    console.warn(`  Database: ${process.env.DB_NAME || 'postgres'}`);
    console.warn(`  User: ${process.env.DB_USER || 'NÃO CONFIGURADO'}`);
    console.warn('⚠ O servidor continuará rodando, mas funcionalidades que dependem do banco podem não funcionar.');
    
    if (error.message.includes('timeout') || error.message.includes('ECONNREFUSED')) {
      console.warn('\n  Possíveis causas:');
      console.warn('    1. O banco de dados AWS não está acessível da sua rede');
      console.warn('    2. O Security Group do RDS não permite conexões do seu IP');
      console.warn('    3. O endpoint do banco está incorreto');
      console.warn('    4. Problemas de rede/firewall');
    }
    
    if (error.message.includes('password authentication failed')) {
      console.warn('\n  Erro de autenticação:');
      console.warn('    Verifique se o usuário e senha estão corretos no .env');
    }
    
    // Fechar pool se foi criado mas falhou na conexão
    if (pool) {
      try {
        await pool.end();
      } catch (e) {
        // Ignorar erros ao fechar pool
      }
    }
    pool = null;
  }
}

// Inicializar conexão (não bloquear a inicialização do servidor)
initializeDatabase().catch(err => {
  console.error('Erro crítico ao inicializar banco:', err);
  pool = null;
});

// Middleware de autenticação
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    console.log('✗ Autenticação falhou: Token não fornecido');
    console.log('  Rota:', req.method, req.path);
    return res.status(401).json({ error: 'Token não fornecido' });
  }

  jwt.verify(token, process.env.JWT_SECRET || 'default-secret', (err, user) => {
    if (err) {
      console.log('✗ Autenticação falhou: Token inválido');
      console.log('  Rota:', req.method, req.path);
      console.log('  Erro:', err.message);
      return res.status(403).json({ error: 'Token inválido' });
    }
    console.log('✓ Autenticação bem-sucedida para:', user.email || user.id);
    req.user = user;
    next();
  });
};

// ==================== ROTAS PÚBLICAS ====================

// Health check simples - apenas verifica se o servidor está rodando
app.get('/api/ping', (req, res) => {
  res.json({ 
    status: 'ok', 
    message: 'Servidor está rodando',
    timestamp: new Date().toISOString()
  });
});

// Health check completo - verifica servidor e banco de dados
app.get('/api/health', async (req, res) => {
  // Timeout de 2 segundos para evitar que o health check trave
  const timeout = setTimeout(() => {
    if (!res.headersSent) {
      res.status(503).json({
        status: 'error',
        message: 'Timeout ao verificar banco de dados',
        server: 'online',
        database: {
          connected: false,
          configured: !!process.env.DB_HOST,
          host: process.env.DB_HOST || 'N/A',
          database: 'N/A',
          tables: {},
          error: 'Timeout: A consulta ao banco demorou mais de 2 segundos'
        },
        host: process.env.DB_HOST || 'N/A'
      });
    }
  }, 2000);

  try {
    // Primeiro, responder que o servidor está online
    // Isso permite que o frontend saiba que o backend está rodando mesmo se o banco estiver lento
    
    if (!pool) {
      clearTimeout(timeout);
      return res.status(200).json({ 
        status: 'partial', 
        message: 'Servidor online, mas banco de dados não configurado',
        server: 'online',
        database: {
          connected: false,
          configured: false,
          host: process.env.DB_HOST || 'N/A',
          database: 'N/A',
          tables: {}
        },
        host: process.env.DB_HOST || 'N/A'
      });
    }

    // Testar conexão com o banco com timeout
    const queryPromise = Promise.all([
      pool.query('SELECT NOW() as current_time, version() as pg_version, current_database() as database_name, inet_server_addr() as server_address'),
      pool.query(`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = $1 
        AND table_type = 'BASE TABLE'
        ORDER BY table_name
      `, [DB_SCHEMA])
    ]);

    // Adicionar timeout adicional na query
    const queryWithTimeout = Promise.race([
      queryPromise,
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Query timeout após 2 segundos')), 2000)
      )
    ]);

    const [dbInfo, tablesInfo] = await queryWithTimeout;
    
    clearTimeout(timeout);
    
    // Criar objeto com informações sobre as tabelas
    // Normalizar nomes para minúsculas para facilitar verificação
    const tables = {};
    if (tablesInfo && tablesInfo.rows) {
      tablesInfo.rows.forEach(row => {
        const tableName = row.table_name;
        const tableNameLower = tableName.toLowerCase();
        // Adicionar em minúsculas
        tables[tableNameLower] = true;
        // Também manter o nome original para compatibilidade
        tables[tableName] = true;
      });
    }
    
    // Log para debug (pode remover depois)
    console.log('Tabelas encontradas:', Object.keys(tables));
    console.log('Tabela users existe?', !!tables['users']);
    console.log('Tabelas raw:', tablesInfo?.rows?.map(r => r.table_name));
    
    if (!res.headersSent) {
      res.json({
        status: 'ok',
        message: 'Servidor e banco de dados funcionando',
        server: 'online',
        timestamp: dbInfo.rows[0].current_time,
        database: {
          connected: true,
          configured: true,
          type: 'RDS PostgreSQL',
          host: process.env.DB_HOST || 'N/A',
          database: dbInfo.rows[0].database_name || 'N/A',
          serverAddress: dbInfo.rows[0].server_address || 'N/A',
          pgVersion: dbInfo.rows[0].pg_version?.split(',')[0] || 'N/A',
          tables: tables
        },
        host: process.env.DB_HOST || 'N/A',
        databaseName: dbInfo.rows[0].database_name || 'N/A',
        serverAddress: dbInfo.rows[0].server_address || 'N/A',
        pgVersion: dbInfo.rows[0].pg_version?.split(',')[0] || 'N/A'
      });
    }
  } catch (error) {
    clearTimeout(timeout);
    console.error('Erro no health check:', error);
    
    // Sempre retornar que o servidor está online, mesmo se o banco falhar
    if (!res.headersSent) {
      res.status(200).json({
        status: 'partial',
        message: 'Servidor online, mas banco de dados com problemas',
        server: 'online',
        error: error.message,
        database: {
          connected: false,
          configured: !!process.env.DB_HOST,
          host: process.env.DB_HOST || 'N/A',
          database: 'N/A',
          tables: {},
          error: error.message
        },
        host: process.env.DB_HOST || 'N/A'
      });
    }
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email e senha são obrigatórios' });
    }

    if (!pool) {
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    // Buscar usuário
    const result = await pool.query(
      `SELECT id, email, name, role, password FROM ${DB_SCHEMA}.users WHERE email = $1`,
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Credenciais inválidas' });
    }

    const user = result.rows[0];

    // Verificar senha
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Credenciais inválidas' });
    }

    // Gerar token
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET || 'default-secret',
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Erro no login:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Registrar usuário
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name } = req.body;

    if (!email || !password || !name) {
      return res.status(400).json({ error: 'Email, senha e nome são obrigatórios' });
    }

    if (!pool) {
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    // Verificar se usuário já existe
    const existingUser = await pool.query(`SELECT id FROM ${DB_SCHEMA}.users WHERE email = $1`, [email]);
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'Email já cadastrado' });
    }

    // Hash da senha
    const hashedPassword = await bcrypt.hash(password, 10);

    // Criar usuário
    const result = await pool.query(
      `INSERT INTO ${DB_SCHEMA}.users (email, password, name, role) VALUES ($1, $2, $3, $4) RETURNING id, email, name, role`,
      [email, hashedPassword, name, 'user']
    );

    const user = result.rows[0];

    // Gerar token
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET || 'default-secret',
      { expiresIn: '24h' }
    );

    res.status(201).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Erro no registro:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Verificar token
app.get('/api/auth/verify', authenticateToken, (req, res) => {
  res.json({ valid: true, user: req.user });
});

// ==================== ROTAS PROTEGIDAS ====================

// Listar usuários
app.get('/api/auth/users', authenticateToken, async (req, res) => {
  const requestId = Date.now();
  try {
    console.log(`[${requestId}] === INÍCIO: Listar usuários ===`);
    console.log(`[${requestId}] Headers:`, {
      'authorization': req.headers['authorization'] ? 'Token presente' : 'Token ausente',
      'content-type': req.headers['content-type']
    });
    
    if (!pool) {
      console.log(`[${requestId}] ✗ Pool de conexão não disponível`);
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    console.log(`[${requestId}] Verificando pool...`);
    console.log(`[${requestId}] Pool total: ${pool.totalCount || 'N/A'}, idle: ${pool.idleCount || 'N/A'}, waiting: ${pool.waitingCount || 'N/A'}`);

    console.log(`[${requestId}] Executando query para listar usuários...`);
    const startQuery = Date.now();
    
    let result;
    try {
      // Query otimizada: SELECT apenas campos necessários
      // NOTA: Para melhor performance com muitos registros, considere criar índice: CREATE INDEX idx_users_createdAt ON users("createdAt" DESC);
      result = await Promise.race([
        pool.query(
          `SELECT id, email, name, role, active, "createdAt" FROM ${DB_SCHEMA}.users ORDER BY "createdAt" DESC`
        ),
        new Promise((_, reject) => 
          setTimeout(() => {
            console.error(`[${requestId}] ⏱️ Timeout: Query demorou mais de 20 segundos`);
            reject(new Error('Timeout: Query demorou mais de 20 segundos'));
          }, 20000)
        )
      ]);
      const queryDuration = Date.now() - startQuery;
      console.log(`[${requestId}] ✓ Query concluída em ${queryDuration}ms`);
    } catch (queryError) {
      const queryDuration = Date.now() - startQuery;
      console.error(`[${requestId}] ✗ Erro na query após ${queryDuration}ms:`, queryError.message);
      console.error(`[${requestId}] Stack:`, queryError.stack);
      return res.status(500).json({ 
        error: 'Erro ao buscar usuários no banco de dados', 
        details: queryError.message 
      });
    }

    console.log(`[${requestId}] ✓ Usuários encontrados: ${result.rows.length}`);
    console.log(`[${requestId}] === FIM: Listar usuários (SUCESSO) ===`);
    res.json(result.rows);
  } catch (error) {
    console.error(`[${requestId}] ✗ Erro ao listar usuários:`, error);
    console.error(`[${requestId}] Detalhes do erro:`, error.message);
    console.error(`[${requestId}] Stack:`, error.stack);
    console.error(`[${requestId}] === FIM: Listar usuários (ERRO) ===`);
    res.status(500).json({ error: 'Erro interno do servidor', details: error.message });
  }
});

// Atualizar usuário
app.put('/api/auth/users/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, role, active } = req.body;

    if (!pool) {
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    const updates = [];
    const values = [];
    let paramCount = 1;

    if (name !== undefined) {
      updates.push(`name = $${paramCount++}`);
      values.push(name);
    }
    if (email !== undefined) {
      updates.push(`email = $${paramCount++}`);
      values.push(email);
    }
    if (role !== undefined) {
      updates.push(`role = $${paramCount++}`);
      values.push(role);
    }
    if (active !== undefined) {
      updates.push(`active = $${paramCount++}`);
      values.push(active);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'Nenhum campo para atualizar' });
    }

    values.push(id);
    const query = `UPDATE ${DB_SCHEMA}.users SET ${updates.join(', ')}, "updatedAt" = NOW() WHERE id = $${paramCount} RETURNING id, email, name, role, active, "createdAt"`;
    
    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Erro ao atualizar usuário:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Criar usuário
app.post('/api/auth/users', authenticateToken, async (req, res) => {
  try {
    console.log('=== INÍCIO: Criar usuário ===');
    console.log('Headers recebidos:', {
      'content-type': req.headers['content-type'],
      'authorization': req.headers['authorization'] ? 'Token presente' : 'Token ausente'
    });
    console.log('Body recebido:', { 
      email: req.body?.email, 
      name: req.body?.name, 
      role: req.body?.role || 'user',
      hasPassword: !!req.body?.password
    });

    const { email, password, name, role } = req.body;

    if (!email || !password || !name) {
      console.log('✗ Validação falhou: campos obrigatórios faltando');
      return res.status(400).json({ error: 'Email, senha e nome são obrigatórios' });
    }

    if (!pool) {
      console.log('✗ Pool de conexão não disponível');
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    // Verificar se usuário já existe (com timeout)
    console.log('Verificando se usuário já existe...');
    const startCheck = Date.now();
    let existingUser;
    try {
      existingUser = await Promise.race([
        pool.query(`SELECT id FROM ${DB_SCHEMA}.users WHERE email = $1`, [email]),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Timeout: Verificação de email demorou mais de 20 segundos')), 20000)
        )
      ]);
      console.log(`Verificação de email concluída em ${Date.now() - startCheck}ms`);
    } catch (checkError) {
      console.error('✗ Erro ao verificar email:', checkError.message);
      return res.status(500).json({ 
        error: 'Erro ao verificar email existente', 
        details: checkError.message 
      });
    }
    
    if (existingUser.rows.length > 0) {
      console.log('✗ Email já cadastrado:', email);
      return res.status(400).json({ error: 'Email já cadastrado' });
    }

    // Hash da senha (com timeout)
    // Usando rounds=10 para segurança (pode demorar 1-2 segundos)
    console.log('Gerando hash da senha...');
    const startHash = Date.now();
    let hashedPassword;
    try {
      hashedPassword = await Promise.race([
        bcrypt.hash(password, 10),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Timeout: Hash da senha demorou mais de 15 segundos')), 15000)
        )
      ]);
      console.log(`Hash da senha concluído em ${Date.now() - startHash}ms`);
    } catch (hashError) {
      console.error('✗ Erro ao gerar hash:', hashError.message);
      return res.status(500).json({ 
        error: 'Erro ao processar senha', 
        details: hashError.message 
      });
    }

    // Criar usuário (com timeout)
    console.log('Inserindo usuário no banco...');
    const startInsert = Date.now();
    let result;
    try {
      result = await Promise.race([
        pool.query(
          `INSERT INTO ${DB_SCHEMA}.users (email, password, name, role, active) VALUES ($1, $2, $3, $4, $5) RETURNING id, email, name, role, active, "createdAt"`,
          [email, hashedPassword, name, role || 'user', true]
        ),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Timeout: Inserção no banco demorou mais de 20 segundos')), 20000)
        )
      ]);
      console.log(`Inserção no banco concluída em ${Date.now() - startInsert}ms`);
    } catch (insertError) {
      console.error('✗ Erro ao inserir usuário:', insertError.message);
      return res.status(500).json({ 
        error: 'Erro ao criar usuário no banco de dados', 
        details: insertError.message 
      });
    }

    console.log('✓ Usuário criado com sucesso:', result.rows[0].email);
    console.log('=== FIM: Criar usuário (SUCESSO) ===');
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('✗ Erro ao criar usuário:', error);
    console.error('Detalhes do erro:', error.message);
    console.error('Stack:', error.stack);
    console.error('=== FIM: Criar usuário (ERRO) ===');
    res.status(500).json({ error: 'Erro interno do servidor', details: error.message });
  }
});

// Listar empresas
app.get('/api/companies', authenticateToken, async (req, res) => {
  const requestId = Date.now();
  try {
    console.log(`[${requestId}] === INÍCIO: Listar empresas ===`);
    
    if (!pool) {
      console.log(`[${requestId}] ✗ Pool de conexão não disponível`);
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    console.log(`[${requestId}] Pool total: ${pool.totalCount || 'N/A'}, idle: ${pool.idleCount || 'N/A'}, waiting: ${pool.waitingCount || 'N/A'}`);
    console.log(`[${requestId}] Executando query para listar empresas...`);
    const startQuery = Date.now();
    
    let result;
    try {
      // Query otimizada: SELECT apenas campos necessários
      // NOTA: Para melhor performance, considere criar índice: CREATE INDEX idx_companies_nome ON companies("nomeEmpresa");
      result = await Promise.race([
        pool.query(
          `SELECT id, cnpj, "nomeEmpresa", "regimeTributario", endereco, "cnaePrincipal", "cnaePrincipalDescricao", "atividadePrincipal", "createdAt", "updatedAt" FROM ${DB_SCHEMA}.companies ORDER BY "nomeEmpresa"`
        ),
        new Promise((_, reject) => 
          setTimeout(() => {
            console.error(`[${requestId}] ⏱️ Timeout: Query demorou mais de 20 segundos`);
            reject(new Error('Timeout: Query demorou mais de 20 segundos'));
          }, 20000)
        )
      ]);
      const queryDuration = Date.now() - startQuery;
      console.log(`[${requestId}] ✓ Query concluída em ${queryDuration}ms`);
    } catch (queryError) {
      const queryDuration = Date.now() - startQuery;
      console.error(`[${requestId}] ✗ Erro na query após ${queryDuration}ms:`, queryError.message);
      return res.status(500).json({ 
        error: 'Erro ao buscar empresas no banco de dados', 
        details: queryError.message 
      });
    }

    console.log(`[${requestId}] ✓ Empresas encontradas: ${result.rows.length}`);
    console.log(`[${requestId}] === FIM: Listar empresas (SUCESSO) ===`);
    res.json(result.rows);
  } catch (error) {
    console.error(`[${requestId}] ✗ Erro ao listar empresas:`, error);
    console.error(`[${requestId}] Detalhes do erro:`, error.message);
    console.error(`[${requestId}] Stack:`, error.stack);
    console.error(`[${requestId}] === FIM: Listar empresas (ERRO) ===`);
    res.status(500).json({ error: 'Erro interno do servidor', details: error.message });
  }
});

// Obter empresa por ID
app.get('/api/companies/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    if (!pool) {
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    const result = await pool.query(
      `SELECT * FROM ${DB_SCHEMA}.companies WHERE id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Empresa não encontrada' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Erro ao obter empresa:', error);
    console.error('Detalhes do erro:', error.message);
    console.error('Stack:', error.stack);
    res.status(500).json({ error: 'Erro interno do servidor', details: error.message });
  }
});

// Criar/Atualizar empresa
app.post('/api/companies', authenticateToken, async (req, res) => {
  const requestId = Date.now();
  try {
    console.log(`[${requestId}] === INÍCIO: Criar/Atualizar empresa ===`);
    const companyData = req.body;

    if (!pool) {
      console.log(`[${requestId}] ✗ Pool de conexão não disponível`);
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    // Validar campos obrigatórios
    if (!companyData.cnpj) {
      return res.status(400).json({ error: 'CNPJ é obrigatório' });
    }
    if (!companyData.nomeEmpresa) {
      return res.status(400).json({ error: 'Nome da empresa é obrigatório' });
    }

    // Limpar CNPJ (remover formatação, manter apenas números)
    const cnpjLimpo = companyData.cnpj.replace(/\D/g, '');
    
    // Validar formato do CNPJ (deve ter 14 dígitos)
    if (cnpjLimpo.length !== 14) {
      return res.status(400).json({ error: 'CNPJ inválido. Deve conter 14 dígitos.' });
    }

    // Preparar dados para inserção/atualização
    // Converter objetos/arrays para JSONB
    // Garantir que endereco seja um objeto válido mesmo se alguns campos estiverem vazios
    // Sempre criar um objeto endereco mínimo para evitar problemas com NULL
    const enderecoLimpo = {
      municipio: (companyData.endereco?.municipio || '').trim(),
      estado: (companyData.endereco?.estado || '').trim(),
      ...(companyData.endereco?.logradouro && { logradouro: companyData.endereco.logradouro.trim() }),
      ...(companyData.endereco?.numero && { numero: companyData.endereco.numero.trim() }),
      ...(companyData.endereco?.complemento && { complemento: companyData.endereco.complemento.trim() }),
      ...(companyData.endereco?.bairro && { bairro: companyData.endereco.bairro.trim() }),
      ...(companyData.endereco?.cep && { cep: companyData.endereco.cep.trim() }),
    };
    const enderecoJson = JSON.stringify(enderecoLimpo);
    
    // Converter array de CNAEs secundários para JSONB
    let cnaeSecundariosJson = null;
    if (companyData.cnaeSecundarios && Array.isArray(companyData.cnaeSecundarios) && companyData.cnaeSecundarios.length > 0) {
      cnaeSecundariosJson = JSON.stringify(companyData.cnaeSecundarios);
    }

    // Verificar se empresa já existe (por CNPJ) com timeout
    console.log(`[${requestId}] Verificando se empresa já existe (CNPJ: ${cnpjLimpo})...`);
    const startCheck = Date.now();
    let existing;
    try {
      existing = await Promise.race([
        pool.query(`SELECT id FROM ${DB_SCHEMA}.companies WHERE cnpj = $1`, [cnpjLimpo]),
        new Promise((_, reject) => 
          setTimeout(() => {
            console.error(`[${requestId}] ⏱️ Timeout: Verificação de empresa existente demorou mais de 10 segundos`);
            reject(new Error('Timeout: Verificação de empresa existente demorou mais de 10 segundos'));
          }, 10000)
        )
      ]);
      const checkDuration = Date.now() - startCheck;
      console.log(`[${requestId}] ✓ Verificação concluída em ${checkDuration}ms`);
    } catch (checkError) {
      const checkDuration = Date.now() - startCheck;
      console.error(`[${requestId}] ✗ Erro na verificação após ${checkDuration}ms:`, checkError.message);
      return res.status(500).json({ 
        error: 'Erro ao verificar empresa existente no banco de dados', 
        details: checkError.message 
      });
    }
    if (existing.rows.length > 0) {
      // Atualizar empresa existente
      const updateFields = [];
      const updateValues = [];
      let paramIndex = 1;

      // Mapear campos com nomes corretos (com aspas quando necessário)
      if (companyData.nomeEmpresa !== undefined) {
        updateFields.push(`"nomeEmpresa" = $${paramIndex++}`);
        updateValues.push(companyData.nomeEmpresa);
      }
      if (companyData.regimeTributario !== undefined) {
        updateFields.push(`"regimeTributario" = $${paramIndex++}`);
        updateValues.push(companyData.regimeTributario);
      }
      if (companyData.cnaePrincipal !== undefined) {
        updateFields.push(`"cnaePrincipal" = $${paramIndex++}`);
        updateValues.push(companyData.cnaePrincipal);
      }
      if (companyData.cnaePrincipalDescricao !== undefined) {
        updateFields.push(`"cnaePrincipalDescricao" = $${paramIndex++}`);
        updateValues.push(companyData.cnaePrincipalDescricao);
      }
      // Sempre atualizar endereco (sempre temos um objeto válido)
      updateFields.push(`endereco = $${paramIndex++}::jsonb`);
      updateValues.push(enderecoJson);
      if (cnaeSecundariosJson !== null) {
        updateFields.push(`"cnaeSecundarios" = $${paramIndex++}::jsonb`);
        updateValues.push(cnaeSecundariosJson);
      }
      if (companyData.atividadePrincipal !== undefined) {
        updateFields.push(`"atividadePrincipal" = $${paramIndex++}`);
        updateValues.push(companyData.atividadePrincipal);
      }

      // Sempre atualizar updatedAt
      updateFields.push(`"updatedAt" = NOW()`);
      
      // Adicionar ID como primeiro parâmetro
      updateValues.unshift(existing.rows[0].id);
      
      console.log(`[${requestId}] Atualizando empresa existente (ID: ${existing.rows[0].id})...`);
      const startUpdate = Date.now();
      let result;
      try {
        result = await Promise.race([
          pool.query(
            `UPDATE ${DB_SCHEMA}.companies SET ${updateFields.join(', ')} WHERE id = $1 RETURNING *`,
            updateValues
          ),
          new Promise((_, reject) => 
            setTimeout(() => {
              console.error(`[${requestId}] ⏱️ Timeout: Update demorou mais de 15 segundos`);
              reject(new Error('Timeout: Update demorou mais de 15 segundos'));
            }, 15000)
          )
        ]);
        const updateDuration = Date.now() - startUpdate;
        console.log(`[${requestId}] ✓ Empresa atualizada em ${updateDuration}ms`);
        console.log(`[${requestId}] === FIM: Atualizar empresa (SUCESSO) ===`);
        return res.json(result.rows[0]);
      } catch (updateError) {
        const updateDuration = Date.now() - startUpdate;
        console.error(`[${requestId}] ✗ Erro no update após ${updateDuration}ms:`, updateError.message);
        return res.status(500).json({ 
          error: 'Erro ao atualizar empresa no banco de dados', 
          details: updateError.message 
        });
      }
    }

    // Criar nova empresa
    console.log(`[${requestId}] Criando nova empresa...`);
    // Gerar ID se não fornecido
    const companyId = companyData.id || `company-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    const insertFields = [
      'id',
      'cnpj',
      '"nomeEmpresa"',
      '"regimeTributario"',
      '"cnaePrincipal"',
      '"cnaePrincipalDescricao"',
      'endereco',
      '"cnaeSecundarios"',
      '"atividadePrincipal"',
      '"createdAt"',
      '"updatedAt"'
    ];

    const insertValues = [
      companyId,
      cnpjLimpo, // Usar CNPJ limpo (apenas números)
      companyData.nomeEmpresa,
      companyData.regimeTributario || null,
      companyData.cnaePrincipal || null,
      companyData.cnaePrincipalDescricao || null,
      enderecoJson,
      cnaeSecundariosJson,
      companyData.atividadePrincipal || null,
      companyData.createdAt ? new Date(companyData.createdAt) : new Date(),
      new Date()
    ];

    const placeholders = insertValues.map((_, i) => {
      const index = i + 1;
      // Campos JSONB precisam de cast explícito
      // endereco (índice 6) sempre tem valor, cnaeSecundarios (índice 7) pode ser NULL
      if (i === 6) { // endereco - sempre tem valor
        return `$${index}::jsonb`;
      } else if (i === 7) { // cnaeSecundarios - pode ser NULL
        return insertValues[i] !== null ? `$${index}::jsonb` : `$${index}`;
      }
      return `$${index}`;
    }).join(', ');

    const startInsert = Date.now();
    let result;
    try {
      result = await Promise.race([
        pool.query(
          `INSERT INTO ${DB_SCHEMA}.companies (${insertFields.join(', ')}) VALUES (${placeholders}) RETURNING *`,
          insertValues
        ),
        new Promise((_, reject) => 
          setTimeout(() => {
            console.error(`[${requestId}] ⏱️ Timeout: Insert demorou mais de 15 segundos`);
            reject(new Error('Timeout: Insert demorou mais de 15 segundos'));
          }, 15000)
        )
      ]);
      const insertDuration = Date.now() - startInsert;
      console.log(`[${requestId}] ✓ Empresa criada em ${insertDuration}ms`);
      console.log(`[${requestId}] === FIM: Criar empresa (SUCESSO) ===`);
      res.status(201).json(result.rows[0]);
    } catch (insertError) {
      const insertDuration = Date.now() - startInsert;
      console.error(`[${requestId}] ✗ Erro no insert após ${insertDuration}ms:`, insertError.message);
      return res.status(500).json({ 
        error: 'Erro ao criar empresa no banco de dados', 
        details: insertError.message 
      });
    }
  } catch (error) {
    console.error(`[${requestId}] ✗ Erro ao criar/atualizar empresa:`, error);
    console.error(`[${requestId}] Detalhes do erro:`, error.message);
    console.error(`[${requestId}] Stack:`, error.stack);
    console.error(`[${requestId}] Dados recebidos:`, JSON.stringify(req.body, null, 2));
    console.error(`[${requestId}] === FIM: Criar/Atualizar empresa (ERRO) ===`);
    res.status(500).json({ error: 'Erro interno do servidor', details: error.message });
  }
});

// Atualizar empresa
app.put('/api/companies/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const companyData = req.body;

    if (!pool) {
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    const updateFields = Object.keys(companyData)
      .map((key, index) => `"${key}" = $${index + 2}`)
      .join(', ');
    
    const values = [id, ...Object.values(companyData)];

    const result = await pool.query(
      `UPDATE ${DB_SCHEMA}.companies SET ${updateFields}, "updatedAt" = NOW() WHERE id = $1 RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Empresa não encontrada' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Erro ao atualizar empresa:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Listar produtos
app.get('/api/products', authenticateToken, async (req, res) => {
  try {
    const { companyId } = req.query;

    if (!pool) {
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    let query = `SELECT * FROM ${DB_SCHEMA}.products`;
    const params = [];

    if (companyId) {
      query += ' WHERE "companyId" = $1';
      params.push(companyId);
    }

    query += ' ORDER BY nome';

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Erro ao listar produtos:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Validar todos os produtos
app.post('/api/products/validate-all', authenticateToken, async (req, res) => {
  try {
    const { companyId } = req.body;

    if (!pool) {
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    // Retornar job ID simulado
    const jobId = `job_${Date.now()}`;
    
    res.json({ jobId, status: 'processing' });
  } catch (error) {
    console.error('Erro ao validar produtos:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Status da validação
app.get('/api/products/validate-all/status/:jobId', authenticateToken, (req, res) => {
  res.json({ status: 'completed', progress: 100 });
});

// Salvar preferências de descrição reduzida
app.post('/api/products/save-preferences-and-apply', authenticateToken, async (req, res) => {
  try {
    // Implementar lógica de salvar preferências
    res.json({ success: true, message: 'Preferências salvas' });
  } catch (error) {
    console.error('Erro ao salvar preferências:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Listar fornecedores
app.get('/api/suppliers', authenticateToken, async (req, res) => {
  try {
    const { companyId } = req.query;

    if (!pool) {
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    let query = `SELECT * FROM ${DB_SCHEMA}.suppliers`;
    const params = [];

    if (companyId) {
      query += ' WHERE "companyId" = $1';
      params.push(companyId);
    }

    query += ' ORDER BY "razao_social"';

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Erro ao listar fornecedores:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Consultar Simples Nacional (lote)
app.post('/api/suppliers/consultar-simples-nacional-lote', authenticateToken, async (req, res) => {
  try {
    const jobId = `job_${Date.now()}`;
    res.json({ jobId, status: 'processing' });
  } catch (error) {
    console.error('Erro ao consultar Simples Nacional:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Status da consulta Simples Nacional
app.get('/api/suppliers/consultar-simples-nacional-lote/status/:jobId', authenticateToken, (req, res) => {
  res.json({ status: 'completed', progress: 100 });
});

// Consultar CNAE (lote)
app.post('/api/suppliers/consultar-cnae-lote', authenticateToken, async (req, res) => {
  try {
    const jobId = `job_${Date.now()}`;
    res.json({ jobId, status: 'processing' });
  } catch (error) {
    console.error('Erro ao consultar CNAE:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Status da consulta CNAE
app.get('/api/suppliers/consultar-cnae-lote/status/:jobId', authenticateToken, (req, res) => {
  res.json({ status: 'completed', progress: 100 });
});

// Importar fornecedores do SPED
app.post('/api/sped/import-suppliers', authenticateToken, async (req, res) => {
  try {
    // Implementar lógica de importação
    res.json({ success: true, message: 'Fornecedores importados' });
  } catch (error) {
    console.error('Erro ao importar fornecedores:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Importar produtos do SPED
app.post('/api/sped/import-products', authenticateToken, async (req, res) => {
  try {
    // Implementar lógica de importação
    res.json({ success: true, message: 'Produtos importados' });
  } catch (error) {
    console.error('Erro ao importar produtos:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// ==================== ROTAS DE MONITORAMENTO ====================

// Estatísticas do banco
app.get('/api/monitor/stats', authenticateToken, async (req, res) => {
  const requestId = Date.now();
  const startQuery = Date.now();
  try {
    if (!pool) {
      return res.status(503).json({ 
        error: 'Banco de dados não configurado',
        total_companies: 0,
        total_products: 0,
        total_suppliers: 0,
        total_users: 0,
        host: process.env.DB_HOST || 'N/A',
        connected: false
      });
    }

    // Timeout de 30 segundos para queries de estatísticas
    const statsQuery = pool.query(`
      SELECT 
        (SELECT COUNT(*) FROM ${DB_SCHEMA}.companies) as total_companies,
        (SELECT COUNT(*) FROM ${DB_SCHEMA}.products) as total_products,
        (SELECT COUNT(*) FROM ${DB_SCHEMA}.suppliers) as total_suppliers,
        (SELECT COUNT(*) FROM ${DB_SCHEMA}.users) as total_users,
        current_database() as database_name,
        inet_server_addr() as server_address,
        version() as pg_version
    `);

    const stats = await Promise.race([
      statsQuery,
      new Promise((_, reject) => 
        setTimeout(() => {
          console.error(`[${requestId}] ⏱️ Timeout: Query de estatísticas demorou mais de 30 segundos`);
          reject(new Error('Timeout: Query de estatísticas demorou mais de 30 segundos'));
        }, 30000)
      )
    ]);

    const queryDuration = Date.now() - startQuery;
    console.log(`[${requestId}] ✓ Query de estatísticas concluída em ${queryDuration}ms`);

    const result = stats.rows[0];
    res.json({
      total_companies: parseInt(result.total_companies) || 0,
      total_products: parseInt(result.total_products) || 0,
      total_suppliers: parseInt(result.total_suppliers) || 0,
      total_users: parseInt(result.total_users) || 0,
      host: process.env.DB_HOST || 'N/A',
      database: result.database_name || 'N/A',
      server_address: result.server_address || 'N/A',
      pg_version: result.pg_version?.split(',')[0] || 'N/A',
      connected: true,
      type: 'RDS PostgreSQL'
    });
  } catch (error) {
    const queryDuration = Date.now() - startQuery;
    console.error(`[${requestId}] ✗ Erro ao obter estatísticas após ${queryDuration}ms:`, error);
    res.status(500).json({ 
      error: 'Erro interno do servidor',
      details: error.message,
      total_companies: 0,
      total_products: 0,
      total_suppliers: 0,
      total_users: 0,
      host: process.env.DB_HOST || 'N/A',
      connected: false
    });
  }
});

// Listar empresas para monitoramento
app.get('/api/monitor/companies', authenticateToken, async (req, res) => {
  const requestId = Date.now();
  const startQuery = Date.now();
  try {
    if (!pool) {
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }
    const result = await Promise.race([
      pool.query(
        `SELECT id, cnpj, "nomeEmpresa", "regimeTributario" FROM ${DB_SCHEMA}.companies ORDER BY "nomeEmpresa"`
      ),
      new Promise((_, reject) => 
        setTimeout(() => {
          console.error(`[${requestId}] ⏱️ Timeout: Query de monitoramento demorou mais de 30 segundos`);
          reject(new Error('Timeout: Query demorou mais de 30 segundos'));
        }, 30000)
      )
    ]);
    const queryDuration = Date.now() - startQuery;
    console.log(`[${requestId}] ✓ Query de monitoramento concluída em ${queryDuration}ms`);

    res.json(result.rows);
  } catch (error) {
    const queryDuration = Date.now() - startQuery;
    console.error(`[${requestId}] ✗ Erro ao listar empresas para monitoramento após ${queryDuration}ms:`, error);
    console.error(`[${requestId}] Detalhes do erro:`, error.message);
    console.error(`[${requestId}] Stack:`, error.stack);
    res.status(500).json({ error: 'Erro interno do servidor', details: error.message });
  }
});

// Estrutura do banco (schema) - Retorna TODOS os schemas, tabelas e colunas
app.get('/api/monitor/schema', authenticateToken, async (req, res) => {
  const requestId = Date.now();
  const startQuery = Date.now();
  try {
    if (!pool) {
      return res.status(503).json({ 
        error: 'Banco de dados não configurado',
        schemas: {},
        host: process.env.DB_HOST || 'N/A',
        connected: false
      });
    }

    console.log(`[${requestId}] Iniciando consulta de schema do banco de dados...`);
    
    // Primeiro, encontrar o schema PROJETOBEF (case-insensitive, como nos scripts Python)
    const schemaSearchResult = await pool.query(`
      SELECT schema_name
      FROM information_schema.schemata 
      WHERE LOWER(schema_name) = LOWER($1)
    `, [DB_SCHEMA]);

    let actualSchemaName = DB_SCHEMA;
    if (schemaSearchResult.rows.length === 0) {
      console.warn(`[${requestId}] ⚠ Schema ${DB_SCHEMA} não encontrado. Buscando todos os schemas...`);
      // Se não encontrar, buscar todos os schemas não-sistema
      const allSchemasResult = await pool.query(`
        SELECT schema_name
        FROM information_schema.schemata
        WHERE schema_name NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
          AND schema_name NOT LIKE 'pg_temp_%'
          AND schema_name NOT LIKE 'pg_toast_temp_%'
        ORDER BY schema_name
      `);
      if (allSchemasResult.rows.length > 0) {
        actualSchemaName = allSchemasResult.rows[0].schema_name;
        console.log(`[${requestId}] Usando schema encontrado: ${actualSchemaName}`);
      }
    } else {
      actualSchemaName = schemaSearchResult.rows[0].schema_name;
      console.log(`[${requestId}] Schema encontrado: ${actualSchemaName}`);
    }

    // Obter informações do banco, focando no schema encontrado
    // Timeout de 60 segundos para queries de schema (podem ser lentas no RDS free tier)
    const schemaQueries = Promise.all([
      // Listar o schema encontrado
      pool.query(`
        SELECT schema_name
        FROM information_schema.schemata
        WHERE schema_name = $1
        ORDER BY schema_name
      `, [actualSchemaName]),
      // Colunas das tabelas do schema encontrado
      pool.query(`
        SELECT 
          table_schema,
          table_name,
          column_name,
          data_type,
          udt_name,
          is_nullable,
          column_default,
          character_maximum_length,
          numeric_precision,
          numeric_scale,
          ordinal_position
        FROM information_schema.columns
        WHERE table_schema = $1
        ORDER BY table_schema, table_name, ordinal_position
      `, [actualSchemaName]),
      // Chaves primárias e estrangeiras do schema encontrado
      pool.query(`
        SELECT 
          tc.table_schema,
          tc.table_name,
          tc.constraint_name,
          tc.constraint_type,
          kcu.column_name,
          ccu.table_schema AS foreign_table_schema,
          ccu.table_name AS foreign_table_name,
          ccu.column_name AS foreign_column_name
        FROM information_schema.table_constraints AS tc
        JOIN information_schema.key_column_usage AS kcu
          ON tc.constraint_name = kcu.constraint_name
          AND tc.table_schema = kcu.table_schema
        LEFT JOIN information_schema.constraint_column_usage AS ccu
          ON tc.constraint_name = ccu.constraint_name
          AND tc.table_schema = ccu.table_schema
        WHERE tc.table_schema = $1
          AND tc.constraint_type IN ('PRIMARY KEY', 'FOREIGN KEY')
        ORDER BY tc.table_schema, tc.table_name, tc.constraint_name, kcu.ordinal_position
      `, [actualSchemaName]),
      // Índices do schema encontrado
      pool.query(`
        SELECT
          ns.nspname AS table_schema,
          tab.relname AS table_name,
          idx.relname AS index_name,
          pg_get_indexdef(i.indexrelid) AS index_def
        FROM pg_index i
        JOIN pg_class idx ON idx.oid = i.indexrelid
        JOIN pg_class tab ON tab.oid = i.indrelid
        JOIN pg_namespace ns ON ns.oid = tab.relnamespace
        WHERE ns.nspname = $1
        ORDER BY ns.nspname, tab.relname, idx.relname
      `, [actualSchemaName]),
      // Listar tabelas do schema (como nos scripts Python)
      pool.query(`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = $1
        AND table_type = 'BASE TABLE'
        ORDER BY table_name
      `, [actualSchemaName]),
      // Informações gerais do banco
      pool.query(`
        SELECT 
          current_database() as database_name,
          inet_server_addr() as server_address,
          version() as pg_version
      `)
    ]);

    // Timeout de 60 segundos (aumentado de 45s)
    const schemaTimeout = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Timeout: Query de schema demorou mais de 60 segundos')), 60000);
    });

    // Executar queries com timeout
    let schemasResult, columnsResult, constraintsResult, indexesResult, tablesResult, dbInfo;
    try {
      [schemasResult, columnsResult, constraintsResult, indexesResult, tablesResult, dbInfo] = await Promise.race([
        schemaQueries,
        schemaTimeout
      ]);
      const queryDuration = Date.now() - startQuery;
      console.log(`[${requestId}] ✓ Queries de schema concluídas em ${queryDuration}ms`);
      console.log(`[${requestId}] Tabelas encontradas: ${tablesResult.rows.length}`);
    } catch (error) {
      const queryDuration = Date.now() - startQuery;
      console.error(`[${requestId}] ✗ Erro ou timeout ao obter schema após ${queryDuration}ms:`, error);
      // Retornar resposta parcial em caso de timeout
      if (error.message && error.message.includes('Timeout')) {
        console.error(`[${requestId}] ⏱️ Timeout ao obter schema após 60 segundos`);
        return res.status(504).json({
          error: 'Timeout ao obter estrutura do banco. O banco pode estar muito lento.',
          details: error.message,
          schemas: {},
          host: process.env.DB_HOST || 'N/A',
          connected: true,
          type: 'RDS PostgreSQL',
          timeout: true
        });
      }
      throw error;
    }

    // Montar estrutura detalhada por schema -> tabela -> colunas
    const schemas = {};

    // Se não encontrou tabelas, retornar estrutura vazia mas informativa
    if (tablesResult.rows.length === 0) {
      console.warn(`[${requestId}] ⚠ Nenhuma tabela encontrada no schema ${actualSchemaName}`);
      // Ainda assim, inicializar o schema para mostrar que ele existe
      if (schemasResult.rows.length > 0) {
        schemas[schemasResult.rows[0].schema_name] = {
          name: schemasResult.rows[0].schema_name,
          tables: {}
        };
      }
    } else {
      // Inicializar schemas
      schemasResult.rows.forEach(row => {
        if (!schemas[row.schema_name]) {
          schemas[row.schema_name] = {
            name: row.schema_name,
            tables: {}
          };
        }
      });
    }

    // Inicializar tabelas com colunas
    columnsResult.rows.forEach(row => {
      if (!schemas[row.table_schema]) {
        schemas[row.table_schema] = {
          name: row.table_schema,
          tables: {}
        };
      }

      const schema = schemas[row.table_schema];
      
      if (!schema.tables[row.table_name]) {
        schema.tables[row.table_name] = {
          name: row.table_name,
          type: 'table',
          columns: [],
          indexes: [],
          primaryKeys: [],
          foreignKeys: {}
        };
      }

      const table = schema.tables[row.table_name];

      table.columns.push({
        name: row.column_name,
        type: row.data_type,
        dataType: row.data_type,
        udtName: row.udt_name,
        maxLength: row.character_maximum_length,
        numericPrecision: row.numeric_precision,
        numericScale: row.numeric_scale,
        size: row.character_maximum_length || row.numeric_precision || null,
        nullable: row.is_nullable === 'YES',
        default: row.column_default,
        isPrimaryKey: false,
        foreignKey: null
      });
    });

    // Aplicar chaves primárias e estrangeiras
    constraintsResult.rows.forEach(row => {
      const schema = schemas[row.table_schema];
      if (!schema) return;

      const table = schema.tables[row.table_name];
      if (!table) return;

      const column = table.columns.find(col => col.name === row.column_name);

      if (row.constraint_type === 'PRIMARY KEY') {
        if (!table.primaryKeys.includes(row.column_name)) {
          table.primaryKeys.push(row.column_name);
        }
        if (column) {
          column.isPrimaryKey = true;
        }
      }

      if (row.constraint_type === 'FOREIGN KEY' && row.foreign_table_name && row.foreign_column_name) {
        if (!table.foreignKeys[row.column_name]) {
          table.foreignKeys[row.column_name] = {
            schema: row.foreign_table_schema || row.table_schema,
            table: row.foreign_table_name,
            column: row.foreign_column_name,
            constraint: row.constraint_name
          };
        }

        if (column) {
          column.foreignKey = {
            schema: row.foreign_table_schema || row.table_schema,
            table: row.foreign_table_name,
            column: row.foreign_column_name,
            constraint: row.constraint_name
          };
        }
      }
    });

    // Adicionar índices
    indexesResult.rows.forEach(row => {
      const schema = schemas[row.table_schema];
      if (!schema) return;

      const table = schema.tables[row.table_name];
      if (!table) return;

      table.indexes.push({
        name: row.index_name,
        definition: row.index_def
      });
    });

    // Converter estrutura para formato compatível com frontend (manter compatibilidade)
    const schemaFlat = {};
    Object.keys(schemas).forEach(schemaName => {
      const schema = schemas[schemaName];
      Object.keys(schema.tables).forEach(tableName => {
        const fullTableName = `${schemaName}.${tableName}`;
        schemaFlat[fullTableName] = schema.tables[tableName];
      });
    });

    res.json({
      schemas: schemas, // Nova estrutura hierárquica por schema
      schema: schemaFlat, // Estrutura plana para compatibilidade com frontend antigo
      database: dbInfo.rows[0].database_name,
      host: process.env.DB_HOST,
      server_address: dbInfo.rows[0].server_address,
      pg_version: dbInfo.rows[0].pg_version.split(',')[0],
      connected: true,
      type: 'RDS PostgreSQL'
    });
  } catch (error) {
    const queryDuration = Date.now() - startQuery;
    console.error(`[${requestId}] ✗ Erro ao obter schema após ${queryDuration}ms:`, error);
    console.error(`[${requestId}] Detalhes do erro:`, error.message);
    res.status(500).json({ 
      error: 'Erro interno do servidor',
      details: error.message,
      schemas: {},
      schema: {},
      host: process.env.DB_HOST || 'N/A',
      connected: false
    });
  }
});

// Rota de diagnóstico - Lista schemas e tabelas existentes
app.get('/api/monitor/diagnostic', authenticateToken, async (req, res) => {
  const requestId = Date.now();
  const startQuery = Date.now();
  try {
    if (!pool) {
      return res.status(503).json({ error: 'Banco de dados não configurado' });
    }

    console.log(`[${requestId}] Iniciando diagnóstico do banco de dados...`);

    // Listar todos os schemas (exceto system schemas)
    const schemasQuery = await pool.query(`
      SELECT schema_name
      FROM information_schema.schemata
      WHERE schema_name NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
        AND schema_name NOT LIKE 'pg_temp_%'
        AND schema_name NOT LIKE 'pg_toast_temp_%'
      ORDER BY schema_name
    `);

    // Listar todas as tabelas de todos os schemas
    const tablesQuery = await pool.query(`
      SELECT table_schema, table_name, table_type
      FROM information_schema.tables
      WHERE table_schema NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
        AND table_schema NOT LIKE 'pg_temp_%'
        AND table_schema NOT LIKE 'pg_toast_temp_%'
      ORDER BY table_schema, table_name
    `);

    // Verificar especificamente o schema PROJETOBEF (case-insensitive)
    const projetobefQuery = await pool.query(`
      SELECT schema_name
      FROM information_schema.schemata 
      WHERE LOWER(schema_name) = 'projetobef'
    `);

    // Listar tabelas do schema PROJETOBEF (se existir)
    let projetobefTables = [];
    if (projetobefQuery.rows.length > 0) {
      const schemaName = projetobefQuery.rows[0].schema_name;
      const tablesInProjetobef = await pool.query(`
        SELECT table_name, table_type
        FROM information_schema.tables
        WHERE table_schema = $1
        AND table_type = 'BASE TABLE'
        ORDER BY table_name
      `, [schemaName]);
      projetobefTables = tablesInProjetobef.rows;
    }

    const queryDuration = Date.now() - startQuery;
    console.log(`[${requestId}] ✓ Diagnóstico concluído em ${queryDuration}ms`);

    res.json({
      schemas: schemasQuery.rows.map(r => r.schema_name),
      allTables: tablesQuery.rows,
      projetobefSchema: projetobefQuery.rows.length > 0 ? projetobefQuery.rows[0].schema_name : null,
      projetobefTables: projetobefTables,
      totalSchemas: schemasQuery.rows.length,
      totalTables: tablesQuery.rows.length,
      totalProjetobefTables: projetobefTables.length
    });
  } catch (error) {
    const queryDuration = Date.now() - startQuery;
    console.error(`[${requestId}] ✗ Erro no diagnóstico após ${queryDuration}ms:`, error);
    res.status(500).json({ 
      error: 'Erro interno do servidor',
      details: error.message
    });
  }
});

// Configurações de API
app.get('/api/monitor/api-configurations', authenticateToken, async (req, res) => {
  try {
    res.json([]);
  } catch (error) {
    console.error('Erro ao obter configurações:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// ==================== INICIAR SERVIDOR ====================

const PORT = process.env.PORT || 3001;

app.listen(PORT, async () => {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`  SERVIDOR BACKEND - RTC BUFON & FRASSON`);
  console.log(`  Rodando na porta ${PORT}`);
  console.log(`  Health check: http://localhost:${PORT}/api/health`);
  console.log(`${'='.repeat(60)}\n`);
  
  // Aguardar um pouco e testar conexão novamente
  setTimeout(async () => {
    if (pool) {
      try {
        const test = await pool.query('SELECT current_database(), inet_server_addr()');
        console.log(`✓ Conectado ao banco: ${test.rows[0].current_database}`);
        console.log(`✓ Endpoint AWS: ${process.env.DB_HOST}`);
      } catch (error) {
        console.error(`✗ Erro na conexão: ${error.message}`);
      }
    }
  }, 1000);
});

// Tratamento de erros não capturados
process.on('unhandledRejection', (error) => {
  console.error('Erro não tratado:', error);
});

process.on('uncaughtException', (error) => {
  console.error('Exceção não capturada:', error);
  process.exit(1);
});

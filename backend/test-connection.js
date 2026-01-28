/**
 * Script de teste de conexão com o banco de dados RDS PostgreSQL
 */

import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

async function testConnection() {
  console.log('\n' + '='.repeat(60));
  console.log('  TESTE DE CONEXÃO - RDS PostgreSQL');
  console.log('='.repeat(60) + '\n');

  console.log('Configurações:');
  console.log(`  Host: ${process.env.DB_HOST || 'NÃO CONFIGURADO'}`);
  console.log(`  Port: ${process.env.DB_PORT || '5432'}`);
  console.log(`  Database: ${process.env.DB_NAME || 'postgres'}`);
  console.log(`  User: ${process.env.DB_USER || 'NÃO CONFIGURADO'}`);
  console.log(`  Password: ${process.env.DB_PASSWORD ? '***' : 'NÃO CONFIGURADO'}\n`);

  if (!process.env.DB_HOST) {
    console.error('✗ ERRO: DB_HOST não configurado no .env');
    process.exit(1);
  }

  const config = {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME || 'postgres',
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ssl: process.env.DB_HOST?.includes('rds.amazonaws.com') ? { 
      rejectUnauthorized: false,
      require: true
    } : false,
    connectionTimeoutMillis: 30000,
  };

  const pool = new Pool(config);

  try {
    console.log('Tentando conectar...\n');
    
    const result = await Promise.race([
      pool.query(`
        SELECT 
          NOW() as current_time,
          version() as pg_version,
          current_database() as database_name,
          inet_server_addr() as server_address,
          current_user as current_user_name,
          (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public') as total_tables
      `),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Timeout: Conexão demorou mais de 30 segundos')), 30000)
      )
    ]);

    console.log('✓ CONEXÃO ESTABELECIDA COM SUCESSO!\n');
    console.log('Informações do Banco:');
    console.log(`  Database: ${result.rows[0].database_name}`);
    console.log(`  User: ${result.rows[0].current_user_name}`);
    console.log(`  Server Address: ${result.rows[0].server_address || 'N/A'}`);
    console.log(`  PostgreSQL: ${result.rows[0].pg_version.split(',')[0]}`);
    console.log(`  Timestamp: ${result.rows[0].current_time}`);
    console.log(`  Tabelas no schema public: ${result.rows[0].total_tables}\n`);

    // Verificar tabelas principais
    console.log('Verificando tabelas principais...\n');
    const tables = ['companies', 'products', 'suppliers', 'users'];
    
    for (const table of tables) {
      try {
        const countResult = await pool.query(`SELECT COUNT(*) as count FROM ${table}`);
        console.log(`  ✓ ${table}: ${countResult.rows[0].count} registros`);
      } catch (error) {
        if (error.message.includes('does not exist')) {
          console.log(`  ⚠ ${table}: tabela não existe`);
        } else {
          console.log(`  ✗ ${table}: erro - ${error.message}`);
        }
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('  ✓ TESTE CONCLUÍDO COM SUCESSO!');
    console.log('='.repeat(60) + '\n');

    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error('\n✗ ERRO AO CONECTAR:\n');
    console.error(`  Mensagem: ${error.message}`);
    
    if (error.message.includes('timeout') || error.message.includes('ECONNREFUSED')) {
      console.error('\n  Possíveis causas:');
      console.error('    1. O banco de dados AWS não está acessível da sua rede');
      console.error('    2. O Security Group do RDS não permite conexões do seu IP');
      console.error('    3. O endpoint do banco está incorreto');
      console.error('    4. Problemas de rede/firewall');
      console.error('\n  Soluções:');
      console.error('    1. Verifique o Security Group no console AWS');
      console.error('    2. Adicione seu IP público às regras de entrada (porta 5432)');
      console.error('    3. Verifique se o endpoint está correto');
    }
    
    if (error.message.includes('password authentication failed')) {
      console.error('\n  Erro de autenticação:');
      console.error('    Verifique se o usuário e senha estão corretos no .env');
    }

    if (error.message.includes('does not exist')) {
      console.error('\n  Erro:');
      console.error('    O banco de dados ou schema não existe');
    }

    await pool.end();
    process.exit(1);
  }
}

testConnection();

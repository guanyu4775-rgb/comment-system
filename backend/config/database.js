const mysql = require('mysql2/promise');
require('dotenv').config();

// 数据库连接池
let pool;

async function connectDB() {
    try {
        pool = mysql.createPool({
            host: process.env.DB_HOST || 'localhost',
            port: process.env.DB_PORT || 3306,
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'comment_system',
            waitForConnections: true,
            connectionLimit: 10,
            queueLimit: 0,
            charset: 'utf8mb4'
        });
        
        console.log('数据库连接成功');
        
        // 测试连接
        const connection = await pool.getConnection();
        connection.release();
        
        return pool;
    } catch (error) {
        console.error('数据库连接失败:', error);
        process.exit(1);
    }
}

// 执行查询
async function query(sql, params) {
    try {
        const [results] = await pool.execute(sql, params);
        return results;
    } catch (error) {
        console.error('数据库查询错误:', error);
        throw error;
    }
}

// 开启事务
async function beginTransaction() {
    const connection = await pool.getConnection();
    await connection.beginTransaction();
    return connection;
}

// 提交事务
async function commitTransaction(connection) {
    await connection.commit();
    connection.release();
}

// 回滚事务
async function rollbackTransaction(connection) {
    await connection.rollback();
    connection.release();
}

module.exports = {
    connectDB,
    query,
    beginTransaction,
    commitTransaction,
    rollbackTransaction,
    getPool: () => pool
};
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const { WebSocketServer } = require('ws');
const http = require('http');

// 导入路由
const commentRoutes = require('./api/comments');
const authRoutes = require('./api/auth');
const userRoutes = require('./api/users');

// 数据库连接
const { connectDB } = require('./config/database');

// 创建Express应用
const app = express();
const server = http.createServer(app);

// WebSocket服务器
const wss = new WebSocketServer({ server });

// 中间件
app.use(helmet()); // 安全头
app.use(cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true
}));
app.use(compression()); // 压缩
app.use(express.json()); // JSON解析
app.use(express.urlencoded({ extended: true }));

// 日志
if (process.env.NODE_ENV !== 'production') {
    app.use(morgan('dev'));
} else {
    app.use(morgan('combined'));
}

// 速率限制
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15分钟
    max: 100, // 每个IP最多100个请求
    message: '请求过于频繁，请稍后再试'
});
app.use('/api/', limiter);

// 数据库连接
connectDB();

// 路由
app.use('/api/comments', commentRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);

// 健康检查
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 错误处理中间件
app.use((err, req, res, next) => {
    console.error(err.stack);
    
    res.status(err.status || 500).json({
        success: false,
        message: process.env.NODE_ENV === 'production' 
            ? '服务器错误' 
            : err.message,
        ...(process.env.NODE_ENV !== 'production' && { stack: err.stack })
    });
});

// 404处理
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: '资源不存在'
    });
});

// WebSocket处理
const clients = new Map();

wss.on('connection', (ws, req) => {
    console.log('新的WebSocket连接');
    
    const clientId = Date.now().toString();
    clients.set(clientId, { ws, channels: new Set() });
    
    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            handleWebSocketMessage(clientId, data);
        } catch (error) {
            console.error('WebSocket消息解析错误:', error);
        }
    });
    
    ws.on('close', () => {
        console.log('WebSocket连接关闭');
        clients.delete(clientId);
    });
    
    ws.on('error', (error) => {
        console.error('WebSocket错误:', error);
    });
});

function handleWebSocketMessage(clientId, data) {
    const client = clients.get(clientId);
    if (!client) return;
    
    switch (data.type) {
        case 'auth':
            // 验证token
            // 这里需要实现JWT验证
            break;
            
        case 'subscribe':
            if (data.channel) {
                client.channels.add(data.channel);
                console.log(`客户端 ${clientId} 订阅了频道 ${data.channel}`);
            }
            break;
            
        case 'unsubscribe':
            if (data.channel) {
                client.channels.delete(data.channel);
                console.log(`客户端 ${clientId} 取消了频道 ${data.channel} 的订阅`);
            }
            break;
    }
}

// 广播消息到频道
function broadcastToChannel(channel, message) {
    clients.forEach((client, clientId) => {
        if (client.channels.has(channel) && client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(JSON.stringify(message));
        }
    });
}

// 导出广播函数
module.exports.broadcastToChannel = broadcastToChannel;

// 启动服务器
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`服务器运行在端口 ${PORT}`);
    console.log(`环境: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = { app, server, broadcastToChannel };
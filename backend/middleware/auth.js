const jwt = require('jsonwebtoken');

// 从模拟数据库导入
const { users } = require('../api/auth');

// 认证中间件
function authenticate(req, res, next) {
    try {
        const authHeader = req.headers.authorization;
        
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ 
                success: false, 
                message: '未提供认证token' 
            });
        }
        
        const token = authHeader.split(' ')[1];
        
        // 验证token
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
        
        // 查找用户
        const user = users.find(user => user.id === decoded.id);
        
        if (!user) {
            return res.status(401).json({ 
                success: false, 
                message: '用户不存在' 
            });
        }
        
        // 移除密码字段
        const { password: _, ...userWithoutPassword } = user;
        
        // 将用户信息添加到请求对象
        req.user = userWithoutPassword;
        next();
    } catch (error) {
        console.error('认证中间件错误:', error);
        
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ 
                success: false, 
                message: 'token已过期' 
            });
        }
        
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({ 
                success: false, 
                message: '无效的token' 
            });
        }
        
        res.status(401).json({ 
            success: false, 
            message: '认证失败' 
        });
    }
}

// 授权中间件
function authorize(roles = []) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ 
                success: false, 
                message: '未认证' 
            });
        }
        
        if (roles.length && !roles.includes(req.user.role)) {
            return res.status(403).json({ 
                success: false, 
                message: '权限不足' 
            });
        }
        
        next();
    };
}

module.exports = { authenticate, authorize };
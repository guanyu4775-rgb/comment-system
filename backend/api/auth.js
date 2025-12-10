const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

// 模拟数据库
let users = [];
let userIdCounter = 1;

// 生成JWT token
function generateToken(user) {
    return jwt.sign(
        { 
            id: user.id, 
            username: user.username,
            role: user.role 
        },
        process.env.JWT_SECRET || 'your-secret-key',
        { expiresIn: '7d' }
    );
}

// 用户注册
router.post('/register', [
    body('username')
        .isString().trim()
        .isLength({ min: 3, max: 20 })
        .matches(/^[a-zA-Z0-9_]+$/),
    body('email')
        .isEmail().normalizeEmail(),
    body('password')
        .isString()
        .isLength({ min: 6 })
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                success: false, 
                errors: errors.array() 
            });
        }
        
        const { username, email, password } = req.body;
        
        // 检查用户名是否已存在
        const existingUser = users.find(user => 
            user.username === username || user.email === email
        );
        
        if (existingUser) {
            return res.status(400).json({ 
                success: false, 
                message: '用户名或邮箱已存在' 
            });
        }
        
        // 哈希密码
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        
        // 创建用户
        const user = {
            id: userIdCounter++,
            username,
            email,
            password: hashedPassword,
            role: 'user',
            avatar: null,
            bio: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        
        users.push(user);
        
        // 生成token
        const token = generateToken(user);
        
        // 移除密码字段
        const { password: _, ...userWithoutPassword } = user;
        
        res.status(201).json({
            success: true,
            data: {
                user: userWithoutPassword,
                token
            },
            message: '注册成功'
        });
    } catch (error) {
        console.error('用户注册错误:', error);
        res.status(500).json({ 
            success: false, 
            message: '注册失败' 
        });
    }
});

// 用户登录
router.post('/login', [
    body('username').isString().trim(),
    body('password').isString()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                success: false, 
                errors: errors.array() 
            });
        }
        
        const { username, password } = req.body;
        
        // 查找用户
        const user = users.find(user => 
            user.username === username || user.email === username
        );
        
        if (!user) {
            return res.status(401).json({ 
                success: false, 
                message: '用户名或密码错误' 
            });
        }
        
        // 验证密码
        const isValidPassword = await bcrypt.compare(password, user.password);
        
        if (!isValidPassword) {
            return res.status(401).json({ 
                success: false, 
                message: '用户名或密码错误' 
            });
        }
        
        // 生成token
        const token = generateToken(user);
        
        // 移除密码字段
        const { password: _, ...userWithoutPassword } = user;
        
        res.json({
            success: true,
            data: {
                user: userWithoutPassword,
                token
            },
            message: '登录成功'
        });
    } catch (error) {
        console.error('用户登录错误:', error);
        res.status(500).json({ 
            success: false, 
            message: '登录失败' 
        });
    }
});

// 验证token
router.get('/verify', async (req, res) => {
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
        
        res.json({
            success: true,
            data: {
                user: userWithoutPassword
            }
        });
    } catch (error) {
        console.error('验证token错误:', error);
        res.status(401).json({ 
            success: false, 
            message: '认证失效' 
        });
    }
});

// 更新用户资料
router.put('/profile', [
    body('avatar').optional().isURL(),
    body('bio').optional().isString().trim().isLength({ max: 500 })
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                success: false, 
                errors: errors.array() 
            });
        }
        
        const { avatar, bio } = req.body;
        const user = req.user;
        
        // 查找用户
        const userIndex = users.findIndex(u => u.id === user.id);
        
        if (userIndex === -1) {
            return res.status(404).json({ 
                success: false, 
                message: '用户不存在' 
            });
        }
        
        // 更新用户资料
        if (avatar !== undefined) users[userIndex].avatar = avatar;
        if (bio !== undefined) users[userIndex].bio = bio;
        users[userIndex].updatedAt = new Date().toISOString();
        
        // 移除密码字段
        const { password: _, ...updatedUser } = users[userIndex];
        
        res.json({
            success: true,
            data: {
                user: updatedUser
            },
            message: '资料更新成功'
        });
    } catch (error) {
        console.error('更新用户资料错误:', error);
        res.status(500).json({ 
            success: false, 
            message: '更新失败' 
        });
    }
});

// 退出登录
router.post('/logout', (req, res) => {
    res.json({
        success: true,
        message: '已退出登录'
    });
});

module.exports = router;
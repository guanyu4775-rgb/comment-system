const express = require('express');
const router = express.Router();
const { param, validationResult } = require('express-validator');
const { authenticate, authorize } = require('../middleware/auth');

// 获取用户列表
router.get('/', [
    authenticate,
    authorize(['admin'])
], async (req, res) => {
    try {
        // 移除密码字段
        const usersWithoutPasswords = users.map(({ password, ...user }) => user);
        
        res.json({
            success: true,
            data: usersWithoutPasswords
        });
    } catch (error) {
        console.error('获取用户列表错误:', error);
        res.status(500).json({ 
            success: false, 
            message: '获取用户列表失败' 
        });
    }
});

// 获取单个用户
router.get('/:id', [
    param('id').isInt({ min: 1 })
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                success: false, 
                errors: errors.array() 
            });
        }
        
        const { id } = req.params;
        
        const user = users.find(u => u.id === parseInt(id));
        
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: '用户不存在' 
            });
        }
        
        // 计算用户评论数量
        const commentCount = comments.filter(c => c.user.id === user.id).length;
        
        // 移除密码字段
        const { password: _, ...userWithoutPassword } = user;
        
        res.json({
            success: true,
            data: {
                ...userWithoutPassword,
                commentCount
            }
        });
    } catch (error) {
        console.error('获取用户错误:', error);
        res.status(500).json({ 
            success: false, 
            message: '获取用户失败' 
        });
    }
});

// 删除用户
router.delete('/:id', [
    authenticate,
    authorize(['admin']),
    param('id').isInt({ min: 1 })
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                success: false, 
                errors: errors.array() 
            });
        }
        
        const { id } = req.params;
        
        const userIndex = users.findIndex(u => u.id === parseInt(id));
        
        if (userIndex === -1) {
            return res.status(404).json({ 
                success: false, 
                message: '用户不存在' 
            });
        }
        
        // 不能删除自己
        if (parseInt(id) === req.user.id) {
            return res.status(400).json({ 
                success: false, 
                message: '不能删除自己的账户' 
            });
        }
        
        // 删除用户
        users.splice(userIndex, 1);
        
        // 删除用户的所有评论
        comments = comments.filter(c => c.user.id !== parseInt(id));
        
        res.json({
            success: true,
            message: '用户已删除'
        });
    } catch (error) {
        console.error('删除用户错误:', error);
        res.status(500).json({ 
            success: false, 
            message: '删除用户失败' 
        });
    }
});

module.exports = router;
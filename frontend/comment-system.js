/**
 * 现代化评论系统框架 - 完整版
 * 模块化、响应式、支持实时更新和丰富交互
 */

class ModernCommentSystem {
    constructor(config = {}) {
        // 默认配置
        this.config = {
            apiUrl: '/api',
            container: '#commentSystem',
            siteId: 'default-site',
            pageSize: 10,
            maxCommentLength: 2000,
            enableRealtime: false,
            allowMarkdown: true,
            enableAttachments: false,
            enableNotifications: true,
            autoLoad: true,
            ...config
        };
        
        // 系统状态
        this.state = {
            user: null,
            comments: [],
            pinnedComments: [],
            currentPage: 1,
            totalPages: 1,
            totalComments: 0,
            loading: false,
            sortBy: 'newest',
            filters: {},
            searchQuery: '',
            replyingTo: null,
            editingComment: null
        };
        
        // 事件系统
        this.events = new Map();
        
        // WebSocket连接
        this.ws = null;
        
        // 缓存
        this.cache = {
            users: new Map(),
            comments: new Map()
        };
        
        // 标记是否已初始化
        this.initialized = false;
        
        // 绑定方法上下文
        this.handleCommentSubmit = this.handleCommentSubmit.bind(this);
        this.handleReply = this.handleReply.bind(this);
        this.handleLike = this.handleLike.bind(this);
        this.handleSearch = this.handleSearch.bind(this);
        this.handleSortChange = this.handleSortChange.bind(this);
        this.handlePageChange = this.handlePageChange.bind(this);
    }
    
    /**
     * 初始化评论系统
     */
    async init() {
        if (this.initialized) {
            console.warn('评论系统已经初始化');
            return;
        }
        
        try {
            // 渲染容器
            this.renderContainer();
            
            // 检查用户认证状态
            await this.checkAuth();
            
            // 加载评论数据
            await this.loadComments();
            
            // 绑定事件
            this.bindEvents();
            
            // 初始化WebSocket
            if (this.config.enableRealtime) {
                this.initWebSocket();
            }
            
            // 初始化通知系统
            if (this.config.enableNotifications) {
                this.initNotificationSystem();
            }
            
            this.initialized = true;
            this.triggerEvent('init', { success: true });
            
            console.log('现代化评论系统初始化完成');
        } catch (error) {
            console.error('评论系统初始化失败:', error);
            this.triggerEvent('init', { success: false, error });
            
            // 显示错误信息
            this.showNotification('系统初始化失败', 'error');
        }
    }
    
    /**
     * 渲染主容器
     */
    renderContainer() {
        const container = document.querySelector(this.config.container);
        if (!container) {
            throw new Error(`容器 ${this.config.container} 不存在`);
        }
        
        container.innerHTML = this.getTemplate();
        
        // 应用主题
        this.applyTheme();
    }
    
    /**
     * 获取HTML模板
     */
    getTemplate() {
        return `
            <div class="comment-system">
                <!-- 用户面板 -->
                ${this.getUserPanelTemplate()}
                
                <!-- 评论编辑器 -->
                ${this.getCommentEditorTemplate()}
                
                <!-- 筛选工具栏 -->
                ${this.getFilterToolbarTemplate()}
                
                <!-- 评论列表 -->
                <div class="comments-container" id="commentsContainer">
                    <div class="loading-indicator">
                        <div class="spinner"></div>
                        <p>加载评论中...</p>
                    </div>
                </div>
                
                <!-- 分页控件 -->
                <div class="pagination" id="pagination"></div>
                
                <!-- 模态框容器 -->
                <div class="modal-container" id="modalContainer"></div>
                
                <!-- 通知容器 -->
                <div class="notification-container" id="notificationContainer"></div>
            </div>
        `;
    }
    
    /**
     * 获取用户面板模板
     */
    getUserPanelTemplate() {
        if (this.state.user) {
            return `
                <div class="user-panel">
                    <div class="user-info">
                        <div class="user-avatar">
                            <img src="${this.state.user.avatar || this.getDefaultAvatar(this.state.user.username)}" 
                                 alt="${this.state.user.username}">
                        </div>
                        <div class="user-details">
                            <h3>${this.state.user.username}</h3>
                            <span class="user-role">${this.state.user.role || '用户'}</span>
                        </div>
                    </div>
                    <div class="user-actions">
                        <button class="btn btn-outline" onclick="commentSystem.showProfileModal()">
                            <i class="fas fa-user"></i> 个人资料
                        </button>
                        <button class="btn btn-secondary" onclick="commentSystem.logout()">
                            <i class="fas fa-sign-out-alt"></i> 退出
                        </button>
                    </div>
                </div>
            `;
        } else {
            return `
                <div class="user-panel">
                    <div class="user-info">
                        <div class="user-avatar">
                            <i class="fas fa-user-circle"></i>
                        </div>
                        <div class="user-details">
                            <h3>游客</h3>
                            <p class="text-muted">请登录后发表评论</p>
                        </div>
                    </div>
                    <div class="auth-buttons">
                        <button class="btn btn-primary" onclick="commentSystem.showLoginModal()">
                            <i class="fas fa-sign-in-alt"></i> 登录
                        </button>
                        <button class="btn btn-outline" onclick="commentSystem.showRegisterModal()">
                            <i class="fas fa-user-plus"></i> 注册
                        </button>
                    </div>
                </div>
            `;
        }
    }
    
    /**
     * 获取评论编辑器模板
     */
    getCommentEditorTemplate() {
        if (!this.state.user) {
            return `
                <div class="comment-editor">
                    <div class="editor-placeholder">
                        <p>请<a href="javascript:;" onclick="commentSystem.showLoginModal()">登录</a>后发表评论</p>
                    </div>
                </div>
            `;
        }
        
        const placeholder = this.state.replyingTo 
            ? `回复 @${this.state.replyingTo.username}...` 
            : '写下你的评论...';
        
        return `
            <div class="comment-editor">
                <div class="editor-header">
                    <div class="editor-avatar">
                        <img src="${this.state.user.avatar || this.getDefaultAvatar(this.state.user.username)}" 
                             alt="${this.state.user.username}">
                    </div>
                    <div class="editor-main">
                        <div class="editor-tools">
                            <button class="tool-button" data-tool="bold" title="加粗">
                                <i class="fas fa-bold"></i>
                            </button>
                            <button class="tool-button" data-tool="italic" title="斜体">
                                <i class="fas fa-italic"></i>
                            </button>
                            <button class="tool-button" data-tool="link" title="链接">
                                <i class="fas fa-link"></i>
                            </button>
                            <button class="tool-button" data-tool="code" title="代码">
                                <i class="fas fa-code"></i>
                            </button>
                            ${this.config.enableAttachments ? `
                            <button class="tool-button" data-tool="image" title="图片">
                                <i class="fas fa-image"></i>
                            </button>
                            ` : ''}
                        </div>
                        <textarea 
                            class="editor-textarea" 
                            id="commentTextarea" 
                            placeholder="${placeholder}"
                            maxlength="${this.config.maxCommentLength}"
                        ></textarea>
                        <div class="editor-footer">
                            <div class="editor-tools">
                                <span class="char-counter" id="charCounter">0/${this.config.maxCommentLength}</span>
                            </div>
                            <div class="editor-actions">
                                ${this.state.replyingTo ? `
                                <button class="btn btn-secondary" onclick="commentSystem.cancelReply()">
                                    取消回复
                                </button>
                                ` : ''}
                                ${this.state.editingComment ? `
                                <button class="btn btn-secondary" onclick="commentSystem.cancelEdit()">
                                    取消编辑
                                </button>
                                ` : ''}
                                <button class="btn btn-primary" onclick="commentSystem.submitComment()">
                                    ${this.state.editingComment ? '更新评论' : '发布评论'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
    
    /**
     * 获取筛选工具栏模板
     */
    getFilterToolbarTemplate() {
        return `
            <div class="filter-toolbar">
                <div class="filter-left">
                    <div class="comment-stats">
                        共 <strong id="totalComments">${this.state.totalComments}</strong> 条评论
                    </div>
                    <div class="search-box">
                        <input 
                            type="text" 
                            id="searchInput" 
                            placeholder="搜索评论..."
                            value="${this.state.searchQuery}"
                        >
                        <button onclick="commentSystem.handleSearch()">
                            <i class="fas fa-search"></i>
                        </button>
                    </div>
                </div>
                <div class="filter-right">
                    <div class="filter-group">
                        <button class="filter-btn ${this.state.sortBy === 'newest' ? 'active' : ''}" 
                                data-sort="newest">
                            最新
                        </button>
                        <button class="filter-btn ${this.state.sortBy === 'popular' ? 'active' : ''}" 
                                data-sort="popular">
                            最热
                        </button>
                        <button class="filter-btn ${this.state.sortBy === 'oldest' ? 'active' : ''}" 
                                data-sort="oldest">
                            最早
                        </button>
                    </div>
                    ${this.state.user && this.state.user.role === 'admin' ? `
                    <button class="btn btn-sm" onclick="commentSystem.showAdminPanel()">
                        <i class="fas fa-cog"></i> 管理
                    </button>
                    ` : ''}
                </div>
            </div>
        `;
    }
    
    /**
     * 检查用户认证状态
     */
    async checkAuth() {
        const token = localStorage.getItem('comment_token');
        const userData = localStorage.getItem('comment_user');
        
        if (token && userData) {
            try {
                // 验证token有效性
                const response = await this.apiRequest('GET', '/auth/verify', null, {
                    'Authorization': `Bearer ${token}`
                });
                
                if (response.success) {
                    this.state.user = response.user;
                } else {
                    this.clearAuth();
                }
            } catch (error) {
                console.error('认证验证失败:', error);
                this.clearAuth();
            }
        }
    }
    
    /**
     * 加载评论数据
     */
    async loadComments(page = 1) {
        if (this.state.loading) return;
        
        this.setState({ loading: true, currentPage: page });
        
        try {
            const params = {
                page: page,
                limit: this.config.pageSize,
                sort: this.state.sortBy,
                siteId: this.config.siteId,
                search: this.state.searchQuery,
                ...this.state.filters
            };
            
            const response = await this.apiRequest('GET', '/comments', params);
            
            if (response.success) {
                this.setState({
                    comments: response.data.comments,
                    pinnedComments: response.data.pinned || [],
                    totalPages: response.data.pages,
                    totalComments: response.data.total,
                    loading: false
                });
                
                this.renderComments();
                this.renderPagination();
                
                // 缓存评论数据
                this.cacheComments(response.data.comments);
            } else {
                throw new Error(response.message || '加载失败');
            }
        } catch (error) {
            console.error('加载评论失败:', error);
            this.setState({ loading: false });
            this.showNotification('加载评论失败，请刷新重试', 'error');
        }
    }
    
    /**
     * 渲染评论列表
     */
    renderComments() {
        const container = document.getElementById('commentsContainer');
        if (!container) return;
        
        if (this.state.loading) {
            container.innerHTML = `
                <div class="loading-indicator">
                    <div class="spinner"></div>
                    <p>加载评论中...</p>
                </div>
            `;
            return;
        }
        
        const allComments = [...this.state.pinnedComments, ...this.state.comments];
        
        if (allComments.length === 0) {
            container.innerHTML = `
                <div class="no-comments">
                    <i class="fas fa-comment-slash" style="font-size: 3rem; margin-bottom: 1rem; color: var(--text-muted);"></i>
                    <h3>暂无评论</h3>
                    <p>${this.state.searchQuery ? '没有找到匹配的评论' : '成为第一个评论者吧！'}</p>
                </div>
            `;
            return;
        }
        
        container.innerHTML = allComments.map(comment => 
            this.getCommentTemplate(comment)
        ).join('');
        
        // 更新评论数量显示
        const totalElement = document.getElementById('totalComments');
        if (totalElement) {
            totalElement.textContent = this.state.totalComments;
        }
    }
    
    /**
     * 获取单个评论模板
     */
    getCommentTemplate(comment) {
        const isPinned = comment.pinned || this.state.pinnedComments.some(c => c.id === comment.id);
        const isAdmin = comment.user.role === 'admin';
        const canEdit = this.state.user && (
            this.state.user.id === comment.user.id || 
            this.state.user.role === 'admin'
        );
        const canDelete = this.state.user && (
            this.state.user.id === comment.user.id || 
            this.state.user.role === 'admin' || 
            this.state.user.role === 'moderator'
        );
        
        return `
            <div class="comment-item ${isPinned ? 'pinned' : ''} ${isAdmin ? 'admin-comment' : ''}" 
                 id="comment-${comment.id}">
                <div class="comment-header">
                    <div class="comment-user">
                        <div class="comment-avatar" onclick="commentSystem.showUserProfile('${comment.user.id}')">
                            <img src="${comment.user.avatar || this.getDefaultAvatar(comment.user.username)}" 
                                 alt="${comment.user.username}">
                        </div>
                        <div class="comment-meta">
                            <div class="comment-author">
                                <span class="author-name" onclick="commentSystem.showUserProfile('${comment.user.id}')">
                                    ${comment.user.username}
                                </span>
                                ${comment.user.role && comment.user.role !== 'user' ? `
                                <span class="comment-badge ${comment.user.role}">
                                    ${comment.user.role === 'admin' ? '管理员' : 
                                      comment.user.role === 'moderator' ? '版主' : ''}
                                </span>
                                ` : ''}
                            </div>
                            <div class="comment-time">
                                ${this.formatTime(comment.createdAt)}
                                ${comment.editedAt && comment.editedAt !== comment.createdAt ? 
                                  ` (编辑于 ${this.formatTime(comment.editedAt)})` : ''}
                            </div>
                        </div>
                    </div>
                    <div class="comment-actions">
                        ${canEdit ? `
                        <button class="btn-icon" onclick="commentSystem.editComment('${comment.id}')" title="编辑">
                            <i class="fas fa-edit"></i>
                        </button>
                        ` : ''}
                        ${canDelete ? `
                        <button class="btn-icon" onclick="commentSystem.deleteComment('${comment.id}')" title="删除">
                            <i class="fas fa-trash"></i>
                        </button>
                        ` : ''}
                        ${isPinned && this.state.user && this.state.user.role === 'admin' ? `
                        <button class="btn-icon" onclick="commentSystem.unpinComment('${comment.id}')" title="取消置顶">
                            <i class="fas fa-thumbtack"></i>
                        </button>
                        ` : !isPinned && this.state.user && this.state.user.role === 'admin' ? `
                        <button class="btn-icon" onclick="commentSystem.pinComment('${comment.id}')" title="置顶">
                            <i class="fas fa-thumbtack"></i>
                        </button>
                        ` : ''}
                    </div>
                </div>
                
                <div class="comment-content">
                    <div class="comment-text" id="commentText-${comment.id}">
                        ${this.processCommentContent(comment.content)}
                    </div>
                </div>
                
                <div class="comment-interactions">
                    <div class="interaction-buttons">
                        <button class="like-button ${comment.likedByUser ? 'liked' : ''}" 
                                onclick="commentSystem.likeComment('${comment.id}')">
                            <i class="${comment.likedByUser ? 'fas' : 'far'} fa-heart"></i>
                            <span class="like-count">${comment.likes || 0}</span>
                        </button>
                        <button class="reply-button" onclick="commentSystem.startReply('${comment.id}', '${comment.user.username}')">
                            <i class="fas fa-reply"></i>
                            <span>回复</span>
                        </button>
                        <button class="share-button" onclick="commentSystem.shareComment('${comment.id}')">
                            <i class="fas fa-share"></i>
                            <span>分享</span>
                        </button>
                    </div>
                    
                    ${comment.replyCount > 0 ? `
                    <div class="reply-count">
                        ${comment.replyCount} 条回复
                    </div>
                    ` : ''}
                </div>
                
                ${comment.replies && comment.replies.length > 0 ? `
                <div class="replies-container" id="replies-${comment.id}">
                    ${comment.replies.map(reply => this.getCommentTemplate(reply)).join('')}
                </div>
                ` : ''}
            </div>
        `;
    }
    
    /**
     * 渲染分页控件
     */
    renderPagination() {
        const container = document.getElementById('pagination');
        if (!container) return;
        
        if (this.state.totalPages <= 1) {
            container.innerHTML = '';
            return;
        }
        
        const { currentPage, totalPages } = this.state;
        const pages = this.generatePagination(currentPage, totalPages);
        
        container.innerHTML = `
            <div class="pagination-inner">
                <button class="page-btn ${currentPage === 1 ? 'disabled' : ''}" 
                        onclick="commentSystem.handlePageChange(${currentPage - 1})">
                    <i class="fas fa-chevron-left"></i>
                </button>
                
                ${pages.map(page => page === '...' ? `
                    <span class="page-dots">...</span>
                ` : `
                    <button class="page-btn ${page === currentPage ? 'active' : ''}" 
                            onclick="commentSystem.handlePageChange(${page})">
                        ${page}
                    </button>
                `).join('')}
                
                <button class="page-btn ${currentPage === totalPages ? 'disabled' : ''}" 
                        onclick="commentSystem.handlePageChange(${currentPage + 1})">
                    <i class="fas fa-chevron-right"></i>
                </button>
                
                <div class="page-info">
                    第 ${currentPage} 页 / 共 ${totalPages} 页
                </div>
            </div>
        `;
    }
    
    /**
     * 提交评论
     */
    async submitComment() {
        const textarea = document.getElementById('commentTextarea');
        if (!textarea) return;
        
        const content = textarea.value.trim();
        
        // 验证内容
        if (!content) {
            this.showNotification('评论内容不能为空', 'warning');
            return;
        }
        
        if (content.length < 5) {
            this.showNotification('评论内容至少5个字符', 'warning');
            return;
        }
        
        if (content.length > this.config.maxCommentLength) {
            this.showNotification(`评论内容不能超过${this.config.maxCommentLength}个字符`, 'warning');
            return;
        }
        
        try {
            let response;
            
            if (this.state.editingComment) {
                // 更新评论
                response = await this.apiRequest('PUT', `/comments/${this.state.editingComment}`, {
                    content: content
                });
            } else {
                // 发布新评论
                const data = {
                    content: content,
                    siteId: this.config.siteId,
                    parentId: this.state.replyingTo ? this.state.replyingTo.commentId : null
                };
                
                response = await this.apiRequest('POST', '/comments', data);
            }
            
            if (response.success) {
                // 清空编辑器
                textarea.value = '';
                this.updateCharCounter();
                
                // 重置状态
                this.setState({
                    replyingTo: null,
                    editingComment: null
                });
                
                // 重新加载评论
                await this.loadComments(this.state.currentPage);
                
                // 重新渲染编辑器
                this.renderCommentEditor();
                
                // 显示成功消息
                this.showNotification(
                    this.state.editingComment ? '评论已更新' : '评论发布成功', 
                    'success'
                );
                
                // 触发事件
                this.triggerEvent('comment:posted', response.data);
                
                if (this.config.onCommentPosted) {
                    this.config.onCommentPosted(response.data);
                }
            } else {
                throw new Error(response.message);
            }
        } catch (error) {
            console.error('发布评论失败:', error);
            this.showNotification(`发布失败: ${error.message}`, 'error');
        }
    }
    
    /**
     * 开始回复评论
     */
    startReply(commentId, username) {
        if (!this.state.user) {
            this.showLoginModal();
            return;
        }
        
        this.setState({
            replyingTo: {
                commentId: commentId,
                username: username
            }
        });
        
        this.renderCommentEditor();
        
        // 聚焦到编辑器
        const textarea = document.getElementById('commentTextarea');
        if (textarea) {
            textarea.focus();
            
            // 滚动到编辑器
            textarea.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }
    
    /**
     * 取消回复
     */
    cancelReply() {
        this.setState({ replyingTo: null });
        this.renderCommentEditor();
    }
    
    /**
     * 编辑评论
     */
    async editComment(commentId) {
        try {
            const response = await this.apiRequest('GET', `/comments/${commentId}`);
            
            if (response.success) {
                const comment = response.data;
                
                this.setState({ editingComment: commentId });
                this.renderCommentEditor();
                
                // 设置编辑器内容
                const textarea = document.getElementById('commentTextarea');
                if (textarea) {
                    textarea.value = comment.content;
                    this.updateCharCounter();
                    textarea.focus();
                }
            }
        } catch (error) {
            console.error('获取评论失败:', error);
            this.showNotification('无法编辑评论', 'error');
        }
    }
    
    /**
     * 取消编辑
     */
    cancelEdit() {
        this.setState({ editingComment: null });
        this.renderCommentEditor();
    }
    
    /**
     * 删除评论
     */
    async deleteComment(commentId) {
        if (!confirm('确定要删除这条评论吗？此操作不可撤销。')) {
            return;
        }
        
        try {
            const response = await this.apiRequest('DELETE', `/comments/${commentId}`);
            
            if (response.success) {
                // 从界面移除评论
                const commentElement = document.getElementById(`comment-${commentId}`);
                if (commentElement) {
                    commentElement.remove();
                }
                
                // 更新评论计数
                this.setState({
                    totalComments: Math.max(0, this.state.totalComments - 1)
                });
                
                // 重新渲染筛选工具栏
                this.renderFilterToolbar();
                
                this.showNotification('评论已删除', 'success');
                this.triggerEvent('comment:deleted', commentId);
            }
        } catch (error) {
            console.error('删除评论失败:', error);
            this.showNotification('删除失败', 'error');
        }
    }
    
    /**
     * 点赞评论
     */
    async likeComment(commentId) {
        if (!this.state.user) {
            this.showLoginModal();
            return;
        }
        
        try {
            const response = await this.apiRequest('POST', `/comments/${commentId}/like`);
            
            if (response.success) {
                // 更新界面上的点赞状态
                const likeButton = document.querySelector(`#comment-${commentId} .like-button`);
                const likeCount = document.querySelector(`#comment-${commentId} .like-count`);
                
                if (likeButton && likeCount) {
                    const liked = response.data.liked;
                    const count = response.data.likes;
                    
                    likeButton.classList.toggle('liked', liked);
                    likeButton.innerHTML = `
                        <i class="${liked ? 'fas' : 'far'} fa-heart"></i>
                        <span class="like-count">${count}</span>
                    `;
                }
                
                this.triggerEvent('comment:liked', { commentId, liked: response.data.liked });
            }
        } catch (error) {
            console.error('点赞失败:', error);
            this.showNotification('操作失败', 'error');
        }
    }
    
    /**
     * 置顶评论
     */
    async pinComment(commentId) {
        try {
            const response = await this.apiRequest('POST', `/comments/${commentId}/pin`);
            
            if (response.success) {
                this.showNotification('评论已置顶', 'success');
                await this.loadComments(this.state.currentPage);
            }
        } catch (error) {
            console.error('置顶失败:', error);
            this.showNotification('操作失败', 'error');
        }
    }
    
    /**
     * 取消置顶
     */
    async unpinComment(commentId) {
        try {
            const response = await this.apiRequest('POST', `/comments/${commentId}/unpin`);
            
            if (response.success) {
                this.showNotification('已取消置顶', 'success');
                await this.loadComments(this.state.currentPage);
            }
        } catch (error) {
            console.error('取消置顶失败:', error);
            this.showNotification('操作失败', 'error');
        }
    }
    
    /**
     * 分享评论
     */
    async shareComment(commentId) {
        const url = `${window.location.origin}${window.location.pathname}#comment-${commentId}`;
        
        if (navigator.share) {
            try {
                await navigator.share({
                    title: '查看评论',
                    text: '分享一条评论',
                    url: url
                });
            } catch (err) {
                console.log('分享取消:', err);
            }
        } else {
            // 复制到剪贴板
            try {
                await navigator.clipboard.writeText(url);
                this.showNotification('链接已复制到剪贴板', 'success');
            } catch (err) {
                // 降级方案
                const textarea = document.createElement('textarea');
                textarea.value = url;
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
                this.showNotification('链接已复制到剪贴板', 'success');
            }
        }
    }
    
    /**
     * 处理搜索
     */
    handleSearch() {
        const searchInput = document.getElementById('searchInput');
        if (!searchInput) return;
        
        const query = searchInput.value.trim();
        this.setState({
            searchQuery: query,
            currentPage: 1
        });
        
        this.loadComments(1);
    }
    
    /**
     * 处理排序改变
     */
    handleSortChange(sortBy) {
        this.setState({
            sortBy: sortBy,
            currentPage: 1
        });
        
        this.loadComments(1);
    }
    
    /**
     * 处理分页改变
     */
    handlePageChange(page) {
        if (page < 1 || page > this.state.totalPages) return;
        
        this.loadComments(page);
        
        // 滚动到评论列表顶部
        const container = document.getElementById('commentsContainer');
        if (container) {
            container.scrollIntoView({ behavior: 'smooth' });
        }
    }
    
    /**
     * 显示登录模态框
     */
    showLoginModal() {
        const modalHtml = `
            <div class="modal-overlay active" id="loginModal">
                <div class="modal-content">
                    <div class="modal-header">
                        <h3 class="modal-title">用户登录</h3>
                        <button class="modal-close" onclick="commentSystem.closeModal('loginModal')">&times;</button>
                    </div>
                    <div class="modal-body">
                        <form id="loginForm">
                            <div class="form-group">
                                <label class="form-label">用户名或邮箱</label>
                                <input type="text" class="form-input" name="username" required>
                            </div>
                            <div class="form-group">
                                <label class="form-label">密码</label>
                                <input type="password" class="form-input" name="password" required>
                            </div>
                            <div class="form-group flex-between">
                                <label>
                                    <input type="checkbox" name="remember"> 记住我
                                </label>
                                <a href="javascript:;" class="text-muted">忘记密码？</a>
                            </div>
                            <div class="form-actions">
                                <button type="button" class="btn btn-secondary" 
                                        onclick="commentSystem.closeModal('loginModal')">
                                    取消
                                </button>
                                <button type="submit" class="btn btn-primary">登录</button>
                            </div>
                        </form>
                        <div class="text-center mt-lg">
                            <p class="text-muted">还没有账号？</p>
                            <button class="btn btn-outline" onclick="commentSystem.showRegisterModal()">
                                立即注册
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        this.showModal('loginModal', modalHtml);
        
        // 绑定表单提交
        const form = document.getElementById('loginForm');
        if (form) {
            form.addEventListener('submit', this.handleLogin.bind(this));
        }
    }
    
    /**
     * 处理登录
     */
    async handleLogin(event) {
        event.preventDefault();
        
        const form = event.target;
        const formData = new FormData(form);
        const data = Object.fromEntries(formData.entries());
        
        try {
            const response = await this.apiRequest('POST', '/auth/login', data);
            
            if (response.success) {
                // 保存用户信息和token
                localStorage.setItem('comment_token', response.token);
                localStorage.setItem('comment_user', JSON.stringify(response.user));
                
                // 更新状态
                this.state.user = response.user;
                
                // 关闭模态框
                this.closeModal('loginModal');
                
                // 重新渲染用户面板和编辑器
                this.renderUserPanel();
                this.renderCommentEditor();
                
                this.showNotification('登录成功', 'success');
                this.triggerEvent('auth:login', response.user);
            } else {
                throw new Error(response.message);
            }
        } catch (error) {
            console.error('登录失败:', error);
            this.showNotification(`登录失败: ${error.message}`, 'error');
        }
    }
    
    /**
     * 显示注册模态框
     */
    showRegisterModal() {
        const modalHtml = `
            <div class="modal-overlay active" id="registerModal">
                <div class="modal-content">
                    <div class="modal-header">
                        <h3 class="modal-title">用户注册</h3>
                        <button class="modal-close" onclick="commentSystem.closeModal('registerModal')">&times;</button>
                    </div>
                    <div class="modal-body">
                        <form id="registerForm">
                            <div class="form-group">
                                <label class="form-label">用户名</label>
                                <input type="text" class="form-input" name="username" required 
                                       pattern="[a-zA-Z0-9_]{3,20}" 
                                       title="3-20位字母、数字或下划线">
                            </div>
                            <div class="form-group">
                                <label class="form-label">邮箱</label>
                                <input type="email" class="form-input" name="email" required>
                            </div>
                            <div class="form-group">
                                <label class="form-label">密码</label>
                                <input type="password" class="form-input" name="password" required
                                       minlength="6">
                            </div>
                            <div class="form-group">
                                <label class="form-label">确认密码</label>
                                <input type="password" class="form-input" name="confirmPassword" required>
                            </div>
                            <div class="form-actions">
                                <button type="button" class="btn btn-secondary" 
                                        onclick="commentSystem.closeModal('registerModal')">
                                    取消
                                </button>
                                <button type="submit" class="btn btn-primary">注册</button>
                            </div>
                        </form>
                        <div class="text-center mt-lg">
                            <p class="text-muted">已有账号？</p>
                            <button class="btn btn-outline" onclick="commentSystem.showLoginModal()">
                                立即登录
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        this.showModal('registerModal', modalHtml);
        
        // 绑定表单提交
        const form = document.getElementById('registerForm');
        if (form) {
            form.addEventListener('submit', this.handleRegister.bind(this));
        }
    }
    
    /**
     * 处理注册
     */
    async handleRegister(event) {
        event.preventDefault();
        
        const form = event.target;
        const formData = new FormData(form);
        const data = Object.fromEntries(formData.entries());
        
        // 验证密码匹配
        if (data.password !== data.confirmPassword) {
            this.showNotification('两次输入的密码不一致', 'error');
            return;
        }
        
        try {
            const response = await this.apiRequest('POST', '/auth/register', {
                username: data.username,
                email: data.email,
                password: data.password
            });
            
            if (response.success) {
                this.showNotification('注册成功，请登录', 'success');
                this.closeModal('registerModal');
                this.showLoginModal();
            } else {
                throw new Error(response.message);
            }
        } catch (error) {
            console.error('注册失败:', error);
            this.showNotification(`注册失败: ${error.message}`, 'error');
        }
    }
    
    /**
     * 显示用户资料模态框
     */
    showProfileModal() {
        if (!this.state.user) return;
        
        const modalHtml = `
            <div class="modal-overlay active" id="profileModal">
                <div class="modal-content">
                    <div class="modal-header">
                        <h3 class="modal-title">个人资料</h3>
                        <button class="modal-close" onclick="commentSystem.closeModal('profileModal')">&times;</button>
                    </div>
                    <div class="modal-body">
                        <div class="text-center mb-lg">
                            <div class="user-avatar large" style="width: 80px; height: 80px; margin: 0 auto 1rem;">
                                <img src="${this.state.user.avatar || this.getDefaultAvatar(this.state.user.username)}" 
                                     alt="${this.state.user.username}">
                            </div>
                            <h3>${this.state.user.username}</h3>
                            <p class="text-muted">${this.state.user.email || '未设置邮箱'}</p>
                        </div>
                        
                        <form id="profileForm">
                            <div class="form-group">
                                <label class="form-label">头像URL</label>
                                <input type="url" class="form-input" name="avatar" 
                                       value="${this.state.user.avatar || ''}" 
                                       placeholder="输入头像图片地址">
                            </div>
                            <div class="form-group">
                                <label class="form-label">个人简介</label>
                                <textarea class="form-input form-textarea" name="bio" 
                                          placeholder="介绍一下自己...">${this.state.user.bio || ''}</textarea>
                            </div>
                            <div class="form-actions">
                                <button type="button" class="btn btn-secondary" 
                                        onclick="commentSystem.closeModal('profileModal')">
                                    取消
                                </button>
                                <button type="submit" class="btn btn-primary">保存更改</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        `;
        
        this.showModal('profileModal', modalHtml);
        
        // 绑定表单提交
        const form = document.getElementById('profileForm');
        if (form) {
            form.addEventListener('submit', this.handleProfileUpdate.bind(this));
        }
    }
    
    /**
     * 处理资料更新
     */
    async handleProfileUpdate(event) {
        event.preventDefault();
        
        const form = event.target;
        const formData = new FormData(form);
        const data = Object.fromEntries(formData.entries());
        
        try {
            const response = await this.apiRequest('PUT', '/auth/profile', data);
            
            if (response.success) {
                // 更新本地用户信息
                this.state.user = { ...this.state.user, ...response.user };
                localStorage.setItem('comment_user', JSON.stringify(this.state.user));
                
                this.closeModal('profileModal');
                this.showNotification('资料更新成功', 'success');
                
                // 重新渲染用户面板
                this.renderUserPanel();
                
                this.triggerEvent('profile:updated', response.user);
            } else {
                throw new Error(response.message);
            }
        } catch (error) {
            console.error('更新资料失败:', error);
            this.showNotification(`更新失败: ${error.message}`, 'error');
        }
    }
    
    /**
     * 退出登录
     */
    async logout() {
        try {
            await this.apiRequest('POST', '/auth/logout');
        } catch (error) {
            // 忽略错误
        } finally {
            this.clearAuth();
            this.showNotification('已退出登录', 'info');
            this.triggerEvent('auth:logout');
        }
    }
    
    /**
     * 显示用户资料
     */
    async showUserProfile(userId) {
        try {
            const response = await this.apiRequest('GET', `/users/${userId}`);
            
            if (response.success) {
                const user = response.data;
                
                const modalHtml = `
                    <div class="modal-overlay active" id="userProfileModal">
                        <div class="modal-content">
                            <div class="modal-header">
                                <h3 class="modal-title">用户资料</h3>
                                <button class="modal-close" onclick="commentSystem.closeModal('userProfileModal')">&times;</button>
                            </div>
                            <div class="modal-body">
                                <div class="text-center mb-lg">
                                    <div class="user-avatar large" style="width: 80px; height: 80px; margin: 0 auto 1rem;">
                                        <img src="${user.avatar || this.getDefaultAvatar(user.username)}" 
                                             alt="${user.username}">
                                    </div>
                                    <h3>${user.username}</h3>
                                    <p class="text-muted">${user.role === 'admin' ? '管理员' : 
                                                           user.role === 'moderator' ? '版主' : '用户'}</p>
                                </div>
                                
                                <div class="user-stats">
                                    <div class="flex-between mb-md">
                                        <span>评论数量</span>
                                        <strong>${user.commentCount || 0}</strong>
                                    </div>
                                    <div class="flex-between mb-md">
                                        <span>注册时间</span>
                                        <span>${this.formatTime(user.createdAt)}</span>
                                    </div>
                                    ${user.bio ? `
                                    <div class="mb-md">
                                        <h4>个人简介</h4>
                                        <p>${user.bio}</p>
                                    </div>
                                    ` : ''}
                                </div>
                                
                                ${this.state.user && this.state.user.role === 'admin' ? `
                                <div class="admin-actions mt-lg">
                                    <h4>管理操作</h4>
                                    <div class="flex gap-sm">
                                        <button class="btn btn-warning" onclick="commentSystem.banUser('${user.id}')">
                                            禁言
                                        </button>
                                        <button class="btn btn-danger" onclick="commentSystem.deleteUser('${user.id}')">
                                            删除用户
                                        </button>
                                    </div>
                                </div>
                                ` : ''}
                            </div>
                        </div>
                    </div>
                `;
                
                this.showModal('userProfileModal', modalHtml);
            }
        } catch (error) {
            console.error('获取用户资料失败:', error);
            this.showNotification('无法加载用户资料', 'error');
        }
    }
    
    /**
     * 显示管理面板
     */
    showAdminPanel() {
        if (!this.state.user || this.state.user.role !== 'admin') return;
        
        const modalHtml = `
            <div class="modal-overlay active" id="adminPanelModal">
                <div class="modal-content">
                    <div class="modal-header">
                        <h3 class="modal-title">评论管理面板</h3>
                        <button class="modal-close" onclick="commentSystem.closeModal('adminPanelModal')">&times;</button>
                    </div>
                    <div class="modal-body">
                        <div class="admin-sections">
                            <div class="admin-section">
                                <h4>评论管理</h4>
                                <div class="flex gap-sm">
                                    <button class="btn btn-secondary" onclick="commentSystem.loadPendingComments()">
                                        待审核评论
                                    </button>
                                    <button class="btn btn-secondary" onclick="commentSystem.loadFlaggedComments()">
                                        被举报评论
                                    </button>
                                </div>
                            </div>
                            
                            <div class="admin-section mt-lg">
                                <h4>用户管理</h4>
                                <div class="flex gap-sm">
                                    <button class="btn btn-secondary" onclick="commentSystem.loadAllUsers()">
                                        所有用户
                                    </button>
                                    <button class="btn btn-secondary" onclick="commentSystem.showCreateUserModal()">
                                        创建用户
                                    </button>
                                </div>
                            </div>
                            
                            <div class="admin-section mt-lg">
                                <h4>系统设置</h4>
                                <div class="flex gap-sm">
                                    <button class="btn btn-secondary" onclick="commentSystem.showSiteSettings()">
                                        站点设置
                                    </button>
                                    <button class="btn btn-secondary" onclick="commentSystem.showModerationSettings()">
                                        审核设置
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        this.showModal('adminPanelModal', modalHtml);
    }
    
    /**
     * 显示模态框
     */
    showModal(id, content) {
        const container = document.getElementById('modalContainer');
        if (!container) return;
        
        container.innerHTML = content;
    }
    
    /**
     * 关闭模态框
     */
    closeModal(id) {
        const modal = document.getElementById(id);
        if (modal) {
            modal.remove();
        }
    }
    
    /**
     * 清理认证信息
     */
    clearAuth() {
        localStorage.removeItem('comment_token');
        localStorage.removeItem('comment_user');
        this.state.user = null;
        
        this.renderUserPanel();
        this.renderCommentEditor();
    }
    
    /**
     * API请求封装
     */
    async apiRequest(method, endpoint, data = null, headers = {}) {
        const url = `${this.config.apiUrl}${endpoint}`;
        
        const options = {
            method: method,
            headers: {
                'Content-Type': 'application/json',
                ...headers
            },
            credentials: 'include'
        };
        
        // 添加认证头
        const token = localStorage.getItem('comment_token');
        if (token) {
            options.headers['Authorization'] = `Bearer ${token}`;
        }
        
        // 添加请求体
        if (data && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
            options.body = JSON.stringify(data);
        } else if (data && method === 'GET') {
            // 将参数添加到URL
            const params = new URLSearchParams(data).toString();
            if (params) {
                endpoint += `?${params}`;
            }
        }
        
        try {
            const response = await fetch(url, options);
            
            if (!response.ok) {
                if (response.status === 401) {
                    // 认证失败，清除本地存储
                    this.clearAuth();
                    throw new Error('认证失效，请重新登录');
                }
                
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            
            return await response.json();
        } catch (error) {
            console.error('API请求失败:', error);
            throw error;
        }
    }
    
    /**
     * 设置状态
     */
    setState(newState) {
        Object.assign(this.state, newState);
        this.triggerEvent('state:change', this.state);
    }
    
    /**
     * 渲染用户面板
     */
    renderUserPanel() {
        const container = document.querySelector('.comment-system .user-panel');
        if (container) {
            container.outerHTML = this.getUserPanelTemplate();
        }
    }
    
    /**
     * 渲染评论编辑器
     */
    renderCommentEditor() {
        const container = document.querySelector('.comment-system .comment-editor');
        if (container) {
            container.outerHTML = this.getCommentEditorTemplate();
            
            // 重新绑定事件
            const textarea = document.getElementById('commentTextarea');
            if (textarea) {
                textarea.addEventListener('input', this.updateCharCounter.bind(this));
            }
            
            // 绑定编辑器工具事件
            document.querySelectorAll('.editor-tools .tool-button').forEach(button => {
                button.addEventListener('click', this.handleEditorTool.bind(this));
            });
        }
    }
    
    /**
     * 渲染筛选工具栏
     */
    renderFilterToolbar() {
        const container = document.querySelector('.comment-system .filter-toolbar');
        if (container) {
            container.outerHTML = this.getFilterToolbarTemplate();
            this.bindFilterEvents();
        }
    }
    
    /**
     * 绑定事件
     */
    bindEvents() {
        // 绑定筛选事件
        this.bindFilterEvents();
        
        // 绑定编辑器字符计数
        const textarea = document.getElementById('commentTextarea');
        if (textarea) {
            textarea.addEventListener('input', this.updateCharCounter.bind(this));
        }
        
        // 绑定编辑器工具
        document.querySelectorAll('.editor-tools .tool-button').forEach(button => {
            button.addEventListener('click', this.handleEditorTool.bind(this));
        });
        
        // 绑定搜索输入框回车事件
        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            searchInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    this.handleSearch();
                }
            });
        }
        
        // 全局点击事件，关闭下拉菜单等
        document.addEventListener('click', (e) => {
            // 处理点击外部关闭下拉菜单等
        });
    }
    
    /**
     * 绑定筛选事件
     */
    bindFilterEvents() {
        // 绑定排序按钮
        document.querySelectorAll('.filter-btn[data-sort]').forEach(button => {
            button.addEventListener('click', (e) => {
                const sortBy = e.target.dataset.sort;
                this.handleSortChange(sortBy);
            });
        });
    }
    
    /**
     * 处理编辑器工具
     */
    handleEditorTool(event) {
        const tool = event.currentTarget.dataset.tool;
        const textarea = document.getElementById('commentTextarea');
        if (!textarea) return;
        
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const selectedText = textarea.value.substring(start, end);
        let insertText = '';
        
        switch (tool) {
            case 'bold':
                insertText = `**${selectedText || '粗体文字'}**`;
                break;
            case 'italic':
                insertText = `*${selectedText || '斜体文字'}*`;
                break;
            case 'link':
                insertText = `[${selectedText || '链接文字'}](https://example.com)`;
                break;
            case 'code':
                insertText = `\`${selectedText || '代码'}\``;
                break;
            case 'image':
                insertText = `![图片描述](https://example.com/image.jpg)`;
                break;
        }
        
        // 插入文本
        textarea.value = textarea.value.substring(0, start) + 
                        insertText + 
                        textarea.value.substring(end);
        
        // 更新光标位置
        const newPos = start + insertText.length;
        textarea.setSelectionRange(newPos, newPos);
        textarea.focus();
        
        // 更新字符计数
        this.updateCharCounter();
    }
    
    /**
     * 更新字符计数器
     */
    updateCharCounter() {
        const textarea = document.getElementById('commentTextarea');
        const counter = document.getElementById('charCounter');
        
        if (textarea && counter) {
            const count = textarea.value.length;
            const max = this.config.maxCommentLength;
            const percent = count / max;
            
            counter.textContent = `${count}/${max}`;
            counter.classList.toggle('warning', percent > 0.8);
            counter.classList.toggle('error', percent > 0.95);
        }
    }
    
    /**
     * 处理评论内容
     */
    processCommentContent(content) {
        if (!content) return '';
        
        // 安全过滤
        let safeContent = DOMPurify.sanitize(content);
        
        // 处理Markdown（如果启用）
        if (this.config.allowMarkdown && window.marked) {
            try {
                safeContent = marked.parse(safeContent, {
                    breaks: true,
                    gfm: true,
                    sanitize: false // 因为我们已经用DOMPurify过滤了
                });
            } catch (error) {
                console.error('Markdown解析失败:', error);
            }
        } else {
            // 基础格式处理
            safeContent = safeContent
                .replace(/\n/g, '<br>')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>');
        }
        
        return safeContent;
    }
    
    /**
     * 格式化时间
     */
    formatTime(timestamp) {
        if (!timestamp) return '未知时间';
        
        const date = new Date(timestamp);
        const now = new Date();
        const diff = now - date;
        
        // 小于1分钟
        if (diff < 60000) return '刚刚';
        
        // 小于1小时
        if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`;
        
        // 小于1天
        if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`;
        
        // 小于1周
        if (diff < 604800000) return `${Math.floor(diff / 86400000)}天前`;
        
        // 返回完整日期
        return date.toLocaleDateString('zh-CN', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }
    
    /**
     * 获取默认头像
     */
    getDefaultAvatar(username) {
        // 使用Identicon风格，基于用户名生成颜色
        const colors = [
            '#4361ee', '#3a0ca3', '#7209b7', '#f72585',
            '#4cc9f0', '#4895ef', '#560bad', '#b5179e'
        ];
        
        const charCode = username.charCodeAt(0) || 0;
        const colorIndex = charCode % colors.length;
        
        // 创建简单的SVG头像
        const svg = `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
                <rect width="100" height="100" fill="${colors[colorIndex]}"/>
                <text x="50" y="60" text-anchor="middle" fill="white" font-size="40" font-family="Arial">
                    ${username.charAt(0).toUpperCase()}
                </text>
            </svg>
        `;
        
        return `data:image/svg+xml;base64,${btoa(svg)}`;
    }
    
    /**
     * 生成分页数组
     */
    generatePagination(currentPage, totalPages) {
        const pages = [];
        const delta = 2; // 当前页前后显示多少页
        
        for (let i = 1; i <= totalPages; i++) {
            if (i === 1 || i === totalPages || 
                (i >= currentPage - delta && i <= currentPage + delta)) {
                pages.push(i);
            } else if (pages[pages.length - 1] !== '...') {
                pages.push('...');
            }
        }
        
        return pages;
    }
    
    /**
     * 应用主题
     */
    applyTheme() {
        // 检查本地存储的主题偏好
        const savedTheme = localStorage.getItem('comment_theme');
        if (savedTheme === 'dark') {
            document.body.classList.add('dark-theme');
        }
    }
    
    /**
     * 初始化WebSocket
     */
    initWebSocket() {
        if (!this.config.enableRealtime) return;
        
        try {
            // WebSocket连接地址
            const wsUrl = this.config.apiUrl.replace('http', 'ws') + '/ws';
            this.ws = new WebSocket(wsUrl);
            
            this.ws.onopen = () => {
                console.log('WebSocket连接已建立');
                
                // 发送认证信息
                const token = localStorage.getItem('comment_token');
                if (token) {
                    this.ws.send(JSON.stringify({
                        type: 'auth',
                        token: token
                    }));
                }
                
                // 订阅评论更新
                this.ws.send(JSON.stringify({
                    type: 'subscribe',
                    channel: `comments:${this.config.siteId}`
                }));
            };
            
            this.ws.onmessage = (event) => {
                const data = JSON.parse(event.data);
                this.handleWebSocketMessage(data);
            };
            
            this.ws.onclose = () => {
                console.log('WebSocket连接已关闭');
                
                // 尝试重新连接
                setTimeout(() => {
                    if (this.config.enableRealtime) {
                        this.initWebSocket();
                    }
                }, 5000);
            };
            
            this.ws.onerror = (error) => {
                console.error('WebSocket错误:', error);
            };
        } catch (error) {
            console.error('WebSocket初始化失败:', error);
        }
    }
    
    /**
     * 处理WebSocket消息
     */
    handleWebSocketMessage(data) {
        switch (data.type) {
            case 'comment:new':
                this.handleNewComment(data.comment);
                break;
            case 'comment:updated':
                this.handleUpdatedComment(data.comment);
                break;
            case 'comment:deleted':
                this.handleDeletedComment(data.commentId);
                break;
            case 'comment:liked':
                this.handleCommentLiked(data.commentId, data.likes, data.likedByUser);
                break;
            case 'notification':
                this.showNotification(data.message, data.level);
                break;
        }
    }
    
    /**
     * 处理新评论
     */
    handleNewComment(comment) {
        // 如果是当前用户的评论或回复，不重复添加
        if (this.state.user && comment.user.id === this.state.user.id) {
            return;
        }
        
        // 添加评论到列表
        if (comment.parentId) {
            // 回复，添加到父评论的回复列表
            const parentComment = document.getElementById(`comment-${comment.parentId}`);
            if (parentComment) {
                const repliesContainer = parentComment.querySelector('.replies-container');
                if (repliesContainer) {
                    repliesContainer.innerHTML += this.getCommentTemplate(comment);
                } else {
                    // 创建回复容器
                    const newRepliesContainer = document.createElement('div');
                    newRepliesContainer.className = 'replies-container';
                    newRepliesContainer.id = `replies-${comment.parentId}`;
                    newRepliesContainer.innerHTML = this.getCommentTemplate(comment);
                    parentComment.appendChild(newRepliesContainer);
                }
            }
        } else {
            // 主评论，添加到列表顶部
            const commentsContainer = document.getElementById('commentsContainer');
            if (commentsContainer) {
                const firstComment = commentsContainer.querySelector('.comment-item');
                if (firstComment) {
                    firstComment.insertAdjacentHTML('beforebegin', this.getCommentTemplate(comment));
                } else {
                    commentsContainer.innerHTML = this.getCommentTemplate(comment);
                }
            }
        }
        
        // 更新评论计数
        this.state.totalComments++;
        this.renderFilterToolbar();
        
        // 显示通知
        if (comment.user.id !== this.state.user?.id) {
            this.showNotification(`新评论: ${comment.user.username}`, 'info');
        }
    }
    
    /**
     * 处理评论更新
     */
    handleUpdatedComment(comment) {
        const commentElement = document.getElementById(`comment-${comment.id}`);
        if (commentElement) {
            // 更新评论内容
            const contentElement = commentElement.querySelector(`#commentText-${comment.id}`);
            if (contentElement) {
                contentElement.innerHTML = this.processCommentContent(comment.content);
            }
            
            // 更新时间显示
            const timeElement = commentElement.querySelector('.comment-time');
            if (timeElement) {
                timeElement.textContent = `${this.formatTime(comment.createdAt)} (编辑于 ${this.formatTime(comment.editedAt)})`;
            }
        }
    }
    
    /**
     * 处理评论删除
     */
    handleDeletedComment(commentId) {
        const commentElement = document.getElementById(`comment-${commentId}`);
        if (commentElement) {
            commentElement.remove();
            
            // 更新评论计数
            this.state.totalComments = Math.max(0, this.state.totalComments - 1);
            this.renderFilterToolbar();
        }
    }
    
    /**
     * 处理评论点赞
     */
    handleCommentLiked(commentId, likes, likedByUser) {
        const likeButton = document.querySelector(`#comment-${commentId} .like-button`);
        const likeCount = document.querySelector(`#comment-${commentId} .like-count`);
        
        if (likeButton && likeCount) {
            likeButton.classList.toggle('liked', likedByUser);
            likeButton.innerHTML = `
                <i class="${likedByUser ? 'fas' : 'far'} fa-heart"></i>
                <span class="like-count">${likes}</span>
            `;
        }
    }
    
    /**
     * 初始化通知系统
     */
    initNotificationSystem() {
        // 创建通知容器（如果不存在）
        let container = document.getElementById('notificationContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'notificationContainer';
            container.className = 'notification-container';
            document.body.appendChild(container);
        }
    }
    
    /**
     * 显示通知
     */
    showNotification(message, level = 'info') {
        if (!this.config.enableNotifications) return;
        
        const container = document.getElementById('notificationContainer');
        if (!container) return;
        
        const notification = document.createElement('div');
        notification.className = `notification ${level}`;
        notification.innerHTML = `
            <div class="notification-content">
                <div class="notification-title">${this.getNotificationTitle(level)}</div>
                <div class="notification-message">${message}</div>
            </div>
            <button class="notification-close" onclick="this.parentElement.remove()">&times;</button>
        `;
        
        container.appendChild(notification);
        
        // 自动移除通知
        setTimeout(() => {
            if (notification.parentElement) {
                notification.remove();
            }
        }, 5000);
    }
    
    /**
     * 获取通知标题
     */
    getNotificationTitle(level) {
        switch (level) {
            case 'success': return '成功';
            case 'error': return '错误';
            case 'warning': return '警告';
            case 'info': return '提示';
            default: return '通知';
        }
    }
    
    /**
     * 缓存评论数据
     */
    cacheComments(comments) {
        comments.forEach(comment => {
            this.cache.comments.set(comment.id, comment);
            
            // 缓存用户信息
            if (comment.user) {
                this.cache.users.set(comment.user.id, comment.user);
            }
            
            // 递归缓存回复
            if (comment.replies) {
                this.cacheComments(comment.replies);
            }
        });
    }
    
    /**
     * 事件系统
     */
    on(event, handler) {
        if (!this.events.has(event)) {
            this.events.set(event, []);
        }
        this.events.get(event).push(handler);
    }
    
    off(event, handler) {
        if (!this.events.has(event)) return;
        
        const handlers = this.events.get(event);
        const index = handlers.indexOf(handler);
        if (index > -1) {
            handlers.splice(index, 1);
        }
    }
    
    triggerEvent(event, data) {
        if (!this.events.has(event)) return;
        
        this.events.get(event).forEach(handler => {
            try {
                handler(data);
            } catch (error) {
                console.error(`事件处理函数错误 (${event}):`, error);
            }
        });
    }
    
    /**
     * 公共API方法
     */
    
    // 获取评论数量
    getCommentCount() {
        return this.state.totalComments;
    }
    
    // 获取当前用户
    getCurrentUser() {
        return this.state.user;
    }
    
    // 检查是否已登录
    isLoggedIn() {
        return !!this.state.user;
    }
    
    // 刷新评论
    refreshComments() {
        return this.loadComments(this.state.currentPage);
    }
    
    // 搜索评论
    searchComments(query) {
        this.setState({
            searchQuery: query,
            currentPage: 1
        });
        
        return this.loadComments(1);
    }
    
    // 清除搜索
    clearSearch() {
        this.setState({
            searchQuery: '',
            currentPage: 1
        });
        
        return this.loadComments(1);
    }
    
    // 切换主题
    toggleTheme() {
        const isDark = document.body.classList.toggle('dark-theme');
        localStorage.setItem('comment_theme', isDark ? 'dark' : 'light');
    }
    
    // 销毁实例
    destroy() {
        // 关闭WebSocket连接
        if (this.ws) {
            this.ws.close();
        }
        
        // 清理事件监听器
        this.events.clear();
        
        // 清理状态
        this.state = null;
        this.config = null;
        
        // 标记为未初始化
        this.initialized = false;
        
        console.log('评论系统已销毁');
    }
}

// 全局可用
if (typeof window !== 'undefined') {
    window.ModernCommentSystem = ModernCommentSystem;
}

// 导出为模块（如果支持）
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ModernCommentSystem;
}
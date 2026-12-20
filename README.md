# VaultSync 自动填写扩展 · VaultSync Autofill Extension

VaultSync Web 的浏览器扩展版，解决纯网页无法自动填写的问题。与网页版共用同一套加密格式（PBKDF2-HMAC-SHA256 60 万次 + AES-256-GCM，零知识）。

Autofill companion for VaultSync Web. Same encrypted vault format, zero-knowledge.

## 安装 / Install
- Chrome/Edge：`chrome://extensions` → 开发者模式 → 加载已解压的扩展程序 → 选择本目录
- Firefox：`about:debugging` → 临时载入附加组件 → 选择 manifest.json

## 使用 / Usage
1. 点扩展图标，在同步设置里填 Gist ID + Token 拉取，或导入加密文件
2. 输入主密码解锁（与网页版同一个）
3. 打开任意登录页，点扩展，匹配本站的条目排最前，点「自动填写」

## 安全 / Security
- 主密码不存储，解锁后明文只在弹窗内存，锁定即清除
- Token 只存浏览器会话存储；本地只存密文信封
- 权限最小化：storage / activeTab / scripting，仅访问 api.github.com 同步
- 自动填写只在你点击时执行，不自动提交登录

在线版 / Web version: https://weiruankeji2025.github.io/vaultsync-web/
